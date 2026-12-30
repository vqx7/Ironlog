// r58 (PENDING 343, phase 5 of ARCHITECTURE.md): Plan, the exercise library
// and Stats move into src/app/ as lit-html screens (plan.ts, stats.ts, their
// charts in graphs.ts), every change Plan makes to the log through `act`; and
// four decisions of V's (339 e, h, i and the PR notions). Run on r57 (`node
// tests/r58.js baselines/r57.html`, R58_ONLY=n for one section), sections 3
// (Stats) and 5 to 9 fail there; the rest are guards that pass on both builds:
//   1  (a guard) Plan, the library and Stats in 36 logs, settings and modes, every section open, drawn with no
//      page error and nothing undefined, NaN or [object Object] on screen (CL-3, 2.40; until then compared with r57);
//   2  (a guard: r57 placed these steps by hand) every Plan action and field
//      that changes the log does act's steps, read on the page after a tap or
//      a typed value (changed, saved, the caches dropped, the edit noted for
//      the sync, the Undo step it had); Stats' own taps change nothing in the
//      log;
//   3  Plan, the library and Stats are drawn by lit-html and kept between
//      draws: a search being typed keeps its element, focus and text while the
//      list under it filters (r57 kept them by writing the list alone), and
//      Stats drawn again keeps its elements (r57 drew it fresh: fails there);
//   4  (guards) a drag on Plan, now on nodes lit-html owns: an exercise
//      dragged within its day, one dragged from Add exercises into the day, a
//      day dragged in a cycle and a day moved by the arrow keys each change the
//      log once and leave the page as the log says; a draw mid-drag drops the
//      drag;
//   5  found in the move: Stats draws with a joint flagged as injured (r57
//      failed to draw the screen: the joint, which the injury sheet lists
//      first, was read as a muscle), and the waist-to-height tip says all it
//      says (r57 cut it at the height's inch mark, 5'10");
//   6  339 (i): Stats says Best estimate, never e1RM, its tip naming it;
//   7  339 (h): in a session on a day of the routine, a lift's usual sets are
//      the plan's, so fewer sets never become the usual; a lift it does not
//      plan, or one done in Freestyle, reads its own as before;
//   8  one PR (343 6): a heavier set that is no PR is no PR in the toast, the
//      row's mark, the Lifts chart, the preview's PR last time and Readiness;
//   9  339 (e): a default target only on the muscles lifters train directly
//      for size; any other tracked only until given one (typed, Set a target,
//      a focus), which then counts on Stats, Plan and the map; Weekly set
//      targets offers Set a target and Track only; Default targets takes them
//      off, with Undo.
const { open, engine, screenOf, screenLeaks, touchDriver, SOURCE } = require('./h');
const FILE = process.argv[2] || 'index.html';
const fails = []; const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ''); } else console.log('ok  ', m); };
const wait = ms => new Promise(r => setTimeout(r, ms));
// R58_ONLY=5,6 runs those sections alone (to show a case failing on r57 without the rest).
const ONLY = process.env.R58_ONLY ? process.env.R58_ONLY.split(',') : null;
const run = n => !ONLY || ONLY.includes(String(n));

// The starter routine's ids are made at random, so they are fixed: a failure names the same routine on every run.
const FIX = "const m={};L.state.routines.forEach((r,i)=>{m[r.id]='R'+i;r.id='R'+i;});L.state.activeRoutineId=m[L.state.activeRoutineId]||L.state.activeRoutineId;L.state.sessions.forEach(s=>{if(m[s.routineId])s.routineId=m[s.routineId];});L.saveNow();";
const DEMO = 'L.state.settings.onboarded=true;L.makeDemo();';
const ACTIVE = 'const R=L.state.routines.find(r=>r.id===L.state.activeRoutineId);';
// Plan hides Schedule and Weekly volume on a new install (DEFAULT_HIDDEN): shown, so they are compared too.
const ALL = 'L.state.settings.hidden=[];';
const pickEx = cond => `const I=L.IDX();const id=Object.keys(I.byEx).find(id=>{const e=L.EX(id);return ${cond};});if(id)L.ui.dashEx=id;L.render();`;
const SCREENS = [
  // Plan
  ['program', 'Plan, a new install', 'L.state.settings.onboarded=true;'],
  ['program', 'Plan, demo data', DEMO],
  ['program', 'Plan, demo data, every section shown', DEMO + ALL],
  ['program', 'Plan, an exercise open', DEMO + ALL, ACTIVE + 'L.ui.openItem=R.days.find(d=>d.items.length).items[0].uid;L.render();'],
  ['program', 'Plan, kg, RPE, a time budget, the second day', DEMO + ALL + "L.state.settings.unit='kg';L.state.settings.rirScale='rpe';L.state.settings.timeBudget=40;", ACTIVE + 'const d=R.days.filter(d=>d.items.length)[1];L.ui.dayFocus=d.id;L.ui.openItem=d.items[1].uid;L.render();'],
  ['program', 'Plan, RIR off, no drag library', DEMO + ALL + "L.state.settings.rirMode='off';window.__libs.sortable=false;"],
  ['program', 'Plan, fixed weekdays', DEMO + ALL + ACTIVE + "while(R.days.length<7)R.days.push({id:'x'+R.days.length,name:'Rest',rest:true,items:[]});R.schedule='weekly';"],
  ['program', 'Plan, a superset and a heavy day', DEMO + ALL + ACTIVE + "const d=R.days.find(d=>d.items.length>2);d.items[0].ss='s1';d.items[1].ss='s1';d.items.forEach(i=>i.sets=8);", ACTIVE + 'const d=R.days.find(d=>d.items.length>2);L.ui.dayFocus=d.id;L.ui.openItem=d.items[0].uid;L.render();'],
  ['program', 'Plan, a timed exercise open', DEMO + ALL + ACTIVE + "const ex=L.state.exercises.find(e=>e.timed);R.days[0].items.unshift({...R.days[0].items[0],uid:'tt',exId:ex.id,ss:null});L.state=L.normalize(L.state);", "L.ui.openItem='tt';L.render();"],
  ['program', 'Plan, routines to tidy, another shown', DEMO + ALL + "L.state.routines.push({id:'e1',name:'Blank',schedule:'cycle',days:[{id:'d1',name:'Day',rest:false,items:[]}]});const a=L.state.routines.find(r=>r.id===L.state.activeRoutineId);L.state.routines.push({...JSON.parse(JSON.stringify(a)),id:'dup',name:'Copy'});L.state=L.normalize(L.state);", "L.ui.bRoutine=L.state.routines.find(r=>r.name==='Copy').id;L.render();"],
  // full3 as r57 to r63 made it, in both builds: r64 rests its isolation lifts 90 s (302, held by tests/r64.js section 11).
  ['program', 'Plan, targets fitted (the usual-range note)', ALL + "L.state.settings.onboarded=true;const R=L.routineFromTemplate('full3');L.state.routines.push(R);L.state.activeRoutineId=R.id;"],
  ['program', 'Plan, sections hidden and moved, a search', DEMO + "L.state.settings.hidden=['program:schedule'];L.state.settings.secOrder.program=['days','pvol','routine','library'];L.ui.bLibQ='press';L.ui.bLibM='chest';"],
  ['program', 'Plan, every day closed, + adds to day 2', DEMO + ALL, "L.ui.dayFocus='';L.ui.bTarget=1;L.render();"],
  ['program', 'the library', DEMO + ALL, "L.ui.planView='library';L.render();"],
  ['program', 'the library, filtered', DEMO + ALL + "L.state.exercises.find(e=>!e.custom).note='a <note>';", "L.ui.planView='library';L.ui.libQ='row';L.ui.libE='cable';L.ui.libKind='common';L.render();"],
  ['program', 'the library, nothing matches', DEMO + ALL, "L.ui.planView='library';L.ui.libKind='rare';L.ui.libQ='zzzz';L.render();"],
  ['program', 'the library, less common and a custom one', DEMO + ALL + "L.state.exercises.push({...L.state.exercises[0],id:'c_x',name:'My lift',custom:true,maxLoad:100,perSide:true});L.state=L.normalize(L.state);", "L.ui.planView='library';L.ui.libKind='rare';L.render();"],
  // Stats
  ['dash', 'Stats, a new install', 'L.state.settings.onboarded=true;'],
  ['dash', 'Stats, demo data', DEMO],
  ['dash', 'Stats, kg, RPE, calibrated, a bodyweight goal, cardio', DEMO + "const s=L.state;s.settings.unit='kg';s.settings.rirScale='rpe';s.settings.rirMode='cal';s.settings.bwGoalPct=-0.5;s.cardio.push({id:'c1',date:'2026-10-20',kind:'walk',min:30,hr:120,when:'post',note:'',demo:false},{id:'c2',date:'2026-09-21',kind:'bike',min:45,hr:null,when:'solo',note:'',demo:false});"],
  ['dash', 'Stats, RIR off', DEMO + "L.state.settings.rirMode='off';"],
  ['dash', 'Stats, Week by Week', DEMO, "L.ui.folds['dash:sub:trend']=true;L.ui.dashMuscle='chest';L.render();"],
  ['dash', 'Stats, Week by Week of a muscle only tracked', DEMO, "L.ui.folds['dash:sub:trend']=true;L.ui.dashMuscle=[...L.TRACK_ONLY][0];L.render();"],
  ['dash', 'Stats, more lifts shown', DEMO, "L.ui.dashMore={up:true,prs:true};L.render();"],
  ['dash', 'Stats, Muscles over 8 weeks', DEMO, 'L.ui.regionWk=8;L.render();'],
  ['dash', 'Stats, Weight Lifted', DEMO, "L.ui.folds['dash:consistency']=true;L.ui.folds['dash:sub:load']=true;L.render();"],
  ['dash', 'Stats, a block length picked', DEMO + "L.state.settings.blockWeeks='auto';", "L.ui.folds['dash:consistency']=true;L.ui.folds['dash:sub:block']=true;L.render();"],
  ['dash', 'Stats, an isolation lift', DEMO, pickEx('!L.isCompound(e)&&!L.noE1(e)&&!e.timed')],
  ['dash', 'Stats, a lift with no 1RM', DEMO, pickEx('L.noE1(e)')],
  ['dash', 'Stats, a bodyweight lift with no weigh-ins', DEMO + 'L.state.bodyweights=[];', pickEx('e.bw')],
  ['dash', 'Stats, goals', DEMO + "const b=L.state.exercises.find(e=>e.id==='bench');if(b)b.goal={w:120,r:5};const q=L.state.exercises.find(e=>e.id==='backSquat');if(q)q.goal={w:500,r:3};", "L.ui.dashEx='bench';L.render();"],
  ['dash', 'Stats, every best, tape measurements', DEMO + "L.state.measurements.push({id:'m1',date:'2026-08-20',demo:false,arm:36,waist:82,chest:100,thigh:58},{id:'m2',date:'2026-10-10',demo:false,arm:36.8,waist:84,chest:101.2,thigh:59});", 'L.ui.bestsAll=true;L.render();'],
  ['dash', 'Stats, check-ins answered', DEMO + 'L.state.sessions.forEach((x,i)=>{x.chk={sleep:1+i%3,energy:1+(i+1)%3,aches:1+(i+2)%3};});'],
  ['dash', 'Stats, sections hidden and moved, priorities, a muscle injured', DEMO + "const s=L.state;s.settings.hidden=['dash:body'];s.settings.secOrder.dash=['weak','volume','consistency','exercise'];s.settings.priorities=['chest','glutes'];s.injuries=[{id:'i1',m:'quads',date:'2026-10-01',note:'sore'}];"],
  ['dash', 'Stats, one session', DEMO + 'L.state.sessions=L.state.sessions.slice(-1);'],
  ['dash', 'Stats, the preview, a new install', 'L.state.settings.onboarded=true;', null, 'preview'],
  ['dash', 'Stats, no chart library', DEMO + 'window.__libs.chart=false;']
];

