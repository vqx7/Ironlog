// Every sheet the app opens, in the states a lifter meets it in, as [name, the log and tab, the taps that open the
// sheet, what the sheet must show], and below them every screen: read by tests/screens.js (size, reach, legibility),
// tests/r62.js (each drawn with nothing undefined), tests/wording.js and tests/messages.js. The seeds are code run in the page with L, the app's window.__ironlog.
// The starter routine's ids are made at random, so they are fixed: a failure names the same routine on every run.
const FIX = "const m={};L.state.routines.forEach((r,i)=>{m[r.id]='R'+i;r.id='R'+i;});L.state.activeRoutineId=m[L.state.activeRoutineId]||L.state.activeRoutineId;L.state.sessions.forEach(s=>{if(m[s.routineId])s.routineId=m[s.routineId];});L.saveNow();";
const DEMO = 'L.state.settings.onboarded=true;L.makeDemo();' + FIX;
const KG = "L.state.settings.unit='kg';L.saveNow();";
const DARK = "L.state.settings.theme='dark';L.saveNow();";
const ACTIVE = 'const R=L.state.routines.find(r=>r.id===L.state.activeRoutineId);';
const DAY = ACTIVE + 'const di=String(R.days.findIndex(x=>!x.rest&&x.items.length));';
const START = DAY + "L.ui.tab='today';L.ACT.startSession({dataset:{day:di}});";
const TAP = (act, ds) => `L.ACT.${act}({dataset:${JSON.stringify(ds)}});`;
const OPEN = o => `L.openModal(${JSON.stringify(o)});`;
const SAVED = "const sv=[...L.state.sessions].sort((a,b)=>a.date<b.date?1:-1)[0];";
// [name, the log and tab, the taps that open the sheet, what the sheet must show]
const SHEETS = [
  ['the menu', DEMO, OPEN({ kind: 'menu' }), /Your Data and Backups/],
  ['the Guide, closed', DEMO, OPEN({ kind: 'guide', open: '' }), /How this works|Guide/i],
  ['the Guide, a topic open', DEMO + KG, OPEN({ kind: 'guide', open: 'rules' }), /A target is not a record/],
  ['the calendar', DEMO, OPEN({ kind: 'calendar', ym: '2026-10' }), /October|2026/],
  ['Take a Break, a deload', DEMO, TAP('brkOpen', {}), /Take a Break/],
  ['Take a Break, a rest week', DEMO, TAP('brkOpen', { k: 'rest' }) + "{const f=document.querySelector('#modal select[data-bind=brkFor]');f.value='7';f.dispatchEvent(new Event('change',{bubbles:true}));}", /Rest 7 Days/],
  ['Take a Break, one on and one planned', DEMO + "L.state.breaks=[{k:'deload',from:L.today(),to:L.addDays(L.today(),2)},{k:'rest',from:L.addDays(L.today(),20),to:L.addDays(L.today(),26)}];L.state.injuries=[{id:'i1',m:'j_knee',note:'',date:L.today()}];L.saveNow();", TAP('brkOpen', {}), /On and Planned/i],
  ['a day with two sessions', DEMO + SAVED + "{const c=JSON.parse(JSON.stringify(sv));c.id='two';c.t=(sv.t||0)+3600e3;L.state.sessions.push(c);L.state=L.normalize(L.state);L.invalidate();L.saveNow();}", SAVED + "L.openModal({kind:'day',date:sv.date});", /Open in History[\s\S]*Open in History/],
  ['a question', DEMO, "L.openModal({kind:'confirm',title:'Delete this?',body:'It goes to Recently Deleted.',okLabel:'Delete',fn:()=>{},danger:true});", /Delete this\?/],
  ['a question with a second choice', DEMO, "L.openModal({kind:'confirm',title:'Save the sets?',body:'Two are not ticked.',okLabel:'Save',fn:()=>{},alt:{label:'Discard',fn:()=>{}}});", /Discard/],
  ['a question with a quiet choice', DEMO, "L.openModal({kind:'confirm',title:'Keep it?',body:'Body.',okLabel:'Keep',fn:()=>{},alt:{label:'Not Now',quiet:true,fn:()=>{}}});", /Not Now/],
  ['the picker, add to a session', DEMO + START, OPEN({ kind: 'picker', mode: 'addBlock', title: 'Add Exercise to Session', q: '', m: '' }), /Pick for Me/],
  ['the picker, searched', DEMO + START, OPEN({ kind: 'picker', mode: 'addBlock', title: 'Add Exercise to Session', q: 'press', m: '' }), /Press/],
  ['the picker, one muscle', DEMO + START, OPEN({ kind: 'picker', mode: 'addBlock', title: 'Add Exercise to Session', q: '', m: 'biceps' }), /Curl/],
  ['the picker, swap in a session', DEMO + START, TAP('bMenuDo', { op: 'bSwap', b: '0' }), /^Swap Incline Barbell Bench Press\s/],
  ['the picker, add to a day', DEMO, "L.ui.tab='program';L.render();" + ACTIVE + "L.openModal({kind:'picker',mode:'addDay',day:0,title:'Add to Day 1',q:'',m:''});", /Create Exercise/],
  ['a new exercise', DEMO, TAP('exNew', {}), /New Exercise/],
  ['an exercise edited, more options open', DEMO, "L.openModal({kind:'exEdit',isNew:false,e:{...L.EX('bench'),incRaw:'',maxRaw:'',barRaw:'',bwfRaw:''}});", /Edit Exercise/],
  ['a bodyweight exercise edited', DEMO, "L.openModal({kind:'exEdit',isNew:false,e:{...L.EX('pullup'),incRaw:'',maxRaw:'',barRaw:'',bwfRaw:''}});", /Share of Bodyweight/],
  ['the exercise menu in a session', DEMO + START, TAP('bMenu', { b: '0' }), /Equipment/],
  ['the Equipment sheet in a session', DEMO + START, TAP('bMenuDo', { op: 'machineOpen', b: '0' }), /Add Equipment/],
  ['Make a Variation in a session', DEMO + START, TAP('bMenuDo', { op: 'varOpen', b: '0' }), /Make and Swap In/],
  ['Take a Break, an injury', DEMO, TAP('brkOpen', { k: 'injury' }), /Go Easy on My/],
  ['an injury cleared', DEMO + "L.state.injuries=[{id:'i1',m:'chest',note:'',date:L.today()}];L.saveNow();", TAP('injClear', { id: 'i1' }), /Chest Better/],
  ['the recap after Finish', DEMO + START + "{const b=L.state.draft.ex[0];b.sets.forEach(x=>{x.r=8;x.done=true;if(x.w==null)x.w=b.sw||40;});L.state.draft._rampAsked=true;L.state.draft._leftAsked=true;}", 'L.ACT.finishNow();await new Promise(r=>setTimeout(r,300));', /4 sets/],
  ['import, the text step', DEMO, OPEN({ kind: 'imp', step: 'input', text: '', err: '' }), /Import/],
  ['the routine templates', DEMO, OPEN({ kind: 'templates', from: 'plan' }), /Choose a Routine/],
  ['the routine templates on a first run', 'L.saveNow();', OPEN({ kind: 'templates', from: 'welcome' }), /Choose a Routine/],
  ['the routine templates after an import', 'L.saveNow();', OPEN({ kind: 'templates', from: 'welcome', imported: true }), /Your workouts are in/],
  ['when a ready-made routine is trained', DEMO, OPEN({ kind: 'whenTrain', k: 'ul4', from: 'plan', on: [0, 1, 3, 4] }), /Mon: Upper A[\s\S]*Tue: Lower A/],
  ['when a ready-made routine is trained, too few days on', DEMO, OPEN({ kind: 'whenTrain', k: 'ul4', from: 'plan', on: [0] }), /Pick 4 days/],
  ['a new routine', DEMO, TAP('rNew', {}), /Build Your Own/],
  ['the muscles of a lift, flat', DEMO, OPEN({ kind: 'exMus', exId: 'bench' }), /Muscles: /],
  ['a lift goal, none set', DEMO, OPEN({ kind: 'goal', exId: 'bench' }), /Goal: /],
  ['a lift goal, set', DEMO + "{const e=L.state.exercises.find(x=>x.id==='bench');e.goal={w:120,r:5};L.saveNow();}", OPEN({ kind: 'goal', exId: 'bench' }), /Remove Goal/],
  ['a load step', DEMO + START, TAP('equipOpen', { b: '0' }), /Weight and Equipment/],
  ['log cardio', DEMO, OPEN({ kind: 'cardio' }), /Log Cardio/],
  ['log cardio in kg', DEMO + KG, OPEN({ kind: 'cardio' }), /km|Distance/],
  ['type or dictate sets', DEMO + START, TAP('bMenuDo', { op: 'bQuick', b: '0' }), /Type or Dictate/],
  ['type sets in kg with RPE', DEMO + KG + "L.state.settings.rirScale='rpe';L.saveNow();" + START, TAP('bMenuDo', { op: 'bQuick', b: '0' }), /in kg\./],
  ['heaviest available', DEMO + START, TAP('equipOpen', { b: '0' }), /Weight and Equipment[\s\S]*Heaviest/],
  ['a calibration set', DEMO + START, TAP('bMenuDo', { op: 'bCal', b: '0' }), /Calibration Set/],
  ['short on time', DEMO + START, TAP('shortOpen', {}), /Short on Time/],
  ['short on time, 30 minutes picked', DEMO + START, TAP('shortOpen', {}) + TAP('shortPick', { v: '30' }), /Short on Time/],
  ['a note on a lift', DEMO + START, TAP('bMenuDo', { op: 'bNote', b: '0' }), /Note[\s\S]*Incline Barbell Bench Press/],
  ['pick for me, today', DEMO, OPEN({ kind: 'pickToday' }), /Pick for Me/],
  ['pick for me, in a session', DEMO + START, OPEN({ kind: 'pickEx' }), /Pick for Me|Add/],
  ['the backup text', DEMO, "L.openModal({kind:'text',title:'Backup Text',help:'Select all and copy.',text:'{\"a\":1}',readonly:true});", /Backup Text/],
  ['install', DEMO, OPEN({ kind: 'install', how: 'menu' }), /Install|home screen/i],
  ['the app icon', DEMO, OPEN({ kind: 'icon' }), /icon/i],
  ['a past workout', DEMO, TAP('pastOpen', { date: '2026-10-20' }), /Log a Past Workout/],
  ['report a problem', DEMO, TAP('fbOpen', {}), /Report|problem/i],
  ['sign in', DEMO, "L.openModal({kind:'account',mode:'signin',email:'',pw:''});", /Sign In/],
  ['the menu, dark', DEMO + DARK, OPEN({ kind: 'menu' }), /Your Data and Backups/],
  // r62's second pass: the lift sheets in the states their actions leave them in.
  ['typed sets not read', DEMO + START, TAP('bMenuDo', { op: 'bQuick', b: '0' }) + "document.querySelector('#qTxt').value='zz';L.ACT.qFill();", /That can\'t be read/],
  ['typed sets, nothing typed', DEMO + START, TAP('bMenuDo', { op: 'bQuick', b: '0' }) + 'L.ACT.qFill();', /Type at least one set/],
  ['typed sets for a timed hold', DEMO + START + "{const b=L.state.draft.ex[0];b.exId='plank';}", OPEN({ kind: 'quick', b: 0, text: '' }), /Plank, in/],
  ['typed sets for a bodyweight lift', DEMO + START + "{const b=L.state.draft.ex[0];b.exId='pullup';}", OPEN({ kind: 'quick', b: 0, text: '' }), /added to bodyweight/],
  ['a calibration set not filled in', DEMO + START, TAP('bMenuDo', { op: 'bCal', b: '0' }) + "document.querySelector('#calPred').value='3';L.ACT.calSave();", /Calibration Set/],
  ['a load step following the dumbbell rack', DEMO + "L.state.settings.gym={u:'lb',db:{lo:5,hi:100,st:5,fine:2.5,fineTo:25}};L.state=L.normalize(L.state);L.invalidate();delete L.EX('dbLateral').inc;L.saveNow();", OPEN({ kind: 'equip', exId: 'dbLateral', plan: { sets: 3, repMin: 12, repMax: 15, rir: 1, rest: 90 } }), /Uses the dumbbells/],
  ['a bodyweight lift\'s goal', DEMO, OPEN({ kind: 'goal', exId: 'pullup' }), /Added Weight/],
  ['the heaviest load of a bodyweight lift', DEMO, OPEN({ kind: 'equip', exId: 'pullup' }), /Heaviest Added/],
  ['a note with text', DEMO + START, "L.openModal({kind:'note',bi:0,title:'Note: Bench',text:'Left shoulder <tight> & sore'});", /Note: Bench/],
  ['one lift\'s goal opened over another\'s, typed in', DEMO, OPEN({ kind: 'goal', exId: 'bench' }) + "document.querySelector('#goalW').value='999';" + OPEN({ kind: 'goal', exId: 'backSquat' }), /Goal: (?!Deleted)/],
  // The plan sheets' states.
  ['the routine templates on a first run, Your Training open', "L.state.settings.profile={goal:'size',days:4};L.saveNow();L.ui.obProf=true;", OPEN({ kind: 'templates', from: 'welcome' }), /Best Fit/],
  ['the routine templates, three days a week', DEMO + "L.state.settings.profile={days:3};L.saveNow();", OPEN({ kind: 'templates', from: 'plan' }), /Full body, 3 days/],
  ['the recap with PRs and an update offer', DEMO, "const R=L.state.routines.find(r=>r.id===L.state.activeRoutineId);const D=R.days.find(x=>!x.rest&&x.items.length);L.openModal({kind:'recap',title:'Workout Saved',on:L.today(),meta:'18 sets',prs:[{name:'Barbell Bench Press',what:'Rep PR, 185 x 9',was:'was 8 reps',more:[]},{name:'Back Squat',what:'Heaviest yet',was:'',more:[]}],did:[{name:'Bench <b> & co',sets:'185×9',got:''}],week:null,lines:[],upd:{rid:R.id,dayId:D.id,dayName:D.name,add:[{exId:'cableFly',plan:{sets:3},uid:'n1',said:'You added Cable Fly'}],swap:[],ss:[]},kept:[],sid:'x'});", /2 New PRs[\s\S]*Changed Today[\s\S]*Add to Plan/i],
  ['the recap with one PR', DEMO, "L.openModal({kind:'recap',title:'Workout Saved',on:L.today(),meta:'3 sets',prs:[{name:'Bench',what:'Rep PR',was:'was 8',more:[]}],did:[],week:null,lines:[],upd:null,kept:[],sid:'x'});", /New PR/i],
  // The exercise sheets' states.
  ['a new exercise from the picker in a session', DEMO + START, OPEN({ kind: 'picker', mode: 'addBlock', title: 'Add Exercise to Session', q: '', m: '' }) + "L.ACT.exNewFromPicker({dataset:{}});", /Create and Add to Workout/],
  ['an exercise edited, shown on the body', DEMO + 'L.ui.exBody=true;', "L.openModal({kind:'exEdit',isNew:false,e:{...L.EX('bench'),incRaw:'',maxRaw:'',barRaw:'',bwfRaw:''}});", /Hide Body/],
  ['a custom exercise edited', DEMO, "L.openModal({kind:'exEdit',isNew:false,e:{...L.EX('bench'),custom:true,incRaw:'2.5',maxRaw:'300',barRaw:'',bwfRaw:'',note:'Pause <1s> & go'}});", /Edit Exercise/],
  ['an exercise edited: renamed, then made bodyweight', DEMO, "L.openModal({kind:'exEdit',isNew:false,e:{...L.EX('bench'),incRaw:'',maxRaw:'',barRaw:'',bwfRaw:''}});" + "{const n=document.querySelector('[data-ebind=\"name\"]');n.value='My bench';n.dispatchEvent(new Event('input',{bubbles:true}));const c=document.querySelector('[data-ebind=\"bw\"]');c.checked=true;c.dispatchEvent(new Event('change',{bubbles:true}));}", /Share of Bodyweight/],
  ['an exercise edited: a helper muscle added, the primary changed', DEMO, "L.openModal({kind:'exEdit',isNew:false,e:{...L.EX('bench'),incRaw:'',maxRaw:'',barRaw:'',bwfRaw:''}});" + "L.ACT.secToggle({dataset:{m:'biceps'}});{const p=document.querySelector('[data-ebind=\"primary\"]');p.value='shoulders';p.dispatchEvent(new Event('change',{bubbles:true}));}", /Helper Muscles/],
  ['a new exercise with no muscle picked', DEMO, "L.openModal({kind:'exEdit',isNew:true,e:{id:'',name:'',primary:'',secondary:[],equip:'machine',bw:false,rare:false,perSide:false,note:'',custom:true,archived:false,incRaw:'',maxRaw:'',barRaw:'',bwfRaw:''}});", /Pick one/],
  ['the muscles of a lift in 3D', DEMO + "L.ACT.mapView({dataset:{v:'3d'}});", OPEN({ kind: 'exMus', exId: 'bench' }), /Muscles: /],
  // The choosing sheets' states.
  ['Limited Equipment, all on', DEMO, "L.ACT.eqOpen({dataset:{day:String(L.state.routines.find(r=>r.id===L.state.activeRoutineId).days.findIndex(x=>!x.rest&&x.items.length))}});", /Limited Equipment/],
  ['Limited Equipment, bodyweight only', DEMO, "L.ACT.eqOpen({dataset:{day:String(L.state.routines.find(r=>r.id===L.state.activeRoutineId).days.findIndex(x=>!x.rest&&x.items.length))}});['barbell','dumbbell','machine','cable','smith','kettlebell','band','landmine','other'].forEach(k=>{const b=document.querySelector('#modal [data-act=\"eqToggle\"][data-k=\"'+k+'\"]');if(b&&b.getAttribute('aria-pressed')==='true')b.click();});", /Limited Equipment/],
  ['short on time, 15 minutes picked', DEMO + START, TAP('shortOpen', {}) + TAP('shortPick', { v: '15' }), /Short on Time/],
  ['pick for me, in a deload week', DEMO + "(ws=>{L.state.breaks=L.withSpan(L.state.breaks||[],{k:'deload',from:ws,to:L.addDays(ws,6)});})((()=>{const d=new Date();const g=(d.getDay()+6)%7;d.setDate(d.getDate()-g);return d.toISOString().slice(0,10);})());L.invalidate();L.saveNow();", OPEN({ kind: 'pickToday' }), /Pick for Me/],
  ['the picker, swap in a session, one muscle', DEMO + START, TAP('bMenuDo', { op: 'bSwap', b: '0' }) + "{const sel=document.querySelector('#modal select[data-mbind=\"m\"]');sel.value=L.EX(L.state.draft.ex[0].exId).primary;sel.dispatchEvent(new Event('input',{bubbles:true}));}", /^Swap Incline Barbell Bench Press\s/],
  ['the picker, a search typed', DEMO + START, OPEN({ kind: 'picker', mode: 'addBlock', title: 'Add Exercise to Session', q: '', m: '' }) + "{const q=document.querySelector('#pickQ');q.value='row';q.dispatchEvent(new Event('input',{bubbles:true}));}", /Row/],
  // The app's own sheets: install in each browser's steps, and a past workout on a day already logged.
  ['install, Safari 26', DEMO, OPEN({ kind: 'install', how: 'ios-safari26' }), /Add to Home Screen/],
  ['install, older Safari', DEMO, OPEN({ kind: 'install', how: 'ios-safari' }), /Add to Home Screen/],
  ['install, Chrome on an iPhone', DEMO, OPEN({ kind: 'install', how: 'ios-chrome' }), /Add to Home Screen/],
  ['install, another iPhone browser', DEMO, OPEN({ kind: 'install', how: 'ios-other' }), /in Safari/],
  ['a past workout on a day logged', DEMO + SAVED, SAVED + "L.ACT.pastOpen({dataset:{date:sv.date}});", /Already logged that day/],
  ['the exercise menu of the last lift', DEMO + START, "L.ACT.bMenu({dataset:{b:String(L.state.draft.ex.length-1)}});", /Remove from Today/]
];

/* ---------- the screens: [name, the log and tab, the taps, what it must show] ---------- */
const T = d => `L.addDays(L.today(),${d})`;
const OWN = DEMO + 'L.state.sessions.forEach(s=>{delete s.demo;});L.invalidate();L.saveNow();';
// A routine on fixed weekdays, Monday first, trained in full each of the last weeks; TODAY is a Saturday.
const WEEKDAYS = (days, skip = '') => DEMO + `{const names=${JSON.stringify(days)},ex=['incBench','backSquat','bbRow'];
  const R={id:'W',name:'Upper and Lower',schedule:'weekly',days:names.map((n,i)=>n?{id:'w'+i,name:n,items:ex.map((e,k)=>({uid:'w'+i+k,exId:e,sets:3,repMin:6,repMax:10,rir:2,rest:120,ss:null}))}:{id:'w'+i,name:'Rest',rest:true,items:[]})};
  const mon=L.weekStart(L.today()),done=[];for(let w=-7;w<=0;w++)names.forEach((n,i)=>{const on=L.addDays(mon,w*7+i);if(n&&on<L.today()&&!(${skip || 'false'}))done.push({id:'d'+w+i,date:on,t:Date.parse(on+'T18:00:00Z'),routineId:'W',dayId:'w'+i,dayName:n,ex:ex.map(e=>({exId:e,sets:[1,2,3].map(()=>({w:60,r:8,rir:null,done:true}))}))});});
  Object.assign(L.state,{routines:[R],activeRoutineId:'W',sessions:done,cardio:[],breaks:[]});L.state=L.normalize(L.state);L.invalidate();L.saveNow();}`;
const UL = ['Upper Body A', 'Lower Body A', null, 'Upper Body B', null, 'Lower Body B', null];
const BREAK = (k, from, to) => `L.state.breaks=[{id:'b',k:'${k}',from:${T(from)},to:${T(to)}}];L.saveNow();`;
const TAB = (tab, more = '') => `L.ui.tab='${tab}';L.render();` + more;
const TICK = (b, s) => `document.querySelector('[data-act="sDone"][data-b="${b}"][data-s="${s}"]').click();await wait(80);`;
const TABS = [
  ['Today, a workout ready', DEMO, '', /Start Workout/i],
  ['Today, every section shown', DEMO, "L.ACT.secEdit({dataset:{v:'today'}});document.querySelectorAll('#view [role=switch][aria-checked=false],#view input[type=checkbox]:not(:checked)').forEach(x=>x.click());await wait(60);L.ACT.pageUp();await wait(120);", /Coach/i],
  ['Today, the demo', 'L.makeDemo();L.saveNow();', '', /This is demo data/],
  ['Today, done', WEEKDAYS(UL) + "{const s=JSON.parse(JSON.stringify(L.state.sessions.find(x=>x.dayId==='w5')));s.id='now';s.date=L.today();s.t=Date.now()-36e5;s.durMin=62;s.ex[0].sets[0].w=80;L.state.sessions.push(s);L.state=L.normalize(L.state);L.invalidate();L.saveNow();}", '', /See Workout[\s\S]*Train Again/],
  ['Today, skipped', WEEKDAYS(UL) + `L.state.breaks=[{id:L.today()+':W:w5:1',k:'skip',on:L.today(),r:'W',day:'w5',t:1}];L.saveNow();`, '', /Skipped/i],
  ['Today, a rest day', WEEKDAYS(['Upper Body A', null, 'Lower Body A', null, 'Upper Body B', null, null]), '', /Rest Day/i],
  ['Today, resting', DEMO + BREAK('rest', -1, 5), '', /End It Early/],
  ['Today, a deload', DEMO + BREAK('deload', -1, 5), '', /Deload/i],
  ['Today, Freestyle', DEMO + "L.state.settings.todayStart='free';L.saveNow();", '', /Freestyle/i],
  ['Today, a day with nothing in it', DEMO + 'L.activeRoutine().days.forEach(d=>{if(!d.rest)d.items=[];});L.invalidate();L.saveNow();', '', /Take a Break/],
  ['Today, a workout in progress', DEMO + START, 'L.ACT.wkAway();', /Resume/],
  ['Today, a workout moved from an earlier day', WEEKDAYS(UL, 'w===0&&i===3'), '', /Left over from Thursday[\s\S]*Skip Upper Body B[\s\S]*Do Lower Body B/],
  ['Today, a workout left for weeks', WEEKDAYS(UL, 'w>-4&&i===3') + BREAK('rest', 9, 10) + "L.state.breaks.push({id:L.today()+':W:w3:1',k:'skip',on:L.addDays(L.today(),-1),r:'W',day:'w3',t:1});L.invalidate();L.saveNow();", '', /No full Upper Body B in 4 weeks[\s\S]*Do Upper Body B/],
  ['Today, back after weeks', WEEKDAYS(UL, 'w>-3'), '', /weeks since your last workout[\s\S]*I Rested/],
  ['Today, a deload asked', WEEKDAYS(UL), '', /Time for a deload\?/],
  ['Today, an account offered', OWN, '', /Only on this phone[\s\S]*Create Account/],
  ['Today, not saving to the account', OWN, "Object.assign(L.cloud,{on:true,status:'offline',err:'x'});L.render();", /Not saving to your account/],
  ['Today, an injury', DEMO + "L.state.injuries=[{id:'i1',m:'chest',note:'Sore since Monday',date:L.today(),ask:L.today()},{id:'i2',m:'j_knee',note:'',date:L.today()}];L.invalidate();L.saveNow();", '', /It.s Better/],
  ['the first page', 'L.saveNow();', '', /./],
  ['the first page, days a week', 'L.saveNow();', TAP('obDays', {}), /days/i],
  ['the first page, every routine', 'L.saveNow();', TAP('obAll', {}), /./],
  ['Plan', DEMO, TAB('program'), /Other Routines/i],
  ['Plan, a lift open', DEMO, TAB('program', "L.ACT.dFold({dataset:{id:L.activeRoutine().days[1].id,on:'1'}});L.ACT.toggleItem({dataset:{uid:L.activeRoutine().days[1].items[0].uid}});"), /Remove/],
  ['Plan, a superset', DEMO, TAB('program', "L.ACT.dFold({dataset:{id:L.activeRoutine().days[0].id,on:'1'}});L.ACT.ssToggle({dataset:{uid:L.activeRoutine().days[0].items[0].uid}});"), /Superset/i],
  ['Stats', DEMO, TAB('dash'), /Where to Focus/i],
  ['Stats, nothing logged', "L.state.settings.onboarded=true;L.saveNow();", TAB('dash'), /./],
  ["a lift's page", DEMO, TAB('dash', TAP('liftOpen', { ex: 'bench' })), /Records/i],
  ["a muscle's page", DEMO, TAB('dash', TAP('muscleOpen', { m: 'chest' })), /Chest/i],
  ['Rewards', DEMO, TAB('dash', TAP('rewardsOpen', {})), /streak/i],
  ['the sections of a tab', DEMO, TAB('dash', TAP('secEdit', { v: 'dash' })), /./],
  ['History', DEMO, TAB('history'), /./],
  ['History, a workout open', DEMO, TAB('history', "L.ACT.histToggle({dataset:{id:L.sortedSessions().slice(-1)[0].id}});"), /Edit/],
  ['Settings', DEMO, TAB('settings'), /Your Gym/],
  ['Settings, a search', DEMO, TAB('settings', "{const q=document.querySelector('[data-setq]');q.value='rest';q.dispatchEvent(new Event('input',{bubbles:true}));}"), /Rest Timer/],
  ...['you', 'gym', 'workout', 'look', 'data', 'help', 'more', 'targets'].map(g => [`Settings, ${g}`, DEMO, TAB('settings', TAP('setOpen', { g })), /./])
];
const WORKOUT = [
  ['the workout, its first lift open', DEMO + START, '', /Complete Workout/],
  ['the workout, a lift ahead open', DEMO + START, TAP('bOpen', { b: '1' }), /Complete Workout/],
  ['the workout, a superset', DEMO + START, TAP('bSs', { b: '0' }), /Superset/i],
  ['the workout, rest showing', DEMO + START, TICK(0, 0), /\+15[\s\S]*Skip/],
  ['the workout, a lift on a named machine', DEMO + "{const e=L.state.exercises.find(x=>x.id==='legPress');e.machines={0:'Hammer Strength',m2:'Cybex'};L.activeRoutine().days.forEach(d=>{if(!d.rest&&d.items[0])d.items.unshift({...d.items[0],uid:'m'+d.id,exId:e.id,ss:null});});L.state=L.normalize(L.state);L.invalidate();}" + START, '', /Machine: Hammer Strength/],
  ['the workout, every set of a lift done', DEMO + START, TAP('markAll', { b: '0' }) + 'await wait(100);L.toastHide();' + TAP('bOpen', { b: '0' }), /Complete Workout/],
  ['the workout, a set being typed', DEMO + START, "document.querySelector('.sg input').focus();", /Complete Workout/],
  ['a saved workout edited', DEMO, "L.ACT.histEdit({dataset:{id:L.sortedSessions().slice(-1)[0].id}});", /./],
  ['a message with Undo', DEMO, "L.ACT.histDel({dataset:{id:L.sortedSessions().slice(-1)[0].id}});await wait(60);{const b=document.querySelector('#modal:not([hidden]) [data-act=\"mOk\"]');if(b)b.click();}", /Undo/]
];
// The sheets tests/sheetstates.js doesn't open, by their kind.
const DAY0 = 'const R=L.activeRoutine(),D=R.days.find(d=>d.items.length),IT=D.items[0];';
const KIND = (name, kind, rest = '', seed = DEMO, want = /./) => [name, seed, `${DAY0}L.openModal({kind:'${kind}'${rest}});`, want];
const MORE = [
  KIND("a library lift's sheet", 'libOne', ",exId:'bench',from:null"),
  KIND("what a lift trains", 'liftWhat', ",exId:'bench'"),
  ["a lift's notes", DEMO, TAP('liftOpen', { ex: 'bench' }) + TAP('liftNotes', { ex: 'bench' }), /Note/],
  KIND('your bests', 'bests'),
  KIND("a week's sets", 'weekSets'),
  KIND('how long a block is', 'blockLen'),
  KIND('a routine', 'routine', ',id:R.id'),
  KIND('when a routine is trained', 'sched'),
  KIND("a day's options", 'dayOpts', ',id:D.id'),
  KIND("a day's order", 'dayOrder', ',id:D.id'),
  KIND('a rest day', 'restDay', ',id:R.days.find(d=>d.rest).id'),
  KIND('where a day goes', 'dayPlace', ',id:D.id'),
  KIND('a new name', 'rename', ",of:'day',id:D.id"),
  KIND('a day added', 'addDay'),
  KIND('a day from a routine', 'dayFrom', ",v:'ready',at:0,name:'Push'"),
  KIND('a day copied', 'dayFrom', ",v:'copy',at:0,name:'Push'"),
  KIND('what the plan asks of each muscle', 'planSets'),
  KIND("how a lift's sets go", 'setStyle', ',uid:IT.uid'),
  KIND("a lift's sets", 'sets', ',uid:IT.uid'),
  ["a lift's sets, a line and More open", DEMO, `${DAY0}${"L.ACT.setsOpen({dataset:{uid:IT.uid}});L.ACT.lnOpen({dataset:{uid:IT.uid,i:'0',l:'0',k:'0'}});L.ACT.moreOpen({dataset:{uid:IT.uid}});"}`, /./],
  KIND('a training max', 'planMax', ',exId:IT.exId,b:0', DEMO + START, /Training Max/),
  KIND('a picture on a lift', 'pic', ",id:'x',at:0", DEMO + START, /Remove Picture/),
  KIND('a profile photo', 'photo', '', DEMO, /Profile Photo/),
  KIND('the problem reports', 'fbInbox', ",items:[{id:'1',created_at:'2026-10-20T10:00:00Z',category:'bug',message:'The timer stops when the phone locks.',reply_to:'a@example.com',issue_url:null}]", DEMO, /Feedback Inbox/),
  ['what is left at Complete Workout', DEMO + START, TICK(0, 0) + "document.querySelector('[data-act=\"finish\"]').click();", /./],
  KIND('a weigh-in', 'bw'),
  ['a check-in', DEMO + START, TAP('chkOpen', {}), /./],
  ["the workout's menu", DEMO + START, TAP('wkMenu', {}), /Save for Later/],
  ['another workout for today', DEMO, DAY + "L.ACT.startAltOpen({dataset:{day:di}});", /./],
  ['Recently Deleted', DEMO, "L.ACT.histDel({dataset:{id:L.sortedSessions().slice(-1)[0].id}});await wait(60);{const b=document.querySelector('#modal:not([hidden]) [data-act=\"mOk\"]');if(b)b.click();}await wait(60);" + TAP('trashOpen', {}), /./]
];
/** Every screen: the tabs, the workout, every sheet and page, by the same four things. */
const SCREENS = [...TABS, ...WORKOUT, ...SHEETS.filter(([n]) => !/3D/.test(n)), ...MORE];

module.exports = { SCREENS, SHEETS, FIX, DEMO, KG, DARK, ACTIVE, DAY, START, TAP, OPEN, SAVED };
