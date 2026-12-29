// Session flows: picker, create-from-picker, pick for me, discard from the Workout sheet at the top, limited equipment.
const {open}=require('./h');
const fails=[];const ok=(c,m)=>{if(!c){fails.push(m);console.log('FAIL',m);}else console.log('ok  ',m);};
(async()=>{
// A fixed day, so the demo starts the same day of its plan (Arms) on every run: on its Chest day Pec Deck Fly is in the
// workout already, so Swap rightly leaves it out of Cable Fly's matches.
const DAY='2026-11-14T10:00:00';
const {browser,page,errors}=await open('index.html',{touch:true,w:390,h:844,clock:DAY});
const ev=(f,a)=>page.evaluate(f,a);
await ev(()=>{const L=window.__ironlog;L.state.settings.onboarded=true;L.makeDemo();L.ui.tab='today';L.render();});
await page.waitForTimeout(100);
// hero
// r35: one Start on the card; the other ways to start are in Change, with the plan's days (2.83: Lighter Day became
// Take a Break's 1-day deload; Limited Equipment, Skip It and Log Cardio came in from More Options, V 2026-12-07).
await page.click('.hero [data-act="startAltOpen"]');await page.waitForTimeout(80);
const hero=await ev(()=>({opts:[...document.querySelectorAll('#modal [data-act="altGo"]')].map(b=>b.querySelector('b').textContent),days:document.querySelectorAll('#modal [data-act="dayPick"]').length,card:document.querySelectorAll('.hero .btn').length}));
ok(JSON.stringify(hero.opts.map(o=>o.split(' | ')[0]))===JSON.stringify(['Short on Time','Limited Equipment','Pick for Me','Freestyle','Log Cardio','Skip Arms'])&&hero.days>=3,'Change has its 6 ways and the plan\'s days: '+hero.opts.join(' ; '));
await ev(()=>window.__ironlog.ACT.mClose());await page.waitForTimeout(60);
// start session
await page.click('.hero [data-act="startSession"]:not([data-light])');
await page.waitForTimeout(100);
// Discard at the top since item 60, in the top's Workout sheet since 2.81 (V, 2026-12-02, UAT-6): one tap to the sheet,
// and still beside Finish on the screen.
const top=await ev(()=>{const ph=document.querySelector('.ph');return {topDiscard:!!ph.querySelector('[data-act="wkMenu"]')&&!ph.querySelector('[data-act="discard"]'),all:document.querySelectorAll('#view [data-act="discard"]').length,fin:!!document.querySelector('#view .fin3 [data-act="discard"]'),tab:document.querySelector('#tabs button[data-tab="today"]').innerText,live:document.querySelector('#tabs button[data-tab="today"]').classList.contains('live'),wlive:!!document.querySelector('#wkbar .w.live')};});
ok(top.topDiscard&&top.all===1&&top.fin,'the Workout button at the top and Discard beside Finish (item 60, UAT-6)');
await page.click('.ph [data-act="wkMenu"]');await page.waitForTimeout(80);
ok(await ev(()=>{const b=document.querySelector('#modal [data-op="discard"]');return !!b&&b.classList.contains('danger')&&b.textContent.trim()==='Discard';}),'the Workout sheet holds Discard, in red');
await ev(()=>window.__ironlog.ACT.mClose());await page.waitForTimeout(60);
ok(top.tab.trim().toLowerCase()==='workout'&&top.live,'today tab reads Workout with dot');
ok(top.wlive,'week bar marks live session today');
// picker
await page.evaluate(()=>(document.getElementById('page')||document.documentElement).scrollTo(0, (document.getElementById('page')||document.documentElement).scrollHeight));
await page.click('[data-act="pickSession"]');
await page.waitForTimeout(100);
const p1=await ev(()=>{const sh=document.querySelector('.sheet.fixed');const ae=document.activeElement;return {fixed:!!sh,h:sh&&sh.getBoundingClientRect().height,groups:[...document.querySelectorAll('#pickList .gl')].map(x=>x.textContent),focusIsInput:ae&&ae.tagName==='INPUT',bodyLock:document.body.classList.contains('modal-open')};});
ok(p1.fixed,'picker sheet is fixed height');ok(!p1.focusIsInput,'no keyboard autofocus on touch');ok(p1.bodyLock,'body scroll locked');
ok(JSON.stringify(p1.groups)===JSON.stringify(['Recent','Most Common','All Others']),'picker groups: '+p1.groups.join(', '));
await page.fill('#pickQ','curl');await page.waitForTimeout(50);
const p2=await ev(()=>({h:document.querySelector('.sheet.fixed').getBoundingClientRect().height,n:document.querySelectorAll('#pickList [data-act="pickDo"]').length,names:[...document.querySelectorAll('#pickList .nav .a b')].map(b=>b.innerText)}));
ok(Math.abs(p2.h-p1.h)<1,'sheet height stable while filtering ('+p1.h+' vs '+p2.h+')');
ok(p2.names.includes('DB Curl')&&p2.names.includes('EZ-Bar Curl'),'DB Curl and EZ-Bar Curl in library');
const nBefore=await ev(()=>window.__ironlog.state.draft.ex.length);
await page.click('#pickList [data-act="pickDo"][data-ex="dbCurl"]');await page.waitForTimeout(700);
const a1=await ev(()=>{const d=window.__ironlog.state.draft;const bi=d.ex.length-1;const el=document.getElementById('blk-'+bi);const r=el.getBoundingClientRect();const under=Math.max(parseFloat(getComputedStyle(document.documentElement).paddingTop)||0,document.querySelector('header.top').getBoundingClientRect().bottom);return {n:d.ex.length,last:d.ex[bi].exId,top:r.top,bottom:r.bottom,foot:Math.min(innerHeight,...[...document.querySelectorAll('.tabs,#timer,.wkbar')].filter(e=>getComputedStyle(e).position==='fixed'&&e.getClientRects().length&&e.getBoundingClientRect().top>innerHeight/2).map(e=>e.getBoundingClientRect().top)),under,flash:el.classList.contains('flash'),modal:!document.getElementById('modal').hidden};});
// The new lift is the last one, one line until it is reached: all of it is on screen, clear of the bar at the top and the one
// at the foot.
ok(a1.n===nBefore+1&&a1.last==='dbCurl','DB Curl added');ok(a1.top>=a1.under&&a1.bottom>a1.top&&a1.bottom<=a1.foot,'scrolled to new block (top '+a1.top+', under '+a1.under+')');ok(a1.flash,'new block flashed');ok(!a1.modal,'picker closed');
// create new from picker
await page.click('[data-act="pickSession"]');await page.waitForTimeout(80);
await page.fill('#pickQ','Zercher Carry');await page.waitForTimeout(50);
const cr=await ev(()=>!!document.querySelector('#pickList [data-act="exNewFromPicker"]'));ok(cr,'create row offered for unmatched search');
await page.click('#pickList [data-act="exNewFromPicker"]');await page.waitForTimeout(80);
const e1=await ev(()=>({kind:window.__ironlog.ui.modal.kind,name:document.querySelector('[data-ebind="name"]').value,moreOpen:document.querySelector('details.more').open,btn:document.querySelector('[data-act="exSave"]').innerText,focus:document.activeElement&&document.activeElement.dataset.ebind}));
ok(e1.kind==='exEdit'&&e1.name==='Zercher Carry','editor opened with name');ok(!e1.moreOpen,'more options folded in quick create');ok(/add to workout/i.test(e1.btn),'save button says add to workout: '+e1.btn);
// scroll sheet then toggle a chip: scroll must be kept, at the very bottom too (r54: there the redraw lost 4 px, as the label
// i buttons that change the sheet's height came after the scroll was put back; r53 too, 226 -> 222)
await ev(()=>{const sh=document.querySelector('.sheet');sh.scrollTop=sh.scrollHeight;});
const st0=await ev(()=>document.querySelector('.sheet').scrollTop);
await page.click('[data-act="secToggle"][data-m="traps"]');await page.waitForTimeout(50);
const st1=await ev(()=>({st:document.querySelector('.sheet').scrollTop,on:document.querySelector('[data-act="secToggle"][data-m="traps"]').classList.contains('on')}));
ok(st1.on,'chip toggled');ok(Math.abs(st1.st-st0)<2,'sheet scroll kept on re-render ('+st0+' -> '+st1.st+')');
await page.selectOption('[data-ebind="primary"]','forearms');await page.selectOption('[data-ebind="equip"]','other');
await page.click('[data-act="exSave"]');await page.waitForTimeout(700);
const c1=await ev(()=>{const L=window.__ironlog;const d=L.state.draft;const b=d.ex[d.ex.length-1];const e=L.state.exercises.find(x=>x.name==='Zercher Carry');return {modal:!document.getElementById('modal').hidden,exId:b.exId,eid:e&&e.id,prim:e&&e.primary,sec:e&&e.secondary};});
ok(!c1.modal&&c1.exId===c1.eid,'created exercise added straight to session');ok(c1.prim==='forearms'&&c1.sec.includes('traps'),'created with chosen muscles');
// Cancel in the editor returns to the picker
await page.click('[data-act="pickSession"]');await page.waitForTimeout(50);await page.click('[data-act="exNewFromPicker"]');await page.waitForTimeout(50);
await page.click('#modal [data-act="mCancel"]');await page.waitForTimeout(50);
ok(await ev(()=>window.__ironlog.ui.modal&&window.__ironlog.ui.modal.kind==='picker'),'Back returns to picker');
await page.click('#modal [data-act="mClose"]');
// pick for me in session
await page.click('[data-act="pickEx"]');await page.waitForTimeout(80);
const pk=await ev(()=>({cards:[...document.querySelectorAll('.pcard')].map(c=>c.innerText.split('\n')[0]),reasons:document.querySelector('.pcard ul')&&document.querySelector('.pcard ul').innerText}));
ok(pk.cards.length>=1&&pk.cards.length<=3,'pick for me cards: '+pk.cards.join(' | '));console.log(pk.reasons);
const n2=await ev(()=>window.__ironlog.state.draft.ex.length);
await page.click('.pcard [data-act="pickExAdd"]');await page.waitForTimeout(600);
ok(await ev(()=>window.__ironlog.state.draft.ex.length)===n2+1,'pick added exercise');
// swap picker shows closest matches
await ev(()=>{document.querySelector('[data-act="bMenu"][data-b="0"]').click();});await page.waitForTimeout(50);
await page.click('[data-op="bSwap"]');await page.waitForTimeout(80);
const sw=await ev(()=>[...document.querySelectorAll('#pickList .gl')].map(x=>x.textContent));
ok(sw.some(x=>/Closest matches/i.test(x)),'swap shows closest matches: '+sw.join(', '));
await page.click('#modal [data-act="mClose"]');
// Swap is reached for when the station is taken, so for Cable Fly the same fly on a pin-loaded machine, Pec Deck Fly,
// is a closest match, ahead of any lift needing the cables (REV16-I3, V 2026-11-13: they were Low-to-High Cable Fly,
// DB Fly and Incline DB Fly, the cables first).
await page.click('[data-act="pickSession"]');await page.waitForTimeout(80);
await page.fill('#pickQ','Cable Fly');await page.waitForTimeout(50);
await page.click('#pickList [data-act="pickDo"][data-ex="cableFly"]');await page.waitForTimeout(700);
await ev(()=>{const d=window.__ironlog.state.draft;document.querySelector(`[data-act="bMenu"][data-b="${d.ex.length-1}"]`).click();});await page.waitForTimeout(50);
await page.click('[data-op="bSwap"]');await page.waitForTimeout(80);
const cm=await ev(()=>{const out=[];let on=false;for(const el of document.querySelectorAll('#pickList > *')){if(el.classList.contains('gl')){on=/Closest matches/i.test(el.textContent);continue;}if(on)el.querySelectorAll('.nav .a b').forEach(b=>out.push(b.textContent));}return out;});
const pec=cm.indexOf('Pec Deck Fly'),cab=cm.findIndex(n=>/Cable/.test(n));
ok(pec>=0&&(cab<0||pec<cab),'Cable Fly\'s closest matches have Pec Deck Fly, ahead of the cable lifts: '+cm.join(', '));
// A fly is replaced by a fly, not a press that shares its helper muscles, however often the press is logged: the demo's
// log holds many sessions of Barbell Bench Press and none of the other flies (NEW-147, which listed the press third).
const flies=cm.map(n=>/\bfly|flye|pec deck/i.test(n));
ok(cm.length===3&&flies.every(Boolean),'Cable Fly\'s closest matches are three flies, none a press however often it is logged: '+cm.join(', '));
await page.click('#modal [data-act="mClose"]');
// discard from the Workout sheet at the top
await ev(()=>(document.getElementById('page')||document.documentElement).scrollTo(0, 0));
// Reps typed in a set: Discard asks first (a blank session would go at once, see r21.js).
await page.fill('.sg input[data-f="r"][data-b="0"][data-s="0"]','8');await page.waitForTimeout(30);
await page.click('.ph [data-act="wkMenu"]');await page.waitForTimeout(80);await page.click('#modal [data-op="discard"]');await page.waitForTimeout(50);await page.click('[data-act="mOk"]');await page.waitForTimeout(80);
ok(await ev(()=>window.__ironlog.state.draft===null),'Discard from the Workout sheet asks, then discards');
ok(await ev(()=>document.querySelector('#tabs button[data-tab="today"]').innerText.trim().toLowerCase()==='today'),'tab back to Today');
// pick for me: day
await page.click('.hero [data-act="startAltOpen"]');await page.waitForTimeout(80);
await page.click('#modal [data-go="pickToday"]');await page.waitForTimeout(80);
const pd=await ev(()=>({cards:[...document.querySelectorAll('#modal .nav.lb')].map(c=>c.innerText.replace(/\n/g,' / ').slice(0,200)),lead:(document.querySelector('.sheet p')||{}).innerText}));
ok(pd.cards.length>=1,'pick day cards');console.log(pd.lead);pd.cards.forEach(c=>console.log('  ',c));
const di=await ev(()=>+document.querySelector('#modal [data-go="startSession"]').dataset.day);
await page.click('#modal [data-go="startSession"]');await page.waitForTimeout(80);
ok(await ev(()=>window.__ironlog.state.draft&&window.__ironlog.state.draft.dayIdx)===di&&await ev(()=>document.getElementById('modal').hidden),'start from pick works and closes sheet');
await ev(()=>{window.__ironlog.state.draft=null;window.__ironlog.render();});
// limited equipment
await page.click('.hero [data-act="startAltOpen"]');await page.waitForTimeout(80);await page.click('#modal [data-act="altGo"][data-go="eqOpen"]');await page.waitForTimeout(50);
for(const k of ['machine','cable','smith'])await page.click(`[data-act="eqToggle"][data-k="${k}"]`);
const eqp=await ev(()=>[...document.querySelectorAll('.eqsw li')].map(l=>l.innerText));console.log(eqp);
ok(eqp.length>0,'limited equipment previews swaps');
await page.click('[data-act="eqStart"]');await page.waitForTimeout(80);
const ld=await ev(()=>{const L=window.__ironlog;const d=L.state.draft;return {limited:d.limited,eq:d.ex.map(b=>L.state.exercises.find(e=>e.id===b.exId).equip),note:d.notes};});
ok(ld.limited&&ld.eq.every(e=>!['machine','cable','smith'].includes(e)),'limited session uses only allowed equipment: '+ld.eq.join(','));
// finish: mark all sets done quickly and ensure no routine-update offer
await ev(()=>{const L=window.__ironlog;for(const b of L.state.draft.ex)for(const s of b.sets){s.w=s.w||20;s.r=8;s.done=true;}L.state.draft._rampAsked=true;L.ACT.finish();});
await page.waitForTimeout(100);
const rc=await ev(()=>{const m=window.__ironlog.ui.modal;return m&&m.kind==='confirm'?'confirm:'+m.title:m&&m.kind+':'+(!!m.upd);});
console.log('after finish',rc);
if(rc&&rc.startsWith('confirm')){await page.click('[data-act="mOk"]');await page.waitForTimeout(100);}
ok(await ev(()=>{const m=window.__ironlog.ui.modal;return m&&m.kind==='recap'&&!m.upd;}),'recap without routine swap offer');
console.log('errors',errors);ok(!errors.length,'no console errors');
// First run with demo data: a short note, not the full welcome on top of the demo; one tap back to a clean start.
{const F=await open('index.html',{browser,touch:true,w:390,h:844,clock:DAY});const fe=(f,a)=>F.page.evaluate(f,a);await F.page.waitForTimeout(400);
ok(await fe(()=>!!document.getElementById('obPage')),'first run: the setup pages show');
await fe(()=>{const L=window.__ironlog;L.makeDemo();L.ui.tab='today';L.render();});
ok(await fe(()=>!!document.querySelector('#view #notice [data-act="demoStart"]')&&!document.getElementById('obPage')),'demo loaded before setup: a short demo note instead of the setup pages');
await F.page.click('#view #notice [data-act="demoStart"]');await F.page.waitForTimeout(150);
const cl=await fe(()=>{const s=window.__ironlog.state;return {d:s.sessions.filter(x=>x.demo).length+s.bodyweights.filter(x=>x.demo).length+s.measurements.filter(x=>x.demo).length,w:!!document.getElementById('obPage')};});
ok(cl.d===0&&cl.w,'Clear Demo and Set Up: no demo data left and the setup pages are back');
ok(!F.errors.length,'no console errors on first run');await F.ctx.close();}
console.log(fails.length?'FAILURES '+fails.length:'ALL PASS');await browser.close();})();