(async () => {
  const browser = await engine.launch();

  // ---- 1. Plan, the library and Stats in each of these states, drawn on this build with no page error and nothing
  // undefined, NaN or [object Object] on screen (CL-3, 2.40). Until 2.40 this section held each screen to r57's,
  // pinned since r66 to r57 and r58 as published, so it read no code of the build under test (docs/ARCHIVE.md).
  if (run(1)) for (const [tab, name, seed, prep, env] of SCREENS) {
    const b = await screenOf(SOURCE, { browser, seed: seed + FIX, tab, prep, env, spaces: true });
    const leaks = screenLeaks(b);
    ok(!b.errors.length && b.tree.length > 0 && !leaks.length, `1. ${name}: drawn, with no page error and no undefined, NaN or [object Object] on screen`, { errors: b.errors, leaks });
  }

  // Plan with a day of three or more exercises open, and Add exercises aimed at it (sections 2 and 4).
  const OPEN = "if(L.ui.modal)L.ACT.mClose();L.ui.pages=[];L.ui.bRoutine=L.state.activeRoutineId;const R=L.state.routines.find(r=>r.id===L.state.activeRoutineId);const d=R.days.find(d=>d.items.length>2);L.ui.dayFocus=d.id;L.ui.bTarget=R.days.indexOf(d);";
  if (run(2) || run(3)) {
  const P = await open(FILE, { browser, clock: '2026-10-24T10:00:00' });
  const ev = (f, a) => P.page.evaluate(f, a);
  await ev(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.makeDemo(); L.saveNow(); L.render(); });
  await wait(300);

  // ---- 2. Plan's actions and fields, each read on the page after it.
  const probe = (name, sel, undo, prep) => ev(async ([name, sel, undo, prep]) => {
    const L = window.__ironlog; const KEY = L.KEY;
    L.ui.tab = 'program'; L.ui.planView = 'routine';
    // What a case starts from is saved and seen by the sync first, so the tap's own change is what is read.
    if (prep) (new Function('L', prep))(L);
    L.saveNow(); await new Promise(r => setTimeout(r, 950));
    L.render(); await new Promise(r => setTimeout(r, 60));
    document.querySelectorAll('#view details').forEach(d => { d.open = true; });
    await new Promise(r => setTimeout(r, 60));
    const el = document.querySelector(sel); if (!el) return { name, missing: sel };
    const idx0 = L.IDX(); const u0 = L.undoStack.length; const s0 = JSON.stringify(L.state); const e0 = JSON.stringify(L.cloud.editAt);
    el.click(); await new Promise(r => setTimeout(r, 80));
    const okb = document.querySelector('#modal [data-act="mOk"]'); if (okb) { okb.click(); await new Promise(r => setTimeout(r, 80)); }
    await new Promise(r => setTimeout(r, 950));
    const s1 = JSON.stringify(L.state);
    return { name, changed: s1 !== s0, saved: (L.storedIs ? L.storedIs(L.state) : localStorage.getItem(KEY) === L.storedJson(L.state)), undo: L.undoStack.length - u0, wantUndo: undo, dropped: L.IDX() !== idx0, noted: JSON.stringify(L.cloud.editAt) !== e0 };
  }, [name, sel, undo, prep || '']);
  const cases = [
    ['iUp', '#modal [data-act="iMove"][data-by="-1"]:not([disabled])', 0, OPEN + 'L.ACT.dayOrder({dataset:{id:d.id}});'],
    ['iDown', '#modal [data-act="iMove"][data-by="1"]:not([disabled])', 0, OPEN + 'L.ACT.dayOrder({dataset:{id:d.id}});'],
    ['iDel', '#view [data-act="iDel"]', 1, OPEN + 'L.ui.openItem=d.items[0].uid;'],
    ['ssToggle', '#view [data-act="ssToggle"]', 0, OPEN + 'L.ui.openItem=d.items[0].uid;'],
    ['libAdd', '#modal [data-act="pickDo"]', 1, OPEN + 'L.ACT.pickDay({dataset:{day:String(R.days.indexOf(d))}});'],
    ['dAdd', '#modal [data-act="addDayGo"][data-v="empty"]', 1, "if(L.ui.modal)L.ACT.mClose();L.ACT.addDayOpen({dataset:{}});"],
    ['dAddRest', '#modal [data-act="dAddRest"]', 1, "if(L.ui.modal)L.ACT.mClose();L.ACT.schedOpen({dataset:{}});"],
    ['dUp', '#modal [data-act="dMove"][data-by="-1"]:not([disabled])', 0, "if(L.ui.modal)L.ACT.mClose();L.ACT.schedOpen({dataset:{}});"],
    ['dDown', '#modal [data-act="dMove"][data-by="1"]:not([disabled])', 0, "if(L.ui.modal)L.ACT.mClose();L.ACT.schedOpen({dataset:{}});"],
    ['dDel', '#modal [data-act="dDel"]', 1, OPEN + 'L.ACT.dayOpts({dataset:{id:d.id}});'],
    ['rDup', '#modal [data-act="rDup"]', 1, "if(L.ui.modal)L.ACT.mClose();L.ACT.routineOpen({dataset:{id:L.state.activeRoutineId}});"],
    ['rActive', '#view [data-act="rActive"]', 1, "L.ui.bRoutine=L.state.routines.find(r=>r.id!==L.state.activeRoutineId).id;"],
    ['rDel', '#modal [data-act="rDel"]', 1, "if(L.ui.modal)L.ACT.mClose();L.ui.pages=[];L.ui.bRoutine=L.state.routines.find(r=>r.id!==L.state.activeRoutineId).id;L.ACT.routineOpen({dataset:{id:L.ui.bRoutine}});"],
    ['rClean', '#view [data-act="rClean"]', 1, "L.state.routines.push({id:'blank1',name:'Blank',schedule:'cycle',days:[{id:'bd1',name:'Day',rest:false,items:[]}]});"],
    ['exDel', '#modal [data-act="exDel"][data-ex="c_r58"]', 1, "L.state.exercises.push({...L.state.exercises.find(e=>e.id==='bench'),id:'c_r58',name:'R58 lift',custom:true});L.state=L.normalize(L.state);L.ui.pages=[];L.ui.planView='library';L.ACT.libOne({dataset:{ex:'c_r58'}});"]
  ];
  for (const c of cases) {
    const r = await probe(...c);
    if (r.missing) { ok(false, `2. ${c[0]}: its control is on Plan`, r); continue; }
    ok(r.changed && r.saved && r.dropped && r.noted && r.undo === r.wantUndo, `2. ${c[0]}: changes the log, saves it, drops the caches, notes the edit for the sync${r.wantUndo ? ' and keeps one Undo step' : ', keeping no Undo step as before'}`, r);
  }
  // The fields: typed (input, then change) or picked (change).
  const field = (name, sel, value, undo, prep) => ev(async ([name, sel, value, undo, prep]) => {
    const L = window.__ironlog; const KEY = L.KEY;
    L.ui.tab = 'program'; L.ui.planView = 'routine';
    if (prep) (new Function('L', prep))(L);
    L.saveNow(); await new Promise(r => setTimeout(r, 950));
    L.render(); await new Promise(r => setTimeout(r, 60));
    document.querySelectorAll('#view details').forEach(d => { d.open = true; });
    const el = document.querySelector(sel); if (!el) return { name, missing: sel };
    const idx0 = L.IDX(); const u0 = L.undoStack.length; const s0 = JSON.stringify(L.state); const e0 = JSON.stringify(L.cloud.editAt);
    if (el.tagName === 'BUTTON') el.click();
    else if (el.type === 'checkbox') el.checked = !el.checked;
    else { el.value = value; if (el.tagName === 'INPUT' || el.tagName === 'SELECT') el.dispatchEvent(new Event('input', { bubbles: true })); }
    if (el.tagName !== 'BUTTON') el.dispatchEvent(new Event('change', { bubbles: true }));
    // A name is typed in its sheet and saved there.
    if (el.id === 'rnmName') document.querySelector('#modal [data-act="renameSave"]').click();
    // A load's field is saved once the typing pauses, and noted for the sync after that.
    await new Promise(r => setTimeout(r, el.dataset.lf ? 2500 : 950));
    const s1 = JSON.stringify(L.state);
    return { name, changed: s1 !== s0, saved: (L.storedIs ? L.storedIs(L.state) : localStorage.getItem(KEY) === L.storedJson(L.state)), undo: L.undoStack.length - u0, wantUndo: undo, dropped: L.IDX() !== idx0, noted: JSON.stringify(L.cloud.editAt) !== e0 };
  }, [name, sel, value, undo, prep || '']);
  const ITEM = OPEN + 'L.ui.openItem=d.items[0].uid;', MORE = ITEM + 'L.ui.setsOpen={uid:d.items[0].uid,more:true};';
  for (const [name, sel, value, undo, prep] of [
    ['sets', '#view [data-it="sets"]', '5', 0, ITEM], ['rep min', '#view [data-it="repMin"]', '4', 0, ITEM], ['rep max', '#view [data-it="repMax"]', '15', 0, ITEM],
    ['target RIR', '#view [data-it="rir"]', '3', 0, MORE], ['rest', '#view [data-it="rest"]', '165', 0, ITEM], ['load step', '#view [data-lf="inc"]', '2.5', 0, MORE],
    ['load jump', '#view [data-lf="jump"]', '4', 0, MORE], ['Move to', '#view [data-moveto]', '0', 1, OPEN.replace('R.days.find(d=>d.items.length>2)', 'R.days.filter(d=>d.items.length>2)[1]') + 'L.ui.openItem=d.items[0].uid;'],
    ['a day\'s name', '#modal #rnmName', null, 0, OPEN + 'L.ACT.renameOpen({dataset:{of:"day",id:d.id}});'], ['the routine\'s name', '#modal #rnmName', 'R58 plan', 0, "if(L.ui.modal)L.ACT.mClose();L.ACT.renameOpen({dataset:{of:'routine',id:L.state.activeRoutineId}});"], ['Schedule', '#modal [data-act="schedKind"][data-v="weekly"]', 'weekly', 1, "if(L.ui.modal)L.ACT.mClose();L.ui.bRoutine=L.state.activeRoutineId;L.state.settings.hidden=L.state.settings.hidden.filter(k=>k!=='program:schedule');const R=L.state.routines.find(r=>r.id===L.state.activeRoutineId);R.schedule='cycle';R.days=R.days.slice(0,6);L.ACT.schedOpen({dataset:{}});"]
  ]) {
    // A day's name is the input in the open day's header.
    const s = sel;
    const r = await field(name, s, name === 'a day\'s name' ? 'Push R58' : value, undo, prep);
    if (r.missing) { ok(false, `2. the ${name} field is on Plan`, r); continue; }
    ok(r.changed && r.saved && r.dropped && r.noted && r.undo === r.wantUndo, `2. ${name}: changed, saved, the caches dropped and the edit noted for the sync${r.wantUndo ? ', with one Undo step' : ''}`, r);
  }
  {
    const r = await field('Rest day', '#modal [data-act="dayRest"]', null, 1, OPEN + 'L.ACT.dayOpts({dataset:{id:d.id}});');
    ok(r.changed && r.saved && r.dropped && r.noted && r.undo === 1, '2. Rest day: changed, saved, the caches dropped, the edit noted for the sync, with one Undo step', r);
  }
  // A minimum typed above the maximum raises the maximum when it is left (r30).
  {
    const r = await ev(async open => {
      const L = window.__ironlog; L.ui.planView = 'routine'; (new Function('L', open))(L); const it = L.state.routines.find(x => x.id === L.state.activeRoutineId).days.find(x => x.items.length > 2).items[0];
      // The case above left this day a rest day, which opens no exercise.
      L.state.routines.find(x => x.id === L.state.activeRoutineId).days.find(x => x.items.length > 2).rest = false;
      L.ui.openItem = it.uid; it.repMin = 6; it.repMax = 10; L.saveNow(); L.ui.tab = 'program'; L.render(); await new Promise(r => setTimeout(r, 60));
      const el = document.querySelector('#view [data-it="repMin"]'); el.value = '12'; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise(r => setTimeout(r, 200));
      return { min: it.repMin, max: it.repMax, shown: document.querySelector('#view [data-it="repMax"]').value };
    }, OPEN);
    ok(r.min === 12 && r.max === 12 && r.shown === '12', '2. a rep minimum typed above the maximum raises the maximum, shown at once', r);
  }
  // Stats' taps change what it shows, never the log.
  for (const [name, sel] of [['dashMore', '[data-act="dashMore"]'], ['regionWk', '[data-act="regionWk"][data-v="8"]'], ['chartRange', '[data-act="chartRange"]'], ['bestsAll', '[data-act="bestsOpen"]']]) {
    const r = await ev(async ([name, sel]) => {
      const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.ui.pages = []; L.ui.tab = 'dash'; L.ui.dashMore = {}; L.ui.regionWk = 4; L.ui.bestsAll = false; L.ui.dashEx = 'bench'; L.saveNow(); L.render(); await new Promise(r => setTimeout(r, 60));
      document.querySelectorAll('#view details').forEach(d => { d.open = true; });
      const el = document.querySelector('#view ' + sel); if (!el) return { name, missing: sel };
      const s0 = JSON.stringify(L.state); const saved0 = __stored();
      el.click(); await new Promise(r => setTimeout(r, 200));
      return { name, same: JSON.stringify(L.state) === s0 && __stored() === saved0 };
    }, [name, sel]);
    ok(r.same, `2. Stats' ${name}: changes what Stats shows and nothing in the log`, r);
  }

  // ---- 3. Drawn by lit-html and kept between draws: the searches keep their focus and text as they filter.
  // One library: a sheet over a day of Plan, and a section of Plan itself (3.1).
  for (const [where, sel, typed, list] of [['Plan', '#modal #pickQ', 'curl', '#modal .nav.lb'], ['the library', '#view #libQ', 'curl', '#bLib .nav.lb']]) {
    const r = await ev(async ([where, sel, typed, list]) => {
      const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.ui.pages = []; L.ui.tab = 'program'; L.render(); await new Promise(r => setTimeout(r, 60));
      if (where === 'Plan') { const R = L.state.routines.find(r => r.id === L.ui.bRoutine); L.ACT.pickDay({ dataset: { day: String(R.days.findIndex(d => !d.rest)) } }); } else { L.ui.folds['program:library'] = true; L.render(); }
      await new Promise(r => setTimeout(r, 60));
      const top = '#modal .sheet-h,#view .ph', head = document.querySelector(top); const f = document.querySelector(sel); const n0 = document.querySelectorAll(list).length;
      f.focus(); f.value = typed; f.dispatchEvent(new Event('input', { bubbles: true })); await new Promise(r => setTimeout(r, 250));
      const again = document.querySelector(sel); const rows = [...document.querySelectorAll(list)].map(e => e.textContent);
      return { same: again === f && document.querySelector(top) === head, focus: document.activeElement === again, text: again.value === typed, n0, n: rows.length, all: rows.every(t => /curl/i.test(t)), rows: rows.filter(t => !/curl/i.test(t)).slice(0, 4) };
    }, [where, sel, typed, list]);
    ok(r.same && r.focus && r.text && r.n > 0 && r.n < r.n0 && r.all, `3. ${where}: a search being typed keeps its element, focus and text while the list filters to it`, r);
  }
  {
    const r = await ev(async () => {
      const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.ui.pages = []; L.ui.tab = 'dash'; L.render(); await new Promise(r => setTimeout(r, 60));
      const head = document.querySelector('#view .ph'), sel = document.querySelector('#view [data-bind="dashEx"]');
      L.render(); await new Promise(r => setTimeout(r, 60));
      return document.querySelector('#view .ph') === head && document.querySelector('#view [data-bind="dashEx"]') === sel;
    });
    ok(r, '3. Stats: drawn again, the screen keeps its elements');
  }
  ok(P.errors.length === 0, 'no page errors', P.errors);
  await P.page.context().close();
  }

  // ---- 4. Drags on Plan (guards: each passes on r57, whose page was drawn fresh).
  if (run(4)) {
    const Q = await open(FILE, { browser, clock: '2026-10-24T10:00:00', touch: true });
    // Tall enough that a drag to the day's last exercise needs no scrolling under the finger.
    await Q.page.setViewportSize({ width: 390, height: 3000 });
    const tp = await touchDriver(Q.page);
    const q = (f, a) => Q.page.evaluate(f, a);
    await q(open => { const L = window.__ironlog; L.state.settings.onboarded = true; L.makeDemo(); (new Function('L', open))(L); L.saveNow(); L.ui.tab = 'program'; L.render(); document.querySelectorAll('#view details').forEach(d => { d.open = true; }); }, OPEN);
    await wait(300);
    // What the page shows against what the log says.
    const read = () => q(() => {
      const L = window.__ironlog; const R = L.state.routines.find(r => r.id === L.state.activeRoutineId);
      const d = R.days.find(x => x.id === document.querySelector('#view .pd .pb').closest('.pd').dataset.did);
      const saved = JSON.parse(__stored()); const sR = saved.routines.find(r => r.id === R.id);
      return {
        dom: [...document.querySelectorAll('#view .pd .pb ul.items > li')].map(e => e.dataset.uid), log: d.items.map(i => i.uid), ex: d.items.map(i => i.exId),
        savedSame: JSON.stringify(sR) === JSON.stringify(R),
        ghost: document.querySelectorAll('.sortable-ghost,.sortable-chosen,.sortable-drag').length
      };
    });
    const drag = async (from, to, below, mid) => {
      await Q.page.locator(from).first().scrollIntoViewIfNeeded();
      const gb = await Q.page.locator(from).first().boundingBox(), tb = await Q.page.locator(to).first().boundingBox();
      const x0 = gb.x + gb.width / 2, y0 = gb.y + gb.height / 2, x1 = tb.x + 24, y1 = below ? tb.y + tb.height - 4 : tb.y + 4;
      // An exercise is held, then moved.
      await tp('touchStart', x0, y0); await wait(320);
      for (let k = 1; k <= 20; k++) { await tp('touchMove', x0 + (x1 - x0) * k / 20, y0 + (y1 - y0) * k / 20); await wait(25); if (mid && k === 12) { await q(() => window.__ironlog.render()); await wait(40); } }
      /* The finger rests where it drops, as a finger does: SortableJS reads where a touch drag is every 50 ms
         (_emulateDragOver), so a touch lifted 25 ms after its last move could end before the drag reached the day,
         and on a busy machine it did (r59: once in five here, and on GitHub's WebKit run of 93b20b2, on r58 too). */
      await wait(150);
      await tp('touchEnd', x1, y1); await wait(500);
    };
    const s0 = await read();
    // An exercise dragged from first to last in its day.
    await drag('#view .pd .pb ul.items > li:first-child .pl', '#view .pd .pb ul.items > li:last-child', true);
    const s1 = await read();
    ok(s1.log[0] !== s0.log[0] && s1.log.length === s0.log.length && [...s1.log].sort().join() === [...s0.log].sort().join() && s1.dom.join() === s1.log.join() && s1.savedSame && !s1.ghost,
      '4. an exercise dragged down its day moves in the log, once, and the page shows the log\'s order with no drag left behind', { s0: s0.log, s1 });
    // Then the arrows still move the exercises the page shows.
    // The arrows are in Day Options, Reorder Exercises.
    await q(open => { const L = window.__ironlog; L.ACT.dayOrder({ dataset: { id: L.ui.dayFocus } }); }, OPEN); await wait(100);
    await Q.page.locator('#modal [data-act="iMove"][data-by="1"]').first().click(); await wait(200);
    await q(() => window.__ironlog.ACT.mClose()); await wait(200);
    const s2 = await read();
    ok(s2.dom.join() === s2.log.join() && s2.log[0] === s1.log[1] && s2.log[1] === s1.log[0], '4. after the drag, ↓ moves the exercise the page shows, and the page follows the log', { s1: s1.log, s2 });
    const s5 = await read();
    // A draw in the middle of a drag (a sync bringing another phone's change) drops the drag.
    await drag('#view .pd .pb ul.items > li:first-child .pl', '#view .pd .pb ul.items > li:last-child', true, true);
    const s6 = await read();
    ok(s6.log.join() === s5.log.join() && s6.dom.join() === s6.log.join() && !s6.ghost && s6.savedSame, '4. a draw mid-drag puts the exercise back, with nothing saved and no drag left behind', { s5: s5.log, s6 });
    ok(!Q.errors.length, '4. no page errors', Q.errors);
    await Q.page.context().close();
  }

  // ---- 5. Found in the move (each fails on r57).
  if (run(5)) {
    const Q = await open(FILE, { browser, clock: '2026-10-24T10:00:00' });
    const r = await Q.page.evaluate(async () => {
      const L = window.__ironlog; L.state.settings.onboarded = true; L.makeDemo();
      L.state.injuries = [{ id: 'i1', m: 'j_shoulder', date: '2026-10-01', note: '' }]; L.state = L.normalize(L.state); L.saveNow();
      L.ui.tab = 'dash'; L.render(); await new Promise(r => setTimeout(r, 100));
      document.querySelectorAll('#view details').forEach(d => { d.open = true; });
      const sec = document.querySelector('#view [data-mkey="volume"]');
      const row = sec && [...sec.querySelectorAll('p')].find(e => /Shoulder/.test(e.textContent));
      const bar = sec && [...sec.querySelectorAll('.mrow')].some(e => /Shoulder/.test(e.textContent));
      return { broke: /Something broke/.test(document.getElementById('view').innerText), row: row ? row.innerText.replace(/\s+/g, ' ').trim() : null, bar, log: L.logBuf.filter(x => x.a === 'render').length };
    });
    ok(!r.broke && !r.log && r.row && /^Targets paused for injury: .*Shoulder/.test(r.row) && !r.bar, '5. Stats draws with a joint flagged as injured, naming the joint as injured with no sets or target', r);
    const tips = await Q.page.evaluate(async () => {
      const L = window.__ironlog; L.state.settings.heightCm = 177.8; L.state.settings.unit = 'lb';
      L.state.measurements.push({ id: 'm9', date: '2026-10-20', demo: false, waist: 84 }); L.state = L.normalize(L.state); L.saveNow();
      L.ui.tab = 'dash'; L.render(); await new Promise(r => setTimeout(r, 100));
      document.querySelectorAll('#view details').forEach(d => { d.open = true; });
      const t = document.querySelector('#view .whtr .hastip');
      return { stats: t ? t.dataset.tip : null, suite: L.whtrLine(true) };
    });
    ok(tips.stats && /height 5'10"\. Under 0\.50 healthy/.test(tips.stats) && /Unlike BMI it does not count muscle against you\.$/.test(tips.stats), '5. the waist-to-height tip says the height with its inch mark and all that follows it', tips.stats);
    const today = await Q.page.evaluate(() => { const d = document.createElement('div'); d.innerHTML = window.__ironlog.whtrLine(true); const t = d.querySelector('.hastip'); return t ? t.dataset.tip : null; });
    ok(today && /height 5'10"\. Under 0\.50/.test(today), '5. the same line on Today\'s tape measurements says it all too', today);
    await Q.page.context().close();
  }

  // ---- 6. 339 (i): Stats says "Best estimate", not "e1RM", with a tip that it is an estimated one-rep max.
  if (run(6)) {
    const Q = await open(FILE, { browser, clock: '2026-10-24T10:00:00' });
    const r = await Q.page.evaluate(async () => {
      const L = window.__ironlog; L.state.settings.onboarded = true; L.makeDemo(); L.saveNow();
      // A lift's numbers are on its own page in 3.0: the number at the top, its Records and its chart.
      L.ACT.liftOpen({ dataset: { ex: 'bench' } }); await new Promise(r => setTimeout(r, 300));
      document.querySelectorAll('#view details').forEach(d => { d.open = true; });
      await new Promise(r => setTimeout(r, 100));
      const sec = document.getElementById('view');
      const tile = sec.querySelector('.lp-n');
      const tip = tile && tile.querySelector('[data-tip]');
      const head = [...sec.querySelectorAll('#lift-records .nav .a b')].map(t => t.textContent);
      const ch = document.getElementById('chEx');
      return { text: /e1RM/.test(sec.innerText), tile: tile ? tile.innerText.replace(/\s+/g, ' ').trim() : null, tip: tip ? tip.dataset.tip : null, head, chart: ch ? ch.getAttribute('aria-label') : null };
    });
    ok(!r.text && r.tile && /^\d+(\.\d+)? ?lb .*Best estimate for 1 rep/.test(r.tile) && r.tip && /^Best estimate, or e1RM: the most you could likely lift once\b.*Not a tested max/.test(r.tip) && r.head.includes('Best Estimate') && /^Best Estimate by workout: \d+(\.\d+)?\slb on /.test(r.chart),
      '6. Lifts says Best estimate on its tile, its table and its chart, never e1RM, the tile\'s tip saying it is an estimated one-rep max (e1RM)', r);
    await Q.page.context().close();
  }

  // ---- 7. 339 (h): in a session on a day of the routine, a lift's usual sets are the plan's, so fewer sets never become the usual.
  // Since the review of r58, each such session keeps the sets its plan gave the lift then (`ps`), written by Finish, and is read by them.
  if (run(7)) {
    const Q = await open(FILE, { browser, clock: '2026-10-15T10:00:00' });
    const q = (f, a) => Q.page.evaluate(f, a);
    // A routine of one day, bench press planned at 4 sets of 6 to 10, and the sessions given (sets as [load, reps], then
    // the sets the plan gave it then, as Finish saves them on a day of the routine: 4 unless given).
    const log = (planned, sets) => q(([planned, sets]) => {
      const L = window.__ironlog; const s = L.state; s.settings.onboarded = true; s.settings.unit = 'kg';
      const R = { id: 'R58', name: 'R58', schedule: 'cycle', days: [{ id: 'D58', name: 'Push', rest: false, items: [{ uid: 'i58', exId: 'bench', sets: 4, repMin: 6, repMax: 10, rir: 1, rest: 120, inc: 2.5, ss: null }] }] };
      s.routines = [R]; s.activeRoutineId = 'R58'; s.draft = null; s.deloadWeek = null; s.injuries = [];
      // planned: bench on the routine's day; 'free': bench in Freestyle sessions; false: floor press, on no day of the routine, in Freestyle.
      const exId = planned ? 'bench' : 'floorPress'; const day = planned === true;
      s.sessions = sets.map(([id, date, w, reps, ps]) => ({ id, date, dayIdx: 0, dayId: day ? 'D58' : null, dayName: day ? 'Push' : 'Session', routineId: day ? 'R58' : '', free: !day, notes: '', ex: [{ exId, rr: [6, 10], sets: reps.map(r => ({ w, r, rir: 1, warm: false, drop: false })), ...(day ? { ps: ps || 4 } : {}) }] }));
      L.state = L.normalize(s); L.invalidate(); L.saveNow();
      const I = L.IDX(); const xs = I.byEx[exId] || [];
      const g = L.suggest(exId, { sets: 4, repMin: 6, repMax: 10, rir: 1, rest: 120, inc: 2.5 }, {});
      return { short: xs.map(x => x.short || null), basis: g.basis || null, target: g.target, text: g.text, n: ((I.exStats[exId] || {}).trend || {}).n, prs: I.prs.filter(p => p.exId === exId && p.big).map(p => p.sid) };
    }, [planned, sets]);
    const S = [['h1', '2026-10-01', 100, [8, 8, 8, 8]], ['h2', '2026-10-08', 100, [9, 9, 9]], ['h3', '2026-10-12', 100, [9, 9, 9]]];
    const pl = await log(true, S);
    ok(pl.short[1] === 'sets' && pl.short[2] === 'sets' && pl.basis === '2026-10-01' && /fewer sets/.test(pl.text || '') && pl.n === 3 && pl.prs.includes('h2'),
      '7. bench planned at 4 sets, 100 x 8 x 4 then 100 x 9 x 3 twice: both short of the plan\'s 4 sets, so the target still comes from the 4-set session, Last says fewer sets, and the trend and the PR read them', pl);
    // Guards: a lift on no day of the routine reads its own sessions, as before, so two of 3 sets in a row are its usual; so does a planned lift done in Freestyle.
    const fr = await log(false, S);
    ok(fr.short[1] === 'sets' && !fr.short[2] && fr.basis == null, '7. a lift the routine does not plan (floor press, freestyle) reads its own sessions as before: two of 3 sets in a row are its usual, and the target comes from the last', fr);
    const fb = await log('free', S);
    ok(fb.short[1] === 'sets' && !fb.short[2] && fb.basis == null, '7. bench, planned at 4, done in Freestyle sessions the same way reads its own sessions too, as before', fb);
    // From the review of r58 (fails on 5eb8d03, passes on r57; the next case fails on both): six weeks of 3 sets, 100 to 112.5, done to a plan of 3,
    // then the plan raised to 4. Each session is read by its own plan, so none is short and the target comes from the last.
    const WK = ['2026-09-03', '2026-09-10', '2026-09-17', '2026-09-24', '2026-10-01', '2026-10-08'];
    const up = await log(true, [100, 102.5, 105, 107.5, 110, 112.5].map((w, i) => ['u' + i, WK[i], w, [8, 8, 8], 3]));
    ok(up.short.every(x => x === null) && up.basis == null && !/fewer sets/i.test(up.text || '') && /at 112\.5\skg$/.test(up.target || ''),
      '7. a plan raised from 3 sets to 4 after six sessions of 3 done to a plan of 3: none of them is short, and the target comes from the last (112.5), not the first', up);
    // The coach's two ways: a set taken off (4 to 3, after 100 x 8 x 4), five weeks of 3 to 110, then the set put back and a
    // session of 3 at 112.5: only that one is short of its plan's 4, which a session has done, so the target stays at 110.
    const back = await log(true, [[100, 4, 4], [102.5, 3, 3], [105, 3, 3], [107.5, 3, 3], [110, 3, 3], [112.5, 3, 4]].map(([w, n, ps], i) => ['b' + i, WK[i], w, Array(n).fill(8), ps]));
    ok(back.short.slice(0, 5).every(x => x === null) && back.short[5] === 'sets' && back.basis === '2026-10-01' && /at 110\skg$/.test(back.target || ''),
      '7. a set taken off and put back: the sessions of 3 done to a plan of 3 stay as they were, and only the session of 3 after it went back to 4 is short (the target from 110, not 100)', back);
    // Finish saves the sets the plan gave each lift on a day of the routine, and nothing in Freestyle; an edit from History
    // keeps the sets saved with it, whatever the plan says by then.
    const fin = await q(async () => {
      const L = window.__ironlog; const s = L.state; s.settings.onboarded = true; s.settings.autoDone = true; s.sessions = []; s.draft = null; L.makeDemo();
      for (const k of ['sessions', 'bodyweights', 'measurements']) for (const x of s[k]) delete x.demo; L.invalidate();
      L.ui.tab = 'today'; L.render(); await new Promise(r => setTimeout(r, 100));
      document.querySelector('.hero [data-act="startSession"]').click(); await new Promise(r => setTimeout(r, 150));
      const d = s.draft; const R = s.routines.find(r => r.id === d.routineId);
      for (const b of d.ex) Object.assign(b.sets[0], { w: b.sets[0].w || 20, r: 8, done: true });
      d._rampAsked = true; d._leftAsked = true; L.ACT.finishNow(); await new Promise(r => setTimeout(r, 300));
      const sv = L.sortedSessions().slice(-1)[0];
      const planned = sv.ex.map(b => [b.ps, L.planItemOf(R, b.exId, d.dayId).sets]);
      const it = L.planItemOf(R, sv.ex[0].exId, d.dayId); const was = it.sets; it.sets = was + 1;
      L.ui.tab = 'history'; L.render(); L.ACT.histEdit({ dataset: { id: sv.id } }); await new Promise(r => setTimeout(r, 100));
      s.draft.ex[0].sets[0].r = 9; s.draft._rampAsked = true; L.ACT.finishNow(); await new Promise(r => setTimeout(r, 300));
      const ed = s.sessions.find(x => x.id === sv.id); const edited = !s.draft && ed.ex[0].sets[0].r === 9;
      it.sets = was;
      L.ui.tab = 'today'; L.render(); await new Promise(r => setTimeout(r, 100));
      // A blank session: a lift the routine plans, added to it; since r70 (NEW-51) it saves the sets of the routine's day
      // nearest to what it did while the routine is followed (Freestyle mode saves none: tests/r70.js section 1).
      L.ACT.startFree(); await new Promise(r => setTimeout(r, 150));
      const f = s.draft; const exId = it.exId; f.ex.push(L.newBlock(exId, L.planFor(exId, null, null, false, f.date), {})); Object.assign(f.ex[f.ex.length - 1].sets[0], { w: 20, r: 8, done: true });
      f._rampAsked = true; f._leftAsked = true; L.ACT.finishNow(); await new Promise(r => setTimeout(r, 300));
      const fs = s.sessions.find(x => x.id === f.id) || { ex: [] };
      return { planned, edited, kept: [ed.ex[0].ps, was], free: { free: !!fs.free, ex: fs.ex.map(b => [b.exId, 'ps' in b]) }, saved: JSON.parse(__stored()).sessions.find(x => x.id === sv.id).ex.map(b => b.ps) };
    });
    ok(fin.planned.length > 0 && fin.planned.every(([a, b]) => a === b) && fin.saved.every(x => typeof x === 'number'), '7. Finish on a day of the routine saves, with each lift, the sets its plan gives it', fin);
    ok(fin.edited && fin.kept[0] === fin.kept[1], '7. an edit from History keeps the sets saved with the session, after the plan changed', fin);
    ok(fin.free.free && fin.free.ex.length === 1 && fin.free.ex[0][1] === true, '7. a blank session of a lift the routine plans saves its nearest day\'s sets while the routine is followed (r70, NEW-51)', fin.free);
    await Q.page.context().close();
  }

  // ---- 8. Two PR notions, not three (343 6): a PR is a set stronger than every earlier one, the counted
  // PR of Recent PRs and the recap; a heavier set that is not one is Heaviest yet. The toast, the row's
  // mark, the Lifts chart's diamonds, the preview's PR last time and Readiness read that one PR.
  if (run(8)) {
    const Q = await open(FILE, { browser, clock: '2026-10-15T10:00:00' });
    const r = await Q.page.evaluate(async () => {
      const L = window.__ironlog; const s = L.state; s.settings.onboarded = true; s.settings.unit = 'kg';
      const R = { id: 'R58', name: 'R58', schedule: 'cycle', days: [{ id: 'D58', name: 'Push', rest: false, items: [{ uid: 'i58', exId: 'bench', sets: 1, repMin: 3, repMax: 10, rir: 1, rest: 120, inc: 2.5, ss: null }] }] };
      s.routines = [R]; s.activeRoutineId = 'R58'; s.draft = null; s.deloadWeek = null; s.injuries = [];
      // 100 x 10 to failure (an estimate of about 133), then 120 x 3 to failure: heavier than ever, but weaker (about 127).
      const ses = (id, date, w, r, chk) => ({ id, date, dayIdx: 0, dayId: 'D58', dayName: 'Push', routineId: 'R58', free: false, notes: '', chk, ex: [{ exId: 'bench', rr: [3, 10], sets: [{ w, r, rir: 0, warm: false, drop: false }] }] });
      s.sessions = [ses('p1', '2026-09-20', 100, 10, { sleep: 3, energy: 3, joints: 3 }), ses('p2', '2026-09-27', 120, 3, { sleep: 3, energy: 3, joints: 3 })];
      L.state = L.normalize(s); L.invalidate(); L.saveNow();
      const I = L.IDX();
      const list = I.prs.filter(p => p.sid === 'p2').map(p => ({ type: p.type, big: p.big }));
      // The live toast's reading of a set of 122 x 3 to failure: a best for 1 to 5 reps, weaker than 100 x 10.
      const live = L.livePR('bench', { w: 122, r: 3, rir: 0, warm: false, drop: false, done: true }, '2026-10-15');
      // A lift's chart is on its own page in 3.0.
      L.ACT.liftOpen({ dataset: { ex: 'bench' } }); await new Promise(r => setTimeout(r, 300));
      const ch = window.Chart && window.Chart.getChart(document.getElementById('chEx'));
      const styles = ch ? ch.data.datasets[0].pointStyle : null;
      return { list, live, styles };
    });
    ok(r.list.length === 1 && r.list[0].type === 'Weight PR' && !r.list[0].big, '8. the setup: 120 x 3 after 100 x 10 is a heavier set, not a PR (Heaviest yet)', r.list);
    ok(r.live == null, '8. the toast and the row\'s PR mark: a best for its reps that is weaker than an earlier set is no PR (r57 announced it as a new best estimate)', r.live);
    ok(Array.isArray(r.styles) && r.styles[1] === 'circle', '8. the Lifts chart marks no PR on the heavier set that was not one (r57 drew it as a PR diamond)', r.styles);
    // The toast and the list read one rule, set by set: a best within its band of reps, weaker than an earlier set, is neither; one stronger than every earlier set is both (a guard).
    const pr = await Q.page.evaluate(() => {
      const L = window.__ironlog; const s = L.state;
      const ses = (id, date, sets) => ({ id, date, dayIdx: 0, dayId: null, dayName: 'S', routineId: '', free: true, notes: '', ex: [{ exId: 'bench', rr: [6, 10], sets: sets.map(([w, r, rir]) => ({ w, r, rir, warm: false, drop: false })) }] });
      s.routines[0].days[0].items = []; s.sessions = [ses('a', '2026-10-01', [[120, 3, 0]]), ses('b', '2026-10-08', [[90, 8, 1], [90, 8, 1]])];
      s.draft = null; L.state = L.normalize(s); L.invalidate();
      const one = (w, r, rir) => {
        const live = L.livePR('bench', { w, r, rir, done: true }, '2026-10-15');
        const st = L.normalize(JSON.parse(JSON.stringify(L.state))); st.sessions.push(ses('x', '2026-10-15', [[w, r, rir]]));
        const was = L.state; L.state = L.normalize(st); L.invalidate();
        const listed = L.IDX().prs.filter(p => p.sid === 'x' && p.big).map(p => p.type); L.state = was; L.invalidate();
        return { live, listed };
      };
      return { band: one(92.5, 8, 1), stronger: one(110, 8, 1) };
    });
    ok(pr.band.live === null && !pr.band.listed.length, '8. 92.5 x 8 after 120 x 3 to failure and 90 x 8: a best for 6 to 10 reps, weaker than 120 x 3, is neither announced nor listed (r57 announced it)', pr.band);
    ok(!!pr.stronger.live && pr.stronger.listed.length === 1, '8. 110 x 8, stronger than every earlier set, is announced and listed alike (a guard)', pr.stronger);
    await Q.page.context().close();
  }

  // ---- 9. 339 (e): a muscle has a default weekly target when lifters train it directly for size; any
  // other is tracked only until the lifter gives it a target (Set a target, a focus, or one typed before
  // r58 on a muscle that counted it then), which then counts everywhere a target counts.
  if (run(9)) {
    const Q = await open(FILE, { browser, clock: '2026-10-24T10:00:00' });
    const q = (f, a) => Q.page.evaluate(f, a);
    await q(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.makeDemo(); L.state.settings.hidden = []; L.saveNow(); });
    // How Stats' Recent average and Plan's Weekly volume show a muscle, the map's count, and the muscle's status.
    const look = m => q(async m => {
      const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.ui.pages = [];
      // A row's count, and the words "No target" where it has none.
      const row = sel => { const r = [...document.querySelectorAll(sel + ' .mrow')].find(e => e.children[0] && e.children[0].textContent === L.ML[m]); return r ? r.querySelector('.r').textContent.replace(' / ', '/') + (/No target/.test(r.textContent) ? ' No target' : '') : null; };
      L.ui.tab = 'dash'; L.render(); await new Promise(r => setTimeout(r, 100)); document.querySelectorAll('#view details').forEach(d => { d.open = true; });
      // Since 2.90 a muscle with no target is under Show N More on Stats: it is opened as a lifter taps it.
      const more = document.querySelector('#view [data-mkey="volume"] [data-act="dashMore"][data-k="tracked"]'); if (more) { more.click(); await new Promise(r => setTimeout(r, 100)); }
      const stats = row('#view [data-mkey="volume"]');
      // Plan's weekly sets are a sheet in 3.0.
      L.ui.tab = 'program'; L.ui.planView = 'routine'; L.render(); await new Promise(r => setTimeout(r, 100));
      document.querySelector('#view [data-act="pvolOpen"]').click(); await new Promise(r => setTimeout(r, 100));
      const plan = row('#modal');
      L.ACT.mClose();
      L.ui.tab = 'today'; L.render(); await new Promise(r => setTimeout(r, 100));
      const map = (document.querySelector('#view [data-mkey="map"] .sec-s') || {}).textContent || '';
      return { stats, plan, map, st: L.muscleStatus(L.actualAvg4())[m].st };
    }, m);
    const traps = await look('traps'), chest = await look('chest');
    ok(/No target$/.test(traps.stats || '') && /No target$/.test(traps.plan || '') && traps.st === 'track', '9. traps, given no target, sets count, no target on Stats and Plan, with no target', traps);
    ok(/\/10-20$/.test(chest.stats || '') && chest.st !== 'track', '9. chest keeps its default target, 10 to 20', chest);
    ok(/of 12 on target/.test(traps.map), '9. the muscle map counts the 12 muscles with a target', traps.map);
    // A target typed before r58 for traps counts as it did on r57; one typed for serratus does not, as r57
    // never counted one on the four tracked since r29 (a log from before r29 can hold their old numbers),
    // until Set a target gives it one, with those numbers. The log is saved with them and opened again, as one
    // saved before r58 is: since 2.73 the app records such a target as the lifter's once, at start (the full
    // review's L01-5), instead of reading it from its number at every read.
    await q(() => { const L = window.__ironlog; L.state.settings.bands.traps = [8, 14]; L.state.settings.bands.serratus = [3, 6]; L.saveNow(); L.invalidate(); });
    await Q.page.reload(); await Q.page.waitForFunction(() => window.__ironlog && window.__ironlog.state); await Q.page.waitForTimeout(300);
    const tt = await look('traps'), ts = await look('serratus');
    ok(/\/8-14$/.test(tt.stats || '') && /\/8-14$/.test(tt.plan || '') && tt.st !== 'track' && /No target$/.test(ts.stats || '') && ts.st === 'track' && /of 13 on target/.test(ts.map),
      '9. a target typed for traps (8 to 14) counts on Stats, Plan and the map; one typed for serratus before r58, which r57 never counted, does not', { tt, ts });
    await q(() => { const L = window.__ironlog; L.state.settings.ownTargets = [...(L.state.settings.ownTargets || []), 'serratus']; L.saveNow(); L.invalidate(); });
    const ts2 = await look('serratus');
    ok(/\/3-6$/.test(ts2.stats || '') && ts2.st !== 'track' && /of 14 on target/.test(ts2.map), '9. given a target (Set a Target), serratus counts with the numbers it had, 3 to 6', ts2);
    await q(() => { const L = window.__ironlog; delete L.state.settings.ownTargets; L.saveNow(); L.invalidate(); });
    // Weekly Set Targets is a page of Settings in 3.0: every muscle has two boxes, and a number typed in one gives it a target.
    const ui1 = await q(async () => {
      const L = window.__ironlog; L.state.settings.bands.traps = [...L.BANDS.traps]; L.state.settings.bands.serratus = [...L.BANDS.serratus]; delete L.state.settings.ownTargets; L.saveNow(); L.invalidate();
      if (L.ui.modal) L.ACT.mClose(); L.ui.pages = []; L.ui.tab = 'settings'; L.render(); L.ACT.bandsGo({ dataset: {} }); await new Promise(r => setTimeout(r, 100));
      const all = document.querySelector('#setPage [data-act="prioAll"]'); if (all) { all.click(); await new Promise(r => setTimeout(r, 100)); }
      const rowOf = m => document.querySelector('#set-' + m);
      const boxes = m => [...rowOf(m).querySelectorAll('input[data-band]')];
      const bare = m => ({ empty: boxes(m).length === 2 && boxes(m).every(b => b.value === '' && b.placeholder === '–'), said: /Counted, with no target/.test(rowOf(m).textContent), off: !!rowOf(m).querySelector('[data-act="tgtOff"]') });
      const out = { forearms: bare('forearms'), chest: { boxes: boxes('chest').length, said: /Counted, with no target/.test(rowOf('chest').textContent), off: !!rowOf('chest').querySelector('[data-act="tgtOff"]') } };
      const type = async v => { const box = boxes('forearms')[0]; box.value = v; box.dispatchEvent(new Event('input', { bubbles: true })); box.dispatchEvent(new Event('change', { bubbles: true })); await new Promise(r => setTimeout(r, 1500)); };
      await type('4');
      out.after = { boxes: boxes('forearms').length, off: !!rowOf('forearms').querySelector('[data-act="tgtOff"]'), own: (L.state.settings.ownTargets || []).slice(), saved: (JSON.parse(__stored()).settings.ownTargets || []).slice(), st: L.muscleStatus({ forearms: 0 })['forearms'].st };
      await type('9');
      out.typed = L.state.settings.bands.forearms.slice();
      const u0 = L.undoStack.length;
      rowOf('forearms').querySelector('[data-act="tgtOff"]').click(); await new Promise(r => setTimeout(r, 300));
      const now = bare('forearms');
      out.off = { own: L.state.settings.ownTargets || null, band: L.state.settings.bands.forearms.slice(), app: [...L.BANDS.forearms], undo: L.undoStack.length - u0, offer: now.empty && now.said && !now.off };
      return out;
    });
    ok(ui1.forearms.empty && ui1.forearms.said && !ui1.forearms.off && ui1.chest.boxes === 2 && !ui1.chest.said && !ui1.chest.off, '9. Weekly Set Targets: forearms, with no target, has two empty boxes and says it is counted with no target; chest has its boxes and says no such thing', ui1);
    ok(!!ui1.after && ui1.after.boxes === 2 && ui1.after.off && ui1.after.own.join() === 'forearms' && ui1.after.saved.join() === 'forearms' && ui1.after.st === 'under', '9. Set a Target gives forearms its boxes, at once, saved, and its target counts (no sets reads under it)', ui1.after);
    ok(!!ui1.off && ui1.typed[0] === 9 && ui1.off.own == null && ui1.off.band.join() === ui1.off.app.join() && ui1.off.undo === 1 && ui1.off.offer, '9. Remove Target takes the target off (back to the app\'s numbers, the setting gone), with an Undo step', ui1);
    // Default targets takes every target the lifter gave back off, with an Undo step.
    const def = await q(async () => {
      const L = window.__ironlog; L.state.settings.ownTargets = ['forearms', 'neck']; L.saveNow(); L.invalidate();
      L.ui.pages = []; L.ui.tab = 'settings'; L.render(); L.ACT.bandsGo({ dataset: {} }); await new Promise(r => setTimeout(r, 100));
      const bd = document.querySelector('#setPage [data-act="bandsDefault"]'); if (bd.disabled) return { disabled: true };
      bd.click(); await new Promise(r => setTimeout(r, 300));
      const after = L.state.settings.ownTargets || null; L.ACT.undo(); await new Promise(r => setTimeout(r, 300));
      return { after, back: (L.state.settings.ownTargets || []).join() };
    });
    ok(def.after == null && def.back === 'forearms,neck', '9. Default Targets takes the targets given back off, and Undo puts them back', def);
    // The muscle map's legend says what Tracked only means for every such muscle, not only the four tracked since r29 (the review of r58).
    const tip = await q(async () => {
      const L = window.__ironlog; L.ui.pages = []; L.ui.tab = 'today'; L.render(); await new Promise(r => setTimeout(r, 150));
      document.querySelectorAll('#view details').forEach(d => { d.open = true; });
      const i = document.querySelector('#view .bm-legend .st-track'); return i && i.parentElement.dataset.tip.replace(/\*\*/g, ''); // as shown: the marks gone
    });
    // Reworded in 2.34 (99, V 2026-11-08: plainer, not longer); the same two things said.
    ok(tip === 'Sets count, but there\'s no target to hit. Set one in Settings, Weekly Set Targets.', '9. the map\'s No target tip covers every muscle with no target and says how to give one', tip);
    ok(!Q.errors.length, '9. no page errors', Q.errors);
    await Q.page.context().close();
  }

  await browser.close();
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})();
