// Charts, migration, week bar, height, layout overflow.
const {open}=require('./h');const fs=require('fs');
const fails=[];const ok=(c,m)=>{if(!c){fails.push(m);console.log('FAIL',m);}else console.log('ok  ',m);};
(async()=>{
const { engine } = require('./h');const browser=await engine.launch();
// ---- A: young log (sessions only last week and this week), weekly routine
{
const {page,errors,ctx}=await open('index.html',{browser,clock:'2026-09-26T10:00:00'});
const ev=(f,a)=>page.evaluate(f,a);
await ev(()=>{const L=window.__ironlog;const s=L.state;s.settings.onboarded=true;
  const R=s.routines[0];R.schedule='weekly';
  // Weekly: Mon..Sun = the 7 days (Rest on Sun)
  const mk=(date,di,exId,w,r)=>({id:'s'+date+di,date,dayIdx:di,dayId:R.days[di].id,dayName:R.days[di].name,routineId:R.id,notes:'',ex:[{exId,sets:[{w,r,rir:1},{w,r,rir:1},{w,r:r-1,rir:1}]}]});
  s.sessions.push(mk('2026-09-15',1,'pullup',20,8),mk('2026-09-21',0,'bench',100,8),mk('2026-09-22',1,'pullup',22,8),mk('2026-09-24',3,'seatedDbPress',40,8));
  s.bodyweights.push({id:'b1',date:'2026-09-20',kg:84},{id:'b2',date:'2026-09-25',kg:84.4});
  L.normalize.dropped=0;window.__ironlog.invalidate();L.ui.tab='today';L.render();});
await page.waitForTimeout(100);
const wk=await ev(()=>[...document.querySelectorAll('#wkbar .w')].map(c=>c.className.replace('w ','')+'|'+c.getAttribute('aria-label')));
wk.forEach(x=>console.log('   ',x));
// A workout missed on its weekday moves on and says where (3.0, tests/days.js): Wednesday's to today, Friday's to Sunday.
ok(/on/.test(wk[0])&&/on/.test(wk[1])&&/^mv .*Moved to Saturday/.test(wk[2])&&/on/.test(wk[3])&&/^mv .*still to do/.test(wk[4])&&/today/.test(wk[5])&&/plan/.test(wk[5])&&/^plan\|.*from Friday/.test(wk[6]),'weekly bar states: trained, moved on, today planned, Friday\'s on Sunday');
// A tap on a day opens that day's sheet (3.0): Sunday, ahead, shows the workout due on it and the way to do it today.
await page.click('#wkbar .w:nth-child(7)');await page.waitForTimeout(100);
ok(await ev(()=>{const m=window.__ironlog.ui.modal;return !!m&&m.kind==='day'&&m.date==='2026-09-27'&&/^Legs B: posterior · 7 exercises/.test(document.querySelector('#modal .dayh').innerText)&&/^Do It Today$/.test(document.querySelector('#modal [data-go="startSession"]').innerText.trim());}),'tap future day shows the workout due on it');
await page.click('#modal [data-act="mClose"]');await page.waitForTimeout(80);
// tap trained Tue -> its sheet, with what was done, and from there History open
await page.click('#wkbar .w:nth-child(2)');await page.waitForTimeout(100);
await page.click('#modal [data-act="wkOpen"]');await page.waitForTimeout(100);
ok(await ev(()=>window.__ironlog.ui.tab==='history'&&!!window.__ironlog.ui.histOpen),'tap trained day opens History');
// The charts: bodyweight on Stats, a muscle's weeks on the muscle's page, a lift's on the lift's page (3.0).
const chartOf=id=>ev(id=>{const c=document.getElementById(id);const ch=c&&Chart.getChart(c);return ch?{labels:ch.data.labels,data:ch.data.datasets[0].data,min:ch.scales.x.min,max:ch.scales.x.max,ticks:ch.scales.x.ticks.map(t=>t.label)}:null;},id);
await ev(()=>{const L=window.__ironlog;L.ui.tab='dash';L.ui.folds['dash:volume']=true;L.ui.folds['dash:exercise']=true;L.ui.folds['dash:body']=true;L.render();});
await page.waitForTimeout(200);
const cb=await chartOf('chBW');
await ev(()=>window.__ironlog.ACT.muscleOpen({dataset:{m:'lats'}}));await page.waitForTimeout(200);
const cm=await chartOf('chMuscle');
await ev(()=>{const L=window.__ironlog;L.ACT.pageUp();L.ACT.liftOpen({dataset:{ex:'pullup'}});});await page.waitForTimeout(200);
const ce=await chartOf('chEx');
await ev(()=>window.__ironlog.ACT.pageUp());await page.waitForTimeout(100);
const ch={m:cm&&cm.labels,mData:cm&&cm.data,e:ce&&{min:ce.min,max:ce.max,ticks:ce.ticks},b:cb&&{min:cb.min,max:cb.max,ticks:cb.ticks}};
console.log(JSON.stringify(ch));
ok(ch.m&&ch.m.length===8&&ch.m[0]==='Sep 14','muscle trend starts at first logged week (Sep 14)');
ok(ch.mData[2]===null&&ch.mData.slice(2).every(v=>v===null),'weeks ahead are empty, not zero');
ok(ch.e&&ch.e.min===0&&ch.e.max<=14,'a lift\'s chart starts at its first workout and ends this week');
ok(ch.b&&ch.b.min===0&&ch.b.max>=28,'bodyweight chart starts at first weigh-in');
// weight lifted, week by week
await ev(()=>{const L=window.__ironlog;L.ui.folds['dash:consistency']=true;L.ui.folds['dash:sub:load']=true;L.render();});await page.waitForTimeout(150);
const vl=await ev(()=>{const c=Chart.getChart(document.getElementById('chVol'));return c&&c.data.labels;});
ok(vl&&vl[0]==='Sep 14'&&vl[1]==='This wk','load chart starts at first week: '+JSON.stringify(vl));
// heat
// Past days are buttons since r25 (a tap opens the date); days ahead stay plain squares.
// The grid is 3.0's (.cwk): a day gone by is a button, a day ahead a plain square, each named by its date.
const grid=()=>ev(()=>{const c=[...document.querySelectorAll('.cwk button, .cwk span[role="img"]')];return {n:c.length,fut:c.filter(x=>x.tagName==='SPAN').length,first:c[0].getAttribute('aria-label')};});
const heat=await grid();
// Since 2.90 the last 8 weeks, from the log's first week where it is younger: its 2 weeks here, the days ahead only this week's.
ok(heat.n===14&&heat.fut===1&&heat.first.startsWith('Mon, Sep 14'),'consistency grid starts at first week, with no weeks ahead: '+JSON.stringify(heat));
ok(!(await ev(()=>!!document.querySelector('.chips.rng'))),'no range chips with young data');
await page.screenshot({path:'screenshots/n_stats_young.png',fullPage:true});
ok(!errors.length,'A: no console errors '+errors.join('|'));
await ctx.close();
}
// ---- B: long log (demo + older sessions) -> range chips
{
const {page,errors,ctx}=await open('index.html',{browser,clock:'2026-09-26T10:00:00'});
const ev=(f,a)=>page.evaluate(f,a);
await ev(()=>{const L=window.__ironlog;L.state.settings.onboarded=true;L.makeDemo();const R=L.state.routines[0];
  for(let k=0;k<30;k++){const d=new Date(2026,0,5+k*5);const iso=d.toISOString().slice(0,10);L.state.sessions.push({id:'old'+k,date:iso,dayIdx:0,dayId:R.days[0].id,dayName:'Chest',routineId:R.id,notes:'',ex:[{exId:'bench',sets:[{w:90+k*0.3,r:8,rir:1}]}]});}
  L.invalidate();L.ui.tab='dash';['volume','exercise','consistency'].forEach(k=>L.ui.folds['dash:'+k]=true);L.render();});
await page.waitForTimeout(200);
const grid=()=>ev(()=>{const c=[...document.querySelectorAll('.cwk button, .cwk span[role="img"]')];return {n:c.length,fut:c.filter(x=>x.tagName==='SPAN').length,first:c[0].getAttribute('aria-label')};});
// The range chips of Stats and of the chest's own page, where its weeks are charted (3.0).
const chips=()=>ev(()=>[...document.querySelectorAll('.chips.rng')].map(c=>c.innerText.replace(/\n/g,' ')));
const onStats=await chips();
await ev(()=>window.__ironlog.ACT.muscleOpen({dataset:{m:'chest'}}));await page.waitForTimeout(200);
const r={chips:[...onStats,...await chips()],m:await ev(()=>Chart.getChart(document.getElementById('chMuscle')).data.labels.length)};
console.log(JSON.stringify(r));
ok(r.chips.length>=3&&r.m===8,'range chips on long history, default 8 weeks');
await page.click('[data-act="chartRange"][data-id="muscle"][data-v="all"]');await page.waitForTimeout(100);
const all=await ev(()=>Chart.getChart(document.getElementById('chMuscle')).data.labels);
ok(all.length>30&&all[0]==='Jan 5','All shows from first week: '+all[0]+' ('+all.length+')');
// A lift's chart is on its page, its ranges 6 weeks, 3 months, a year and All, each offered once the log is longer
// than the one before: the longest offered first (the whole log), then the shortest.
await ev(()=>{const L=window.__ironlog;L.ACT.pageUp();L.ACT.liftOpen({dataset:{ex:'bench'}});});await page.waitForTimeout(200);
await page.locator('#view [data-act="chartRange"][data-id="ex"]').last().click();await page.waitForTimeout(100);
const ex=await ev(()=>{const c=Chart.getChart(document.getElementById('chEx'));return {min:c.scales.x.min,max:c.scales.x.max,n:c.data.datasets[0].data.length,ticks:c.scales.x.ticks.length};});
ok(ex.min===0&&ex.ticks<=8,'e1RM All from first session, readable ticks '+JSON.stringify(ex));
await page.click('[data-act="chartRange"][data-id="ex"][data-v="6w"]');await page.waitForTimeout(100);
const ex2=await ev(()=>{const c=Chart.getChart(document.getElementById('chEx'));return {min:c.scales.x.min,max:c.scales.x.max};});
ok(ex2.max-ex2.min<=8*7+28,'6 wk window on e1RM '+JSON.stringify(ex2));
await ev(()=>window.__ironlog.ACT.pageUp());await page.waitForTimeout(100);
// The day grid: the last 4 weeks, and the whole log by its All chip.
const g8={...await grid(),chips:await ev(()=>[...document.querySelectorAll('[data-act="chartRange"][data-id="heat"]')].map(b=>b.textContent))};
await page.click('[data-act="chartRange"][data-id="heat"][data-v="all"]');await page.waitForTimeout(150);
const gAll=await grid();
ok(g8.n===28&&g8.chips.join()==='4 Weeks,6 Months,All'&&gAll.n>56&&/^Mon, Jan 5/.test(gAll.first),'the day grid shows 4 weeks, and All reaches back to the first workout '+JSON.stringify({g8,gAll}));
// Every chart with ranges, by every range it offers (item 88): each shows the weeks its name says, or the whole log
// from its first entry.
await ev(()=>{const L=window.__ironlog;L.state.bodyweights=Array.from({length:38},(_,k)=>({id:'w'+k,date:L.addDays('2026-01-05',k*7),kg:80+k*.1}));L.ui.rng={};L.ui.folds['dash:body']=true;L.ui.folds['dash:sub:load']=true;L.invalidate();L.render();});await page.waitForTimeout(200);
const ranged=async(id,canvas)=>{const out=[];for(const v of await ev(id=>[...document.querySelectorAll(`[data-act="chartRange"][data-id="${id}"]`)].map(b=>b.dataset.v),id)){
  await page.click(`[data-act="chartRange"][data-id="${id}"][data-v="${v}"]`);await page.waitForTimeout(100);
  out.push(await ev(([id,canvas])=>{const c=Chart.getChart(document.getElementById(canvas)),x=c.scales.x,on=document.querySelector(`[data-act="chartRange"][data-id="${id}"].on`);
    return {name:on.textContent,weeks:c.data.labels.length||Math.round((x.max-x.min+1)/7),first:c.data.labels[0]||x.min,last:c.data.labels.at(-1)};},[id,canvas]));}
  return out;};
const bw=await ranged('bw','chBW'),vol=await ranged('vol','chVol');
// Their numbers, worked out from the log on its own: each week's sets times reps, by a log with an empty week in it.
await ev(()=>{const L=window.__ironlog;L.ui.rng.vol='all';L.ui.rng.muscle='all';L.state.sessions=L.state.sessions.filter(s=>L.weekStart(s.date)!=='2026-03-02');L.invalidate();L.render();});await page.waitForTimeout(150);
const own=await ev(()=>{const L=window.__ironlog,c=Chart.getChart(document.getElementById('chVol')),k=c.data.datasets[0].data,lb=L.state.settings.unit==='lb';
  const wk=c.data.labels.map((_,i)=>L.addDays('2026-01-05',i*7)),want=wk.map(w=>L.state.sessions.filter(s=>L.weekStart(s.date)===w).flatMap(s=>s.ex).filter(x=>x.exId==='bench').flatMap(x=>x.sets).filter(t=>t.done!==false).reduce((a,t)=>a+t.w*t.r,0)*(lb?2.20462:1));
  const only=wk.map(w=>L.state.sessions.filter(s=>L.weekStart(s.date)===w).every(s=>s.ex.every(x=>x.exId==='bench')));
  return wk.map((w,i)=>[w,k[i],want[i],only[i]]).filter(x=>x[3]);});
ok(own.length>15&&own.some(x=>x[0]==='2026-03-02'&&!x[1])&&own.every(x=>Math.abs((x[1]||0)-x[2])<=Math.max(1,x[2]*.005)),'and each week\'s weight lifted is its own sets times reps, an empty week nothing: '+JSON.stringify(own.slice(0,12)));
ok(bw.map(r=>r.name).join()==='8 Weeks,6 Months,All'&&bw.map(r=>r.weeks).join()==='8,26,38'&&bw[2].first===0,'the bodyweight chart shows the weeks each range says: '+JSON.stringify(bw));
ok(vol.map(r=>r.name).join()==='8 Weeks,6 Months,All'&&vol.map(r=>r.weeks).join()==='8,26,38'&&vol.every(r=>r.last==='This wk')&&vol[2].first==='Jan 5','weight lifted, week by week, too: '+JSON.stringify(vol));
await page.screenshot({path:'screenshots/n_stats_long.png',fullPage:true});
ok(!errors.length,'B: no console errors '+errors.join('|'));
await ctx.close();
}
// ---- C: migration from the previous build's saved state
{
const prev=await open('baselines/r11.html',{browser,clock:'2026-09-26T10:00:00'});
await prev.page.evaluate(()=>{const L=window.__ironlog;L.state.settings.onboarded=true;L.state.settings.priorities=['chest'];L.state.settings.heightCm=178;L.makeDemo();L.render();});
const saved=await prev.page.evaluate(()=>__stored());
await prev.ctx.close();
const v4=JSON.parse(saved);
ok(v4.version===4,'previous build saves v4');
const {page,errors,ctx}=await open('index.html',{browser,state:v4,clock:'2026-09-26T10:00:00'});
const ev=(f,a)=>page.evaluate(f,a);
const mg=await ev(()=>{const s=window.__ironlog.state;const e=id=>s.exercises.find(x=>x.id===id);return {v:s.version,n:s.sessions.length,push:e('deficitPushup').secondary,face:e('facePull').secondary,band:s.settings.bands.serratus,dbc:!!e('dbCurl'),pp:e('pushupPlus').primary,pri:s.settings.priorities,h:s.settings.heightCm};});
console.log(JSON.stringify(mg));
ok(mg.v===5&&mg.n===v4.sessions.length,'migrated to v5, sessions kept');
ok(mg.push.includes('serratus')&&mg.face.includes('rotatorCuff'),'secondaries gained new muscles');
ok(mg.band&&mg.band[0]===2,'new band defaults');ok(mg.dbc&&mg.pp==='serratus','new library entries present');ok(mg.pri[0]==='chest'&&mg.h===178,'settings kept');
// old-client corruption repair: pushupPlus reset to chest in a v4 doc
const bad=JSON.parse(JSON.stringify(v4));bad.exercises.push({id:'pushupPlus',name:'Push-up Plus',primary:'chest',secondary:['triceps'],equip:'bodyweight',bw:true,custom:false});
await ev(b=>{const s=window.__ironlog.normalize(b);window.__r=s.exercises.find(x=>x.id==='pushupPlus');},bad);
const rp=await ev(()=>window.__r);ok(rp.primary==='serratus'&&rp.secondary.includes('chest'),'repairs a built-in reset by an older build '+JSON.stringify(rp));
// idempotent: normalizing v5 again changes nothing
const same=await ev(()=>{const L=window.__ironlog;const a=JSON.stringify(L.normalize(JSON.parse(JSON.stringify(L.state))));const b=JSON.stringify(L.normalize(JSON.parse(a)));return a===b;});
ok(same,'normalize is idempotent on v5');
// height appears once
const hc=[];for(const t of ['today','program','dash','history','settings']){await ev(t=>{const L=window.__ironlog;L.ui.tab=t;Object.keys(L.ui.folds).forEach(k=>delete L.ui.folds[k]);L.ui.folds['today:body']=true;L.ui.folds['today:tape']=true;L.ui.folds['settings:general']=true;L.render();document.querySelectorAll('details').forEach(d=>d.open=true);},t);hc.push(await ev(()=>document.querySelectorAll('[data-bind="height"]').length));}
ok(hc.join(',')==='1,0,0,0,0','height field appears once (Today > Body > Tape): '+hc.join(','));
ok(!errors.length,'C: no console errors '+errors.join('|'));
await ctx.close();
}
// ---- D: layout at phone widths, every tab, light and dark
for(const w of [320,375,390,430,768]){
  const {page,errors,ctx}=await open('index.html',{browser,w,h:800,dark:w===375,clock:'2026-09-26T10:00:00'});
  const ev=(f,a)=>page.evaluate(f,a);
  // Every section shown (a new install hides a few since r28), so each is checked for overflow.
  await ev(()=>{const L=window.__ironlog;L.state.settings.onboarded=true;L.state.settings.hidden=[];L.makeDemo();L.render();});
  for(const t of ['today','program','dash','history','settings']){
    await ev(t=>{const L=window.__ironlog;L.ui.tab=t;L.render();document.querySelectorAll('details').forEach(d=>d.open=true);},t);await page.waitForTimeout(60);
    const o=await ev(()=>({sw:(document.getElementById('page')||document.documentElement).scrollWidth,iw:window.innerWidth,hb:document.querySelector('.top').getBoundingClientRect().height,cells:[...document.querySelectorAll('#wkbar .w')].map(c=>c.getBoundingClientRect()).every(r=>r.width>=18),ss:document.querySelector('#saveState').getBoundingClientRect().right<=window.innerWidth}));
    const crash=await ev(()=>document.body.innerText.includes('Something broke'));ok(!crash,`${w}px ${t}: renders`);
    ok(o.sw<=o.iw&&o.cells&&o.ss,`${w}px ${t}: no overflow (${o.sw}/${o.iw}), header ${o.hb}px`);
  }
  // logger
  await ev(()=>{const L=window.__ironlog;L.ui.tab='today';L.render();document.querySelector('.hero [data-act="startSession"]').click();});
  await page.waitForTimeout(80);
  const o=await ev(()=>({sw:(document.getElementById('page')||document.documentElement).scrollWidth,iw:window.innerWidth}));ok(o.sw<=o.iw,`${w}px logger no overflow`);
  if(w===320||w===375||w===768){await ev(()=>(document.getElementById('page')||document.documentElement).scrollTo(0, 0));await page.screenshot({path:`screenshots/n_log_${w}.png`});}
  ok(!errors.length,`${w}: no console errors `+errors.join('|'));
  await ctx.close();
}
console.log(fails.length?'FAILURES '+fails.length:'ALL PASS');await browser.close();})();
