// User acceptance: load labels, mix-up warning, tips on hover and hold, less
// text on screen, a full logged session, unit and RIR switches.
const {open}=require('./h');const { engine } = require('./h');
const fails=[];const ok=(c,m,x)=>{if(!c){fails.push(m);console.log('FAIL',m,JSON.stringify(x));}else console.log('ok  ',m,x!==undefined?JSON.stringify(x).slice(0,220):'');};
const visText=async(page)=>page.evaluate(()=>{let n=0;const w=document.createTreeWalker(document.getElementById('view'),NodeFilter.SHOW_TEXT);while(w.nextNode()){const t=w.currentNode;const el=t.parentElement;if(!el||el.closest('[hidden]')||el.closest('select')||el.closest('details:not([open]) > :not(summary)'))continue;const r=el.getBoundingClientRect();if(!r.width||!r.height)continue;n+=t.textContent.trim().length;}return n;});
(async()=>{const browser=await engine.launch();
// ---- text volume: old build vs new, same data, same open sections
const sizes={};
// The same log in both: r12's demo, carried into the current build (since
// r29 the two builds' demos differ, so each making its own compared two logs).
let demoState=null;
for(const [file,tag] of [['baselines/r12.html','old'],['index.html','new']]){
  const P=await open(file,{browser,clock:'2026-09-26T10:00:00',state:tag==='new'?demoState:undefined});
  if(tag==='old')demoState=await P.page.evaluate(()=>{const L=window.__ironlog;L.state.settings.onboarded=true;L.makeDemo();L.render();return JSON.parse(JSON.stringify(L.state));});
  else await P.page.evaluate(()=>{const L=window.__ironlog;L.state.settings.onboarded=true;L.render();});
  for(const t of ['today','program','dash','history','settings','logger']){
    await P.page.evaluate(t=>{const L=window.__ironlog;if(t==='logger'){L.ui.tab='today';L.render();document.querySelector('.hero [data-act="startSession"]').click();}else{L.state.draft=null;L.ui.tab=t;L.render();}document.querySelectorAll('details').forEach(d=>d.open=true);},t);
    (sizes[t]=sizes[t]||{})[tag]=await visText(P.page);
  }
  await P.ctx.close();
}
for(const [t,v] of Object.entries(sizes)){const d=Math.round((1-v.new/v.old)*100);ok(v.new<=v.old,`${t}: visible text ${v.old} → ${v.new} characters (${d}% less)`);}
// ---- logger labels
{
const {page,errors,ctx}=await open('index.html',{browser,touch:true,clock:'2026-09-26T10:00:00'});
const ev=(f,a)=>page.evaluate(f,a);
// Auto-mark off: this suite ticks every set by hand (auto-mark is on for new installs since r28; essentials and journey cover it).
await ev(()=>{const L=window.__ironlog;L.state.settings.onboarded=true;L.state.settings.autoDone=false;L.makeDemo();/* r30: used here as history, so marked as the lifter's own (a real session would otherwise clear demo data) */for(const k of ['sessions','bodyweights','measurements'])for(const x of L.state[k])delete x.demo;L.render();});
const startDay=async name=>{await ev(n=>{const L=window.__ironlog;L.state.draft=null;const R=L.state.routines[0];L.ui.todayDay=R.days.findIndex(d=>d.name===n);L.ui.tab='today';L.render();},name);await page.click('.hero [data-act="startSession"]:not([data-light])');};
// The load words were a line of chips under each exercise until r69, then the column headings' tips (V, 2026-11-03); since
// 2.66 (V, 2026-11-14) the load column's heading says what the number is in one word, the exercise's badge is its unit, and
// the badge's sheet says what to enter in a few words (V, 2026-11-14).
// Since 3.0 the lift open is drawn in full and those ahead are a line each: each is opened to be read.
const labels=async()=>{const n=await ev(()=>document.querySelectorAll('section.block').length);const out=[];for(let i=0;i<n;i++)out.push(await ev(i=>{if(!document.querySelector(`#blk-${i} .sg.head`))window.__ironlog.ACT.bOpen({dataset:{b:String(i)}});const b=document.getElementById(`blk-${i}`);const hs=b.querySelectorAll('.sg.head > span');return {i,n:b.querySelector('h3 .nm').textContent.trim(),head:b.querySelector('.sg.head .lh').innerText,badge:(b.querySelector('button.ubadge[data-act="equipOpen"]')||{}).textContent||'',chips:[...b.querySelectorAll('.lm')].map(x=>x.innerText),side:(hs[3]&&hs[3].getAttribute('data-tip'))||''};},i));return out;};
// The lift's words are under its machine or equipment on "Weight and Equipment", which the unit beside its name opens.
const sheetWords=async n=>{const bi=lb.find(x=>x.n.toUpperCase()===n.toUpperCase()).i;await ev(bi=>{if(!document.querySelector(`#blk-${bi} .sg.head`))window.__ironlog.ACT.bOpen({dataset:{b:String(bi)}});},bi);await page.click(`#view button.ubadge[data-act="equipOpen"][data-b="${bi}"]`);await page.waitForTimeout(150);const t=await ev(()=>{const p=document.querySelector('#modal [data-act="machineOpen"] .a > span');return p?p.textContent.trim():'';});await ev(()=>window.__ironlog.ACT.mClose());await page.waitForTimeout(100);return t;};
await startDay('Arms');let lb=await labels();console.log(lb.map(x=>`${x.n}: [${x.badge} ${x.head}] | ${x.side}`).join('\n'));
const f=n=>lb.find(x=>x.n.toUpperCase()===n.toUpperCase());
ok(lb.every(x=>!x.chips.length),'no exercise has a line of load chips under it');
ok(/^each$/i.test(f('Incline DB Curl').head.trim())&&f('Incline DB Curl').badge==='lb'&&/^Weight of one dumbbell\.$/.test(await sheetWords('Incline DB Curl')),'DB curl: an "Each" column, its badge lb, one dumbbell in its sheet');
ok(/stack/i.test(f('Overhead Cable Triceps Extension').head),'cable: stack column');
ok(/^total$/i.test(f('JM Press').head.trim())&&/^Total weight, bar included\.$/.test(await sheetWords('JM Press')),'barbell: a "Total" column, the bar included in its sheet');
ok(/^Count the reps on one side, then do the same on the other\./.test(f('Cable Woodchop').side),'woodchop: reps per side');
await startDay('Back');lb=await labels();
ok(/^added$/i.test(f('Pull-up').head.trim())&&/^Weight you add\. 0 for bodyweight\.$/.test(await sheetWords('Pull-up')),'pull-up: an "Added" column, only what you add in its sheet');
// mix-up warning: a load 1.8 times last time's, in the lift's own unit, is a per-dumbbell or per-side mix-up the tick takes
// with no question, so the note says it; one past twice the heaviest is asked about at the tick, so no note says it first.
const mix=await ev(()=>{const L=window.__ironlog;L.ACT.bOpen({dataset:{b:'1'}});const b=L.state.draft.ex[1];const e=L.EX(b.exId);const top=L.IDX().exStats[b.exId].last.topW;const k=L.liftU(e)==='lb'?1/0.45359237:1;return {near:String(Math.round(top*k*1.8)),far:String(Math.round(top*k*2.6))};});
await page.fill('[data-f="w"][data-b="1"][data-s="0"]',mix.near);await page.locator('[data-f="w"][data-b="1"][data-s="0"]').blur();await page.waitForTimeout(150);
const toast=await ev(()=>document.getElementById('toast').hidden?'':document.getElementById('toast').innerText);
ok(/well above last time/.test(toast)&&/This one is in/.test(toast),'a load 1.8 times last time\'s prompts a units check',{toast,mix});
// The note is said once per exercise per workout (keyed by the workout's id): a new id, so the next load is judged afresh.
await ev(()=>{const L=window.__ironlog;L.state.draft.id+='x';document.getElementById('toast').hidden=true;});
await page.fill('[data-f="w"][data-b="1"][data-s="1"]',mix.far);await page.locator('[data-f="w"][data-b="1"][data-s="1"]').blur();await page.waitForTimeout(150);
const toast2=await ev(()=>document.getElementById('toast').hidden?'':document.getElementById('toast').innerText);
ok(!/well above last time/.test(toast2),'a load its tick will ask about is not told in a note first',{toast2,mix});
// long press on a tip button: tip shows, action does not fire
await ev(()=>{window.__ironlog.ACT.bOpen({dataset:{b:'0'}});(document.getElementById('page')||document.documentElement).scrollTo(0, 0);});
// Held: "+ Drop", the foot button with a tip that adds a set, offered once a working set is done.
await page.click('[data-act="sDone"][data-b="0"][data-s="0"]');await page.waitForTimeout(150);
const lp=await ev(async()=>{const btn=document.querySelector('[data-act="dropAdd"][data-b="0"]');const n0=window.__ironlog.state.draft.ex[0].sets.length;const r=btn.getBoundingClientRect();const o={bubbles:true,cancelable:true,pointerType:'touch',clientX:r.x+5,clientY:r.y+5,pointerId:7,isPrimary:true};
  btn.dispatchEvent(new PointerEvent('pointerdown',o));await new Promise(r=>setTimeout(r,650));const shown=!document.getElementById('tip').hidden&&document.getElementById('tip').innerText;
  btn.dispatchEvent(new PointerEvent('pointerup',o));btn.click();await new Promise(r=>setTimeout(r,50));
  const n1=window.__ironlog.state.draft.ex[0].sets.length;
  // a normal tap still works
  document.dispatchEvent(new PointerEvent('pointerdown',{...o,clientX:1,clientY:1}));document.querySelector('[data-act="dropAdd"][data-b="0"]').click();await new Promise(r=>setTimeout(r,50));
  return {shown,n0,n1,n2:window.__ironlog.state.draft.ex[0].sets.length};});
ok(lp.shown&&lp.n1===lp.n0&&lp.n2===lp.n0+1,'hold shows the tip without firing; a tap still acts',lp);
// i button tap
const hasI=await ev(()=>!!document.querySelector('.tipi'));
if(hasI){await page.tap('.tipi');await page.waitForTimeout(50);ok(await ev(()=>!document.getElementById('tip').hidden),'tapping i shows the exercise note');}
// full set entry and finish
await ev(()=>{window.__ironlog.state.draft=null;window.__ironlog.render();});
await startDay('Chest');
for(let si=0;si<2;si++){await page.fill(`[data-f="w"][data-b="0"][data-s="${si}"]`,'265');await page.fill(`[data-f="r"][data-b="0"][data-s="${si}"]`,'9');await page.tap(`.rirb[data-b="0"][data-s="${si}"]`);await page.tap(`.rirstrip [data-v="1"]`);await page.tap(`[data-act="sDone"][data-b="0"][data-s="${si}"]`);}
await page.waitForTimeout(200);
const pr=await ev(()=>!!document.querySelector('.sg.pr'));ok(pr,'a heavier set shows a live PR badge');
ok(await ev(()=>!document.getElementById('timer').hidden),'rest timer started on done');
await ev(()=>window.__ironlog.ACT.finish());await page.waitForTimeout(200);
// r30: finishing with sets left asks first; since 3.0 it opens what is done and what is left, and saves from there.
const left=await ev(()=>{const m=window.__ironlog.ui.modal;return m&&m.kind==='finish'?document.getElementById('finN').textContent:null;});
ok(/^2 of 20 sets done$/.test(left||''),'finishing with sets left asks first',left);
await page.click('#modal [data-act="finSave"]');await page.waitForTimeout(250);
const rc=await ev(()=>{const m=window.__ironlog.ui.modal;const l=document.getElementById('rcMeta');return m&&m.kind==='recap'&&l?[l.textContent.trim()]:m&&m.title;});
ok(Array.isArray(rc)&&rc.some(l=>/^2 sets, all hard$/.test(l)),'recap counts the sets',rc);
await ev(()=>window.__ironlog.ACT.mClose&&window.__ironlog.ACT.mClose());
// history shows units words for a DB lift
const hid=await ev(()=>{const L=window.__ironlog;const s=[...L.state.sessions].reverse().find(x=>x.ex.some(b=>b.exId==='inclineCurl'));L.ui.pages=[];L.ui.tab='history';L.ui.histOpen=null;L.render();return s.id;});
await page.click(`[data-act="histToggle"][data-id="${hid}"]`);await page.waitForTimeout(100);
const hs=await ev(id=>document.querySelector(`#h-${id}`).innerText,hid);ok(/per dumbbell/.test(hs),'History marks per-dumbbell loads');
// kg switch: loads display converted
await ev(()=>{const L=window.__ironlog;L.state.settings.unit='kg';L.ui.tab='today';L.render();});
await page.click('.hero [data-act="startSession"]:not([data-light])');
const kg=await ev(()=>({v:document.querySelector('[data-f="w"][data-b="0"][data-s="0"]').value,head:document.querySelector('#view button.ubadge[data-act="equipOpen"]').textContent}));
ok(kg.head.trim()==='kg','kg mode: each exercise\'s badge says kg',kg);
// RIR off hides the picker
await ev(()=>{const L=window.__ironlog;L.state.settings.rirMode='off';L.render();});
ok(await ev(()=>!document.querySelector('[data-f="rir"]')),'RIR off hides the picker');
ok(!errors.length,'no console errors',errors);
await ctx.close();
}
// ---- desktop hover tip and per-side plate entry
{
const {page,errors,ctx}=await open('index.html',{browser,w:1100,h:900,clock:'2026-09-26T10:00:00'});
const ev=(f,a)=>page.evaluate(f,a);
await ev(()=>{const L=window.__ironlog;L.state.settings.onboarded=true;L.state.exercises.find(e=>e.id==='hackSquat').load='side';L.invalidate();const R=L.state.routines[0];L.ui.todayDay=2;L.render();});
// r35: the card's start choices moved into Change; the routine line on the card keeps its tip.
// Today's card carries no tip since 3.0: the hover is on the set table's heading in the workout.
await page.click('.hero [data-act="startSession"]:not([data-light])');
await page.hover('.sg.head > span[data-tip]');await page.waitForTimeout(500);
ok(await ev(()=>!document.getElementById('tip').hidden&&/mark it a warm-up or a drop set/.test(document.getElementById('tip').innerText)),'hover shows the tip on desktop');
await page.mouse.move(1,1);await page.waitForTimeout(100);ok(await ev(()=>document.getElementById('tip').hidden),'tip hides when the pointer leaves');
const hs=await ev(()=>{const L=window.__ironlog;const i=L.state.draft.ex.findIndex(b=>b.exId==='hackSquat');if(!document.querySelector(`#blk-${i} .sg.head`))L.ACT.bOpen({dataset:{b:String(i)}});return {i,head:document.querySelector(`#blk-${i} .sg.head .lh`).innerText};});
await page.fill(`[data-f="w"][data-b="${hs.i}"][data-s="0"]`,'90');await page.waitForTimeout(100);
// The plate line it also checked is gone (2.42, NEW-103: V removed the plates line and its Small plates toggle; tests/r88.js holds that neither is drawn).
ok(/side/i.test(hs.head),'hack squat logged per side: its load heading says per side',{head:hs.head});
ok(!errors.length,'no console errors',errors);
await ctx.close();
}
console.log(fails.length?'FAILURES '+fails.length:'ALL PASS');await browser.close();})();
