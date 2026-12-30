// Migration: saves made by the previous builds load with nothing lost.
const {open}=require('./h');const { engine } = require('./h');
const fails=[];const ok=(c,m,x)=>{if(!c){fails.push(m);console.log('FAIL',m,JSON.stringify(x));}else console.log('ok  ',m,x!==undefined?JSON.stringify(x).slice(0,200):'');};
// A log's sessions as saved, with each set's unit taken out (2.73 gives every set with a load the unit it was entered
// in, once, at load: the one change it makes to a saved session), and whether every unit given is the one the set's
// number lies on, last among its fields.
const LBK=0.45359237,onStep=(v,s)=>Math.abs(v/s-Math.round(v/s))<1e-6;
const gridU=w=>{const a=Math.abs(w);if(!(a>0))return null;const k=onStep(a,0.05),l=onStep(a/LBK,0.05);return k===l?null:k?'kg':'lb';};
const noU=ss=>JSON.stringify(ss.map(x=>({...x,ex:x.ex.map(b=>({...b,sets:b.sets.map(q=>{const {u,...rest}=q;return rest;})}))})));
const unitsRight=ss=>ss.every(x=>x.ex.every(b=>b.sets.every(q=>(q.u===undefined?gridU(+q.w)===null:q.u===gridU(+q.w)&&Object.keys(q).pop()==='u'))));
// What a lifter reads from a log that no rule has changed since 2.74, as one build reads it: each load, which workouts hold
// a PR on which lift, every heaviest set and rep record, the weekly sets of six muscles and every number History shows,
// set for set. What a rule of a later build decides (the estimate, the next target) is checked by that rule, below.
// History's words are held to the rules of the build under test (tests/wording.js), not to an older build's.
// History is read workout by workout, as each build lists them: the count of workouts in its head, then each workout's
// day of the month, its count of sets and the weight lifted in it. Up to 2.98 a workout is a row that says all three;
// from 3.0 it is a card, opened for its weight (what a week or a month adds up to over them is that build's own heading:
// 3.0 heads a month, the builds before it a week).
const READ=()=>{const L=window.__ironlog;const S=L.state;const r6=v=>v==null?null:Math.round(v*1e6)/1e6;
    const ids=[...new Set(S.sessions.flatMap(x=>x.ex.map(b=>b.exId)))].sort();
    const bests={};for(const id of ids){const b=L.allTimeBests(id);bests[id]=b?{heavy:b.heavy?[r6(b.heavy.p.w),b.heavy.p.r,b.heavy.date]:null,front:b.front.map(f=>[r6(f.p.w),f.p.r])}:null;}
    L.ui.tab='history';L.render();document.querySelectorAll('#view details').forEach(d=>d.open=true);L.render();
    const view=document.getElementById('view'),said=el=>el?el.innerText.replace(/\s+/g,' ').trim():'',one=(t,re)=>(re.exec(t)||[])[1]||null;
    for(let k=0;k<60&&view.querySelector('[data-act="histMore"]');k++)view.querySelector('[data-act="histMore"]').click();
    const history=[one(said(view.querySelector('.ph .meta')),/^(\d+) /),...[...view.querySelectorAll('[data-act="histToggle"]')].map(b=>[b.dataset.id,b.classList.contains('hch')]).map(([id,card])=>{
      if(card){L.ui.histOpen=id;L.render();const el=document.getElementById('h-'+id);
        return [said(el.querySelector('.hch .d b')),one(said(el.querySelector('.hch .a')),/(\d+) sets?\b/),one(said(el.querySelector('.hcb')),/([\d,.]+)\s(?:lb|kg) lifted/)].join(' ');}
      const row=view.querySelector(`[data-act="histToggle"][data-id="${id}"]`);
      return [one(said(row.querySelector('.small.muted')),/[A-Z][a-z]{2} (\d+)/),one(said(row.querySelector('.num')),/(\d+) sets?\b/),one(said(row.querySelector('.num')),/([\d,.]+)\s(?:lb|kg)\b/)].join(' ');})];
    return {w:S.sessions.slice().sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0).map(x=>[x.id,x.ex.map(b=>b.sets.map(q=>r6(q.w)))]),
      prs:[...new Set(L.IDX().prs.map(p=>p.exId+' '+p.sid))].sort(),bests,
      rolling:Object.fromEntries(['chest','triceps','biceps','quads','upperBack','lats'].map(m=>[m,L.rolling7(m)])),
      history};};
// The 1RM estimate and the next target of a log, held to their rules, worked out here from the saved sets alone. The estimate is
// the best of the sets of 12 reps or fewer, load x 36/(37 - reps) to 10 reps and load x (1 + reps/30) past it. A next target
// goes up only from a load where every set reached the top of the plan's range, and comes down only from one where a set fell
// two reps or more under the bottom. Bodyweight and assisted lifts, whose load is more than the number typed, are left to
// tests/lookback.js and tests/nextload.js.
const RULES=()=>{const L=window.__ironlog,S=L.state;const EX=id=>S.exercises.find(e=>e.id===id);const bad=[];let est=0,next=0;
    const plain=e=>e&&!e.bw&&!e.assist&&!e.timed;const did=b=>b.sets.filter(q=>!q.warm&&!q.drop&&+q.r>0&&+q.w>0);
    const days=S.sessions.slice().sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:0);
    for(const id of new Set(days.flatMap(x=>x.ex.map(b=>b.exId)))){if(!plain(EX(id))||L.noE1(EX(id)))continue;
      const vs=days.flatMap(x=>x.ex.filter(b=>b.exId===id).flatMap(b=>b.sets.filter(q=>!q.warm&&+q.r>0&&+q.r<=12&&+q.w>0))).map(q=>+q.r<=10?q.w*36/(37-q.r):q.w*(1+q.r/30));
      const b=L.allTimeBests(id),v=b&&b.est?b.est.v:null,want=vs.length?Math.max(...vs):null;est++;
      if((v==null)!==(want==null)||v!=null&&Math.abs(v-want)>1e-6)bad.push(['est',id,v,want]);}
    for(const d of L.activeRoutine().days)for(const it of d.items){if(!plain(EX(it.exId)))continue;const g=L.suggest(it.exId,it);
      // A workout with a single set at any load is one cut short: the target builds on the last whole one.
      const last=days.filter(x=>!x.deload&&!x.light&&x.ex.some(b=>b.exId===it.exId&&did(b).some((q,i,a)=>a.findIndex(z=>z.w===q.w)<i))).pop();if(!g||!last)continue;
      const sets=last.ex.filter(b=>b.exId===it.exId).flatMap(did),n=w=>sets.filter(q=>q.w===w).length;
      const at=sets.map(q=>q.w).reduce((a,w)=>n(w)>n(a)||(n(w)===n(a)&&w>a)?w:a),rs=sets.filter(q=>q.w===at).map(q=>+q.r);next++;
      const all=rs.length>=+it.sets&&rs.every(r=>r>=+it.repMax),off=rs.some(r=>r<=+it.repMin-2);
      // A hundredth of the load is no step: 220 lb asked on a lift now in kg is 100 kg.
      if((g.w>at*1.01&&!all)||(g.w<at*0.99&&!off))bad.push(['next',it.exId,g.w,at,rs,[+it.sets,+it.repMin,+it.repMax]]);}
    return {bad,est,next};};
(async()=>{const browser=await engine.launch();
for(const [file,label] of [['baselines/r158.html','r158'],['baselines/r157.html','r157'],['baselines/r156.html','r156'],['baselines/r155.html','r155'],['baselines/r154.html','r154'],['baselines/r153.html','r153'],['baselines/r152.html','r152'],['baselines/r151.html','r151'],['baselines/r150.html','r150'],['baselines/r149.html','r149'],['baselines/r148.html','r148'],['baselines/r147.html','r147'],['baselines/r146.html','r146'],['baselines/r145.html','r145'],['baselines/r144.html','r144'],['baselines/r143.html','r143'],['baselines/r142.html','r142'],['baselines/r141.html','r141'],['baselines/r140.html','r140'],['baselines/r139.html','r139'],['baselines/r138.html','r138'],['baselines/r137.html','r137'],['baselines/r136.html','r136'],['baselines/r135.html','r135'],['baselines/r134.html','r134'],['baselines/r133.html','r133'],['baselines/r132.html','r132'],['baselines/r131.html','r131'],['baselines/r130.html','r130'],['baselines/r129.html','r129'],['baselines/r128.html','r128'],['baselines/r127.html','r127'],['baselines/r126.html','r126'],['baselines/r125.html','r125'],['baselines/r124.html','r124'],['baselines/r123.html','r123'],['baselines/r122.html','r122'],['baselines/r121.html','r121'],['baselines/r120.html','r120'],['baselines/r119.html','r119'],['baselines/r118.html','r118'],['baselines/r117.html','r117'],['baselines/r116.html','r116'],['baselines/r115.html','r115'],['baselines/r114.html','r114'],['baselines/r113.html','r113'],['baselines/r112.html','r112'],['baselines/r111.html','r111'],['baselines/r110.html','r110'],['baselines/r109.html','r109'],['baselines/r108.html','r108'],['baselines/r107.html','r107'],['baselines/r106.html','r106'],['baselines/r105.html','r105'],['baselines/r104.html','r104'],['baselines/r103.html','r103'],['baselines/r102.html','r102'],['baselines/r101.html','r101'],['baselines/r100.html','r100'],['baselines/r99.html','r99'],['baselines/r98.html','r98'],['baselines/r97.html','r97'],['baselines/r96.html','r96'],['baselines/r95.html','r95'],['baselines/r94.html','r94'],['baselines/r93.html','r93'],['baselines/r92.html','r92'],['baselines/r91.html','r91'],['baselines/r90.html','r90'],['baselines/r89.html','r89'],['baselines/r88.html','r88'],['baselines/r87.html','r87'],['baselines/r86.html','r86'],['baselines/r85.html','r85'],['baselines/r84.html','r84'],['baselines/r83.html','r83'],['baselines/r82.html','r82'],['baselines/r81.html','r81'],['baselines/r80.html','r80'],['baselines/r79.html','r79'],['baselines/r78.html','r78'],['baselines/r77.html','r77'],['baselines/r76.html','r76'],['baselines/r75.html','r75'],['baselines/r74.html','r74'],['baselines/r73.html','r73'],['baselines/r72.html','r72'],['baselines/r71.html','r71'],['baselines/r70.html','r70'],['baselines/r69.html','r69'],['baselines/r68.html','r68'],['baselines/r67.html','r67'],['baselines/r66.html','r66'],['baselines/r65-2.html','r65.2'],['baselines/r65.html','r65'],['baselines/r64.html','r64'],['baselines/r63.html','r63'],['baselines/r62.html','r62'],['baselines/r61.html','r61'],['baselines/r60.html','r60'],['baselines/r59.html','r59'],['baselines/r58.html','r58'],['baselines/r57.html','r57'],['baselines/r56-2.html','r56.2'],['baselines/r56-1.html','r56.1'],['baselines/r56.html','r56'],['baselines/r55.html','r55'],['baselines/r54.html','r54'],['baselines/r53.html','r53'],['baselines/r52.html','r52'],['baselines/r51.html','r51'],['baselines/r50.html','r50'],['baselines/r49.html','r49'],['baselines/r48.html','r48'],['baselines/r47.html','r47'],['baselines/r46.html','r46'],['baselines/r45.html','r45'],['baselines/r44.html','r44'],['baselines/r43.html','r43'],['baselines/r42.html','r42'],['baselines/r41.html','r41'],['baselines/r40.html','r40'],['baselines/r39.html','r39'],['baselines/r38.html','r38'],['baselines/r37.html','r37'],['baselines/r36.html','r36'],['baselines/r35.html','r35'],['baselines/r34-2.html','r34.2'],['baselines/r34-1.html','r34.1'],['baselines/r34.html','r34'],['baselines/r32-1.html','r32.1'],['baselines/r32.html','r32'],['baselines/r31-3.html','r31.3'],['baselines/r31-2.html','r31.2'],['baselines/r31-1.html','r31.1'],['baselines/r31.html','r31'],['baselines/r30-2.html','r30.2'],['baselines/r30.html','r30'],['baselines/r29-5.html','r29.5'],['baselines/r29.html','r29.4'],['baselines/r28.html','r28'],['baselines/r27.html','r27'],['baselines/r26.html','r26'],['baselines/r25.html','r25'],['baselines/r24.html','r24'],['baselines/r23.html','r23'],['baselines/r22.html','r22'],['baselines/r21.html','r21'],['baselines/r20.html','r20'],['baselines/r19.html','r19'],['baselines/r18.html','r18'],['baselines/r17.html','r17'],['baselines/r16.html','r16'],['baselines/r15.html','r15'],['baselines/r14.html','r14'],['baselines/r13.html','r13'],['baselines/r12.html','r12'],['baselines/r11.html','r11']]){
  const P=await open(file,{browser,clock:'2026-09-26T10:00:00'});
  await P.page.evaluate(()=>{const L=window.__ironlog;const s=L.state;s.settings.onboarded=true;s.settings.priorities=['chest','biceps'];s.settings.heightCm=178;s.settings.bands.biceps=[12,22];
    s.exercises.push({id:'c_x',name:'My Curl',primary:'biceps',secondary:['forearms'],equip:'dumbbell',bw:false,custom:true,archived:false,note:'x'});
    s.priors=[{id:'p1',exId:'bench',w:140,r:5,note:''},{id:'p2',exId:'dbCurl',w:20,r:15,note:''}].filter(p=>s.exercises.some(e=>e.id===p.exId));
    s.injuries=[{id:'j',m:'triceps',note:'',date:'2026-09-20'}];L.makeDemo();
    s.draft=null;L.render();});
  await P.page.waitForTimeout(500);
  const raw=await P.page.evaluate(()=>__stored());await P.ctx.close();
  const old=JSON.parse(raw);
  const N=await open('index.html',{browser,state:old,clock:'2026-09-26T10:00:00'});
  const r=await N.page.evaluate(()=>{const s=window.__ironlog.state;return {v:s.version,n:s.sessions.length,sets:s.sessions.reduce((a,x)=>a+x.ex.reduce((b,e)=>b+e.sets.length,0),0),ex:s.exercises.length,cx:!!s.exercises.find(e=>e.id==='c_x'),pri:s.settings.priorities,h:s.settings.heightCm,band:s.settings.bands.biceps,priors:s.priors===undefined?0:(s.priors||[]).length,priorsRaw:JSON.parse(__stored()||'{}').priors,inj:s.injuries.length,crash:document.body.innerText.includes('Something broke')};});
  const oldSets=old.sessions.reduce((a,x)=>a+x.ex.reduce((b,e)=>b+e.sets.length,0),0);
  ok(r.v===5&&r.n===old.sessions.length&&r.sets===oldSets,`${label}: every session and set kept`,[r.n,r.sets,oldSets]);
  ok(r.cx&&r.pri.join()==='chest,biceps'&&r.h===178&&r.band.join()==='12,22'&&r.inj===1,`${label}: custom exercise, settings, bands, injuries kept`,r);
  // A phone already in use keeps its RIR setting as saved (on for every build's new install before 2.81), a new install
  // alone starting with it off (V, 2026-12-03; session L-53); a save with none reads on, as the app behaved then.
  const rir=await N.page.evaluate(()=>window.__ironlog.state.settings.rirMode);
  ok(rir===(old.settings.rirMode||'on'),`${label}: the RIR setting kept as saved (${old.settings.rirMode||'none, read as on'})`,[rir,old.settings.rirMode]);
  if(label==='r129'){const bare=JSON.parse(raw);delete bare.settings.rirMode;const B=await open('index.html',{browser,state:bare,clock:'2026-09-26T10:00:00'});
    const b=await B.page.evaluate(()=>window.__ironlog.state.settings.rirMode);await B.ctx.close();
    ok(b==='on',`${label}'s save with no RIR setting reads it on`,b);}
  ok(old.priors.length>0&&r.priors===0,`${label}: saved former bests (retired Comeback) are dropped on load`,[old.priors.length,r.priors]);
  ok(!r.crash,`${label}: renders`);
  for(const t of ['today','program','dash','history','settings']){const c=await N.page.evaluate(t=>{const L=window.__ironlog;L.ui.tab=t;L.render();document.querySelectorAll('details').forEach(d=>d.open=true);return document.body.innerText.includes('Something broke');},t);if(c)ok(false,`${label}: ${t} crashed`);}
  ok(!N.errors.length,`${label}: no console errors`,N.errors);
  // Read here as 2.74 reads the same save (which read it as 2.72 did: the units 2.73 gives a log change no number in it).
  const here=await N.page.evaluate(READ),rules=await N.page.evaluate(RULES);
  await N.ctx.close();
  const W=await open('baselines/r120.html',{browser,state:old,clock:'2026-09-26T10:00:00'});
  const was=await W.page.evaluate(READ);await W.ctx.close();
  const diff=Object.keys(here).filter(k=>JSON.stringify(here[k])!==JSON.stringify(was[k]));
  ok(!diff.length,`${label}: every load, PR, All-time best, weekly number and number on History as 2.74 reads them`,diff.map(k=>[k,JSON.stringify(here[k]).slice(0,200),JSON.stringify(was[k]).slice(0,200)]));
  ok(!rules.bad.length&&rules.est>10&&rules.next>10,`${label}: every estimate and next target follows from the sets as saved (${rules.est} lifts, ${rules.next} targets)`,rules.bad.slice(0,4));
}
// Weekly targets a first-run pick of Strength 5 x 5 wrote on an older build (each minimum brought down to its plan): picked on r53
// with the floors recorded, the same with chest typed to 9 since, and picked on r43, before floors were recorded. A number the app
// wrote goes back to the usual range once, at start, so a muscle's target follows the plan in use; a number the lifter typed stays,
// as theirs. Five weeks of Monday, Wednesday and Friday, every set as planned, are logged with each.
{
  // The plan holds bench for 5 sets every other workout, a workout every other day: 8.75 sets a week for the chest.
  for(const [file,label,typed] of [['baselines/r53.html','r53',false],['baselines/r53.html','r53, chest typed to 9',true],['baselines/r43.html','r43',false]]){
    const P=await open(file,{browser,clock:'2026-10-15T10:00:00',realStarter:true});
    const before=await P.page.evaluate((typed)=>{const L=window.__ironlog;const S=L.state;S.settings.onboarded=true;
      const R=L.routineFromTemplate('str5');S.routines.push(R);S.activeRoutineId=R.id;
      S.settings.bands=Object.fromEntries(Object.entries(L.BANDS).map(([m,b])=>[m,b.slice()]));L.fitTargets(R);if(typed)S.settings.bands.chest=[9,20];
      const tr=R.days.map((d,i)=>i).filter(i=>!R.days[i].rest);S.sessions=[];let k=0;
      for(let t=Date.parse('2026-09-14T12:00:00Z');;t+=864e5){const date=new Date(t).toISOString().slice(0,10);if(date>='2026-10-15')break;if(![1,3,5].includes(new Date(t).getUTCDay()))continue;
        const di=tr[k%tr.length],day=R.days[di];S.sessions.push({id:'m'+k,date,dayIdx:di,dayId:day.id,dayName:day.name,routineId:R.id,notes:'',ex:day.items.map(it=>({exId:it.exId,rr:[+it.repMin,+it.repMax],sets:Array.from({length:+it.sets},()=>({w:60+2.5*k,r:+it.repMin,rir:+it.rir,done:true}))}))});k++;}
      S.draft=null;L.saveNow();return {chest:S.settings.bands.chest.slice(),fit:S.settings.bandsFit||null};},typed);
    const raw=await P.page.evaluate(()=>__stored());await P.ctx.close();
    const N=await open('index.html',{browser,state:JSON.parse(raw),clock:'2026-10-15T10:00:00',realStarter:true});
    const r=await N.page.evaluate(()=>{const L=window.__ironlog;const S=L.state;const saved=JSON.parse(__stored());
      return {bands:S.settings.bands,moved:Object.keys(L.BANDS).filter(m=>S.settings.bands[m].join()!==L.BANDS[m].join()),saved:saved.settings.bands.chest.join(),fit:'bandsFit' in saved.settings,chest:L.targetNow('chest'),coach:L.coach().text,add:L.coach().add||null};});
    ok(before.chest[0]===(typed?9:8)&&(label==='r43'?before.fit===null:before.fit&&before.fit.chest===8),`${label}: the pick fitted chest to 8 with that reading${label==='r43'?', and recorded no floors':', and recorded the floors'}`,before);
    ok(r.moved.join()===(typed?'chest':'')&&r.saved===(typed?'9,20':'10,20')&&!r.fit,`${label}: on this build every number the app wrote is the usual range again${typed?', chest as typed stays at 9':''}, and it is saved`,r);
    ok(r.chest.by===(typed?'own':'plan')&&r.chest.lo===(typed?9:8),`${label}: chest's target is ${typed?'the 9 typed':'the plan\'s 8'}`,r.chest);
    // The three weeks averaged hold four A days, so chest is 6.7 of the 7 they ask, within a set of it; a target typed above what three workouts a week of the plan hold (7.5) is short.
    // 3.0: the coach says a headline, then the sentence, and names the lift to add the sets to beside them, as the
    // button under its card ("Chest: 6.7 hard sets a week, target 9-20. Add 2 sets a week to Barbell Bench Press." and
    // "On track: every muscle at target." before).
    ok(typed?/^Add 2 sets for chest\. Chest: 6\.7 weekly sets lately\. Your target is 9 sets or more\./.test(r.coach)&&!!r.add&&r.add.exId==='bench'&&r.add.n===2:/^(?:Nothing to fix right now\. )?Every muscle is on target[,.]/.test(r.coach)&&!r.add&&!/\bAdd\b/.test(r.coach),typed?`${label}: chest typed above what the plan has is short of the lifter's own target, so the coach says to add sets`:`${label}: following the plan reads at target, not "add a set"`,r.coach);
    const raw2=await N.page.evaluate(()=>__stored());await N.ctx.close();
    const N2=await open('index.html',{browser,state:JSON.parse(raw2),clock:'2026-10-15T10:00:00',realStarter:true});
    const again=await N2.page.evaluate(()=>window.__ironlog.state.settings.bands);
    ok(JSON.stringify(again)===JSON.stringify(r.bands),`${label}: opened again, nothing moves`,again);
    ok(!N.errors.length&&!N2.errors.length,`${label}: no console errors after it`,[...N.errors,...N2.errors]);
    await N2.ctx.close();
  }
}
// A session r53 saved with an exercise Short on time trimmed (marked cut), and one in progress with a trimmed exercise: since r54
// nothing writes or reads the mark (V's one rule reads the log), so both keep it as saved, the saved record byte for byte (so its
// sync hash is unchanged), and the trimmed exercise is read by the one rule: three sets after four is short of its usual sets.
{
  const P=await open('baselines/r53.html',{browser,clock:'2026-10-15T10:00:00',realStarter:true});
  const made=await P.page.evaluate(()=>{const L=window.__ironlog;const s=L.state;s.settings.onboarded=true;s.settings.unit='kg';const R=L.activeRoutine();const day=R.days[0];
    const set=(w,r)=>({w,r,rir:1,warm:false,drop:false});
    s.sessions=['2026-09-24','2026-10-01','2026-10-08'].map((d,i)=>({id:'m'+i,date:d,dayIdx:0,dayId:day.id,dayName:day.name,routineId:R.id,notes:'',ex:[{exId:'bench',rr:[6,10],sets:[set(100,8),set(100,8),set(100,8),set(100,8)]}]}));
    L.invalidate();L.saveNow();
    // Upper A today, every exercise but the bench taken out, Short on time trimming it (15 minutes: four sets to three; at 10 or less r53 takes the bench out), three sets done, Finish.
    L.ACT.startSession({dataset:{day:'0',light:'0'}});const d=L.state.draft;d.ex=d.ex.filter(b=>b.exId==='bench');L.ACT.shortOpen();L.ui.modal.mins=15;L.ACT.shortApply();
    const b=L.state.draft.ex[0];const cut=!!b.cut;b.sets.forEach(x=>{x.w=100;x.r=8;x.done=true;});L.state.draft._leftAsked=true;L.state.draft._rampAsked=true;L.saveNow();L.ACT.finishNow();
    const saved=L.state.sessions[L.state.sessions.length-1];
    // Then a session in progress, trimmed the same way.
    L.ACT.startSession({dataset:{day:'0',light:'0'}});const d2=L.state.draft;d2.ex=d2.ex.filter(x=>x.exId==='bench');L.ACT.shortOpen();L.ui.modal.mins=15;L.ACT.shortApply();L.saveNow();
    // The record as r53 reads it back from the phone (its normalize, the form its sync hash is taken from), not the object Finish left in memory, whose keys are in another order.
    const back=L.normalize(JSON.parse(__stored())).sessions.find(x=>x.id===saved.id);
    return {cut,saved:JSON.stringify(back),n:back.ex[0].sets.length,draftCut:!!L.state.draft.ex[0].cut};});
  const raw=await P.page.evaluate(()=>__stored());await P.ctx.close();
  ok(made.cut&&made.draftCut&&JSON.parse(made.saved).ex[0].cut===true&&made.n<4,'set up: r53 marked the trimmed bench press, saved and in progress',made);
  const N=await open('index.html',{browser,state:JSON.parse(raw),clock:'2026-10-15T10:00:00',realStarter:true});
  const r=await N.page.evaluate((sid)=>{const L=window.__ironlog;const s=L.state;const ss=s.sessions.find(x=>x.id===sid);const x=(L.IDX().byEx.bench||[]).find(q=>q.sid===sid);
    return {same:JSON.stringify(ss),draftCut:!!(s.draft&&s.draft.ex[0].cut),full:s.draft&&s.draft.ex[0].full,short:x&&x.short||null,light:x&&x.light};},JSON.parse(made.saved).id);
  ok(noU([JSON.parse(r.same)])===noU([JSON.parse(made.saved)])&&unitsRight([JSON.parse(r.same)]),'r53\'s saved session with its trimmed bench press loads as saved, mark and all, each set given the unit its load lies on, last',[r.same.slice(0,160),made.saved.slice(0,160)]);
  ok(r.draftCut&&r.full===undefined,'the session in progress keeps its trimmed mark as saved, with no count added',r);
  ok(r.short==='sets'&&r.light===false,'and the one rule reads the trimmed bench press: fewer sets than its usual four, so its target repeats while its trend counts',r);
  ok(!N.errors.length,'no console errors loading r53\'s trimmed sessions',N.errors);
  await N.ctx.close();
}
// r55 records on each session the sessions a week its routine planned (pw), read for that week after the routine changes. A valid
// one is kept and an invalid one dropped on load (at most 7: a week of more is not recorded, r68); a phone still on r54 keeps it when it saves (keepExtra), in its place, so after
// that phone's save this build still reads the weeks by it; and a save from r54, which has none, reads as r54 read it.
{
  const N=await open('index.html',{browser,clock:'2026-10-15T10:00:00',realStarter:true});
  const mk=await N.page.evaluate(()=>{const L=window.__ironlog;const s=L.state;s.settings.onboarded=true;const R=L.activeRoutine();const days=R.days.filter(d=>!d.rest);
    const dates=['2026-09-21','2026-09-22','2026-09-24','2026-09-25','2026-09-28','2026-09-29','2026-10-01','2026-10-02','2026-10-05','2026-10-06','2026-10-08','2026-10-09'];
    s.sessions=dates.map((date,i)=>{const d=days[i%days.length];return {id:'pw'+i,date,dayIdx:R.days.indexOf(d),dayId:d.id,dayName:d.name,routineId:R.id,notes:'',pw:i===0?9:i===1?'4':4,ex:[{exId:'bench',rr:[6,10],sets:[{w:60,r:8,rir:2,warm:false,drop:false}]}]};});
    L.state=L.normalize(s);L.invalidate();L.saveNow();
    // A fifth training day, so the routine as it is now plans 5.
    const di=R.days.findIndex(d=>d.rest);const R2=L.activeRoutine();R2.days[di].items.push({...R2.days[0].items[0],uid:'zz'});R2.days[di].rest=false;L.invalidate();L.saveNow();
    return {pw:L.state.sessions.slice(0,3).map(x=>x.pw===undefined?'none':x.pw),streak:L.weekStreak().weeks};});
  ok(JSON.stringify(mk.pw)==='["none","none",4]'&&mk.streak===3,'this build keeps a valid pw and drops 9 and "4"; three weeks of four read as a 3-week streak with a fifth day added since',mk);
  const raw=await N.page.evaluate(()=>__stored());await N.ctx.close();
  const O=await open('baselines/r54.html',{browser,state:JSON.parse(raw),clock:'2026-10-15T10:00:00',realStarter:true});
  const o=await O.page.evaluate(()=>{const L=window.__ironlog;L.state.settings.userName='Phone two';L.saveNow();const ss=JSON.parse(__stored()).sessions;return {pw:ss.map(x=>x.pw===undefined?'none':x.pw).join(),last:Object.keys(ss[5]).slice(-2).join()};});
  const raw2=await O.page.evaluate(()=>__stored());await O.ctx.close();
  ok(o.pw==='none,none,4,4,4,4,4,4,4,4,4,4'&&o.last==='ex,pw','r54 loads it and saves it with every pw kept, after the fields r54 knows',o);
  const B=await open('index.html',{browser,state:JSON.parse(raw2),clock:'2026-10-15T10:00:00',realStarter:true});
  const b=await B.page.evaluate(()=>{const L=window.__ironlog;return {name:L.state.settings.userName,streak:L.weekStreak().weeks,pw:L.state.sessions.filter(x=>x.pw===4).length};});
  ok(b.name==='Phone two'&&b.pw===10&&b.streak===3,'and back on this build the weeks still read by it: a 3-week streak',b);
  ok(!B.errors.length,'no console errors loading the pw records',B.errors);
  await B.ctx.close();
}
// What the app asked of each set across 2.60 and 2.61 (391): 2.61 keeps it on each ticked working set (sg), last among the
// set's fields. A valid one is kept; one that is not two numbers or nulls, both null, or on a warm-up, is dropped on load and
// not kept as a field this build does not know. 2.60 keeps it when it saves (an unknown field kept where it came), so it comes
// back here; a save from 2.60 has none and reads as it did.
{
  const N=await open('index.html',{browser,clock:'2026-11-12T10:00:00',realStarter:true});
  const mk=await N.page.evaluate(()=>{const L=window.__ironlog;const s=L.state;s.settings.onboarded=true;const R=L.activeRoutine();
    const set=(w,r,o)=>({w,r,rir:null,warm:false,drop:false,...o});
    s.sessions=[{id:'sg1',date:'2026-11-10',dayIdx:0,dayName:'A',routineId:R.id,notes:'',ex:[{exId:'bench',rr:[6,10],sets:[
      set(60,8,{rid:'a',sg:[60,8]}),set(62.5,8,{rid:'b',sg:[null,8]}),set(40,10,{warm:true,rid:'c',sg:[40,10]}),
      set(60,7,{rid:'d',sg:['x',8]}),set(60,7,{rid:'e',sg:[60]}),set(60,7,{rid:'f',sg:[null,null]})]}]}];
    L.state=L.normalize(s);L.invalidate();L.saveNow();
    // Last but the unit its load was entered in (2.73), which goes last.
    return L.state.sessions[0].ex[0].sets.map(x=>x.sg===undefined?('sg' in x?'kept':'none'):JSON.stringify(x.sg)+(Object.keys(x).slice(-2).join()==='sg,u'?' last':''));});
  ok(JSON.stringify(mk)===JSON.stringify(['[60,8] last','[null,8] last','none','none','none','none']),'this build keeps a set\'s asked load and reps (or reps alone) last but its load\'s unit, and drops one on a warm-up, one that is not two numbers, and one with neither',mk);
  const raw=await N.page.evaluate(()=>__stored());await N.ctx.close();
  const O=await open('baselines/r106.html',{browser,state:JSON.parse(raw),clock:'2026-11-12T10:00:00',realStarter:true});
  const o=await O.page.evaluate(()=>{const L=window.__ironlog;L.state.settings.userName='Phone two';L.saveNow();return JSON.parse(__stored()).sessions[0].ex[0].sets.map(x=>x.sg===undefined?'none':JSON.stringify(x.sg));});
  const raw2=await O.page.evaluate(()=>__stored());await O.ctx.close();
  ok(JSON.stringify(o.slice(0,2))==='["[60,8]","[null,8]"]','2.60 loads it and saves it with each set\'s asked load and reps kept',o);
  const B=await open('index.html',{browser,state:JSON.parse(raw2),clock:'2026-11-12T10:00:00',realStarter:true});
  const b=await B.page.evaluate(()=>{const L=window.__ironlog;return {name:L.state.settings.userName,sg:L.state.sessions[0].ex[0].sets.slice(0,2).map(x=>JSON.stringify(x.sg))};});
  ok(b.name==='Phone two'&&JSON.stringify(b.sg)==='["[60,8]","[null,8]"]','and back on this build it reads as it was saved here',b);
  ok(!B.errors.length,'no console errors loading the asked sets',B.errors);
  await B.ctx.close();
}
// A workout in progress across 2.48 and 2.49 (NEW-109): 2.49's blocks carry the engine's short first-time line (hintAgain).
// Started on 2.48 it has none and loads with its hints; started here it keeps the line through a save, and 2.48 keeps it
// too (an unknown field kept where it came, keepExtra), so a phone a build behind loses nothing.
{
  const day={id:'A',name:'New',rest:false,items:['legExt','legCurl'].map((exId,k)=>({uid:'A'+k,exId,sets:3,repMin:8,repMax:12,rir:2,rest:90,ss:null}))};
  const start=async(file,state)=>{const P=await open(file,{browser,state,clock:'2026-11-11T10:00:00',realStarter:true});
    await P.page.evaluate(d=>{const L=window.__ironlog;const S=L.state;S.settings.onboarded=true;if(!S.draft){S.routines=[{id:'R1',name:'Mine',schedule:'cycle',days:[d]}];S.activeRoutineId='R1';S.sessions=[];L.state=L.normalize(S);L.invalidate();L.ACT.startSession({dataset:{day:'0',light:'0'}});}L.saveNow();},day);
    return P;};
  const read=P=>P.page.evaluate(()=>{const d=window.__ironlog.state.draft;return d?d.ex.map(b=>({hint:(b.hint||'').slice(0,20),again:b.hintAgain===undefined?'none':b.hintAgain})):null;});
  let P=await start('baselines/r94.html');const raw=await P.page.evaluate(()=>__stored());await P.ctx.close();
  P=await open('index.html',{browser,state:JSON.parse(raw),clock:'2026-11-11T10:00:00',realStarter:true});let a=await read(P);
  ok(a&&a.length===2&&a.every(b=>b.again==='none'&&/^First time/.test(b.hint))&&!P.errors.length,'a workout started on 2.48 loads here with its hints and no short line, which it never had',a);await P.ctx.close();
  P=await start('index.html');a=await read(P);const raw2=await P.page.evaluate(()=>__stored());await P.ctx.close();
  // 3.0: the line reads "Pick a weight for …" ("First time: pick a load for …" before; "First time" heads the strip over the sets).
  ok(a&&a.every(b=>/^Pick a weight for 8 to 12 reps\. Stop with about \d+ reps to spare\.$/.test(b.again)),'started here, each new lift carries the engine\'s short line',a);
  const O=await open('baselines/r94.html',{browser,state:JSON.parse(raw2),clock:'2026-11-11T10:00:00',realStarter:true});
  await O.page.evaluate(()=>window.__ironlog.saveNow());const kept=JSON.parse(await O.page.evaluate(()=>__stored())).draft.ex.map(b=>b.hintAgain||'none');await O.ctx.close();
  ok(kept.length===a.length&&kept.every((x,i)=>x===a[i].again),'2.48 keeps the short line when it saves the workout, word for word, so it comes back here',{kept,a});
}
// A workout in progress across 2.51 and 2.52 (NEW-129, the review of 2.52's REV13-7): 2.52 notes when the lifting began
// (begunAt) beside when the workout was opened (startedAt, as before). Begun here, 2.51 keeps the start when it saves
// the workout (an unknown field kept where it came), so it comes back; begun on 2.51, which keeps no start, it reads
// here as begun when it was opened, as 2.51 reads it.
{
  const day={id:'A',name:'Push',rest:false,items:['bench'].map((exId,k)=>({uid:'A'+k,exId,sets:3,repMin:6,repMax:10,rir:2,rest:120,ss:null}))};
  const begin=async file=>{const P=await open(file,{browser,clock:'2026-11-11T10:00:00',realStarter:true});
    await P.page.evaluate(d=>{const L=window.__ironlog;const S=L.state;S.settings.onboarded=true;S.routines=[{id:'R1',name:'Mine',schedule:'cycle',days:[d]}];S.activeRoutineId='R1';S.sessions=[];L.state=L.normalize(S);L.invalidate();L.ACT.startSession({dataset:{day:'0',light:'0'}});
      const go=()=>{const s=L.state.draft.ex[0].sets[0];s.w=60;s.r=8;s.done=true;};if(L.act)L.act(go,{inProgress:true});else{go();L.saveNow();}},day);
    const raw=await P.page.evaluate(()=>__stored());await P.ctx.close();return raw;};
  const raw=await begin('index.html');const here=JSON.parse(raw).draft;
  ok(here&&typeof here.begunAt==='number'&&typeof here.startedAt==='number','a workout begun here keeps when it was opened and when it began',here&&{startedAt:here.startedAt,begunAt:here.begunAt});
  const O=await open('baselines/r97.html',{browser,state:JSON.parse(raw),clock:'2026-11-11T10:30:00',realStarter:true});
  await O.page.evaluate(()=>window.__ironlog.saveNow());const back=JSON.parse(await O.page.evaluate(()=>__stored())).draft;await O.ctx.close();
  ok(back&&back.begunAt===here.begunAt&&back.startedAt===here.startedAt,'2.51 keeps both when it saves the workout, so the start comes back here',back&&{startedAt:back.startedAt,begunAt:back.begunAt});
  const old=JSON.parse(await begin('baselines/r97.html')).draft;
  const P=await open('index.html',{browser,state:{...JSON.parse(await begin('baselines/r97.html')),draft:old},clock:'2026-11-11T10:30:00',realStarter:true});
  const line=await P.page.evaluate(()=>{const L=window.__ironlog;L.ui.tab='today';L.render();const m=document.querySelector('#view .ph .meta');return {meta:m?m.innerText.trim():null,begunAt:L.state.draft.begunAt};});await P.ctx.close();
  ok(old&&old.begunAt===undefined&&/^Started 10:00 AM/.test(line.meta||'')&&line.begunAt===undefined,'a workout begun on 2.51 reads here as begun when it was opened, and is given no start of its own',{old:old&&old.begunAt,line});
}
// A lift's unit and the scale's (2.66, 390's Release B): a save from 2.65 has neither, and loads here with neither, its saved
// record byte for byte (so its sync hash is unchanged); one carrying them keeps each valid one and drops a value no build writes.
{
  const P=await open('baselines/r111.html',{browser,clock:'2026-11-14T10:00:00'});
  await P.page.evaluate(()=>{const L=window.__ironlog;L.state.settings.onboarded=true;L.makeDemo();L.state.draft=null;L.saveNow();});
  await P.page.waitForTimeout(300);
  const raw=await P.page.evaluate(()=>__stored());await P.ctx.close();
  const N=await open('index.html',{browser,state:JSON.parse(raw),clock:'2026-11-14T10:00:00'});
  const r=await N.page.evaluate(()=>{const L=window.__ironlog;L.saveNow();const saved=JSON.parse(__stored());return {units:saved.exercises.filter(e=>'unit' in e).length,bw:'bwUnit' in saved.settings,ex:JSON.stringify(saved.exercises),set:JSON.stringify(saved.settings)};});
  const o=JSON.parse(raw);
  ok(r.units===0&&!r.bw&&r.ex===JSON.stringify(o.exercises)&&r.set===JSON.stringify(o.settings),'r111: saved again here, no lift or scale given a unit, exercises and settings byte for byte',{units:r.units,bw:r.bw});
  await N.ctx.close();
  const S=JSON.parse(raw);
  S.exercises=S.exercises.map(e=>e.id==='bench'?{...e,unit:'kg'}:e.id==='dbCurl'?{...e,unit:'stone'}:e);S.settings.bwUnit='kg';
  const M=await open('index.html',{browser,state:S,clock:'2026-11-14T10:00:00'});
  const k=await M.page.evaluate(()=>{const L=window.__ironlog;L.saveNow();const saved=JSON.parse(__stored());const ex=id=>saved.exercises.find(e=>e.id===id);return {bench:ex('bench').unit,curl:'unit' in ex('dbCurl'),bw:saved.settings.bwUnit};});
  ok(k.bench==='kg'&&!k.curl&&k.bw==='kg','a lift marked kg and the scale in kg are kept, saved again; a unit no build writes is dropped',k);
  ok(!M.errors.length&&!N.errors.length,'no console errors with units set',[...M.errors,...N.errors]);
  await M.ctx.close();
}
// The style (2.77.1, Sunset Coast): a save from 2.77 has none, and loads here with its settings byte for byte (so its sync
// hash is unchanged); one with Sunset Coast keeps it, saved again, and so is a style a newer build added, with Standard drawn (2.97).
{
  const P=await open('baselines/r123.html',{browser,clock:'2026-11-21T10:00:00'});
  await P.page.evaluate(()=>{const L=window.__ironlog;L.state.settings.onboarded=true;L.state.settings.accent='blue';L.makeDemo();L.state.draft=null;L.saveNow();});
  await P.page.waitForTimeout(300);
  const raw=await P.page.evaluate(()=>__stored());await P.ctx.close();
  const N=await open('index.html',{browser,state:JSON.parse(raw),clock:'2026-11-21T10:00:00'});
  const r=await N.page.evaluate(()=>{const L=window.__ironlog;L.saveNow();const saved=JSON.parse(__stored());return {style:'style' in saved.settings,set:JSON.stringify(saved.settings),page:document.documentElement.dataset.style||null};});
  const o=JSON.parse(raw);
  ok(!r.style&&!r.page&&r.set===JSON.stringify(o.settings),'r123: saved again here, no style given, Standard drawn, settings byte for byte',{style:r.style,page:r.page});
  await N.ctx.close();
  for(const [v,want] of [['sunset','sunset'],['neon',null]]){
    const S=JSON.parse(raw);S.settings.style=v;
    const M=await open('index.html',{browser,state:S,clock:'2026-11-21T10:00:00'});
    const k=await M.page.evaluate(()=>{const L=window.__ironlog;L.saveNow();const saved=JSON.parse(__stored());return {style:saved.settings.style||null,accent:saved.settings.accent||null,page:document.documentElement.dataset.style||null};});
    ok(k.style===v&&k.page===want&&k.accent==='blue',want?'Sunset Coast is kept, saved again, and drawn; the accent stays stored under it':'a style a newer build added is kept, saved again, Standard drawn, the accent kept',k);
    ok(!M.errors.length,`no console errors with the style ${v}`,M.errors);
    await M.ctx.close();
  }
}
// Take a Break (2.83, NEW-283): a save from 2.81 (r130) with a rest week, a deload week and an injury loads here with its
// settings and injuries byte for byte (no breaks, ease or ask added, so their sync hashes are unchanged), its two marks read
// as a rest week and a deload week; one carrying breaks, areas eased back in, the plans weeks ended with and an injury's
// ask keeps each valid one, sorted and named by its own fields, and drops what no build writes; and 2.81 and 2.82 keep
// every one of them when they save (lists they do not know, kept where they came), so a phone a build behind loses nothing.
{
  const P=await open('baselines/r130.html',{browser,clock:'2026-12-02T10:00:00'});
  await P.page.evaluate(()=>{const L=window.__ironlog;L.state.settings.onboarded=true;L.makeDemo();L.state.draft=null;L.state.settings.restWeeks=['2026-11-16'];L.state.deloadWeek='2026-11-30';L.state.injuries=[{id:'i1',m:'j_knee',note:'',date:'2026-11-28'}];L.saveNow();});
  await P.page.waitForTimeout(300);
  const raw=await P.page.evaluate(()=>__stored());await P.ctx.close();
  const o=JSON.parse(raw);
  const N=await open('index.html',{browser,state:JSON.parse(raw),clock:'2026-12-02T10:00:00'});
  const r=await N.page.evaluate(()=>{const L=window.__ironlog;L.saveNow();const saved=JSON.parse(__stored());return {set:saved.settings,inj:JSON.stringify(saved.injuries),breaks:saved.breaks,dw:saved.deloadWeek,spans:L.spans().map(x=>`${x.k} ${x.from} ${x.to}`).sort(),rest:L.restDay('2026-11-18'),deload:L.deloadToday()};});
  const setWas={...o.settings};delete setWas.restWeeks;
  ok(JSON.stringify(r.set)===JSON.stringify(setWas)&&r.inj===JSON.stringify(o.injuries)&&JSON.stringify(r.breaks)===JSON.stringify([{id:'2026-11-16',k:'rest',from:'2026-11-16',to:'2026-11-22'},{id:'2026-11-30',k:'deload',from:'2026-11-30',to:'2026-12-06'}])&&r.dw===null&&JSON.stringify(r.spans)===JSON.stringify(['deload 2026-11-30 2026-12-06','rest 2026-11-16 2026-11-22'])&&r.rest&&r.deload,'r130: saved again here, its rest week and deload week are the log\'s own breaks (a rest week and this week\'s deload), kept nowhere else; every other setting and the injuries byte for byte',{set:r.set,breaks:r.breaks,dw:r.dw,spans:r.spans,rest:r.rest,deload:r.deload});
  ok(!N.errors.length,'no console errors loading 2.81\'s marks',N.errors);
  await N.ctx.close();
  // This case is breaks the log holds as records; the older build's marks above are read in separately.
  const S=JSON.parse(raw);delete S.settings.restWeeks;S.deloadWeek=null;
  S.breaks=[{k:'rest',from:'2026-12-14',to:'2026-12-20'},{k:'deload',from:'2026-12-03',to:'2026-12-03'},{k:'skip',on:'2026-12-01',r:S.activeRoutineId,day:'dX',t:1764590000000},{k:'skip',on:'2026-12-01',r:S.activeRoutineId,day:'dY'},{k:'rest',from:'2026-12-10',to:'2026-12-08'},{k:'nap',from:'2026-12-04',to:'2026-12-04'},{k:'skip',on:'2026-12-02',r:S.activeRoutineId},'x',null];
  S.ease=[{id:'j_knee',on:'2026-12-01'},{id:'nose',on:'2026-12-01'},{id:'chest',on:'soon'}];
  S.weekPlans=[{id:'2026-11-30',r:S.activeRoutineId,n:3},{id:'2026-12-06',r:S.activeRoutineId,n:2},{id:'Dec 1',r:S.activeRoutineId,n:3}];
  S.injuries=[{id:'i1',m:'j_knee',note:'',date:'2026-11-28',ask:'2026-12-05'},{id:'i2',m:'chest',note:'',date:'2026-11-29',ask:'soon'}];
  const M=await open('index.html',{browser,state:S,clock:'2026-12-02T10:00:00'});
  const k=await M.page.evaluate(()=>{const L=window.__ironlog;L.saveNow();const saved=JSON.parse(__stored());return {breaks:saved.breaks,ease:saved.ease,plans:saved.weekPlans,inj:saved.injuries,raw:__stored()};});
  const wantBreaks=[{id:`2026-12-01:${S.activeRoutineId}:dX:1`,k:'skip',on:'2026-12-01',r:S.activeRoutineId,day:'dX',t:1764590000000},{id:'2026-12-03',k:'deload',from:'2026-12-03',to:'2026-12-03'},{id:'2026-12-14',k:'rest',from:'2026-12-14',to:'2026-12-20'}];
  const wantPlans=[{id:'2026-11-30',r:S.activeRoutineId,n:3},{id:'2026-12-06',r:S.activeRoutineId,n:2}];
  ok(JSON.stringify(k.breaks)===JSON.stringify(wantBreaks),'breaks: each valid span and skip kept in date order; a span ending before it starts, a kind no build writes, a skip with no day or no time and what is no record dropped',k.breaks);
  ok(JSON.stringify(k.ease)===JSON.stringify([{id:'j_knee',on:'2026-12-01'}]),'eased areas: a joint with a date kept; an area or date no build writes dropped',k.ease);
  ok(JSON.stringify(k.plans)===JSON.stringify(wantPlans),'the plans weeks ended with: kept on the first day of the week as it then began, any weekday (2.84), one with no date dropped',k.plans);
  ok(k.inj[0].ask==='2026-12-05'&&!('ask' in k.inj[1])&&k.inj.length===2,'an injury\'s ask kept as a date, one that is no date dropped and the injury kept',k.inj);
  ok(!M.errors.length,'no console errors with breaks stored',M.errors);
  await M.ctx.close();
  for (const [base,name] of [['baselines/r130.html','2.81'],['baselines/r131.html','2.82']]) {
    const O=await open(base,{browser,state:JSON.parse(k.raw),clock:'2026-12-02T11:00:00'});
    const b=await O.page.evaluate(()=>{const L=window.__ironlog;L.state.settings.unit=L.state.settings.unit;L.saveNow();const saved=JSON.parse(__stored());return {breaks:saved.breaks,ease:saved.ease,plans:saved.weekPlans,ask:saved.injuries[0].ask};});
    ok(JSON.stringify(b.breaks)===JSON.stringify(wantBreaks)&&JSON.stringify(b.ease)===JSON.stringify([{id:'j_knee',on:'2026-12-01'}])&&JSON.stringify(b.plans)===JSON.stringify(wantPlans)&&b.ask==='2026-12-05',`${name} opening that log keeps the breaks, the eased area, the week's plan and the ask when it saves`,b);
    await O.ctx.close();
  }
}

// The machine a session's lift was done on (2.67, 390 C): a save from 2.66 has none, and loads here with its sessions byte
// for byte (so their sync hashes are unchanged); one naming machines keeps each valid name, here and on 2.66 (which keeps a
// field it does not know, in its place), and drops one that is no name.
{
  const P=await open('baselines/r112.html',{browser,clock:'2026-11-14T10:00:00'});
  await P.page.evaluate(()=>{const L=window.__ironlog;L.state.settings.onboarded=true;L.makeDemo();L.state.draft=null;L.saveNow();});
  await P.page.waitForTimeout(300);
  const raw=await P.page.evaluate(()=>__stored());await P.ctx.close();
  const N=await open('index.html',{browser,state:JSON.parse(raw),clock:'2026-11-14T10:00:00'});
  const r=await N.page.evaluate(()=>{const L=window.__ironlog;L.saveNow();const saved=JSON.parse(__stored());return {mc:saved.sessions.reduce((a,s)=>a+s.ex.filter(b=>'mc' in b).length,0),ss:JSON.stringify(saved.sessions)};});
  const o=JSON.parse(raw);
  ok(r.mc===0&&r.ss===JSON.stringify(o.sessions),'r112: saved again here, no session given a machine, sessions byte for byte',{mc:r.mc});
  await N.ctx.close();
  const S=JSON.parse(raw);
  const s0=S.sessions[0],s1=S.sessions[1];
  s0.ex[0]={...s0.ex[0],mc:'0'};s1.ex[0]={...s1.ex[0],mc:{bad:1}};
  const M=await open('index.html',{browser,state:S,clock:'2026-11-14T10:00:00'});
  const k=await M.page.evaluate(([a,b])=>{const L=window.__ironlog;L.saveNow();const saved=JSON.parse(__stored());const f=id=>saved.sessions.find(s=>s.id===id).ex[0];return {a:f(a).mc,b:'mc' in f(b),keys:Object.keys(f(a))};},[s0.id,s1.id]);
  ok(k.a==='0'&&!k.b,'a machine named on a session is kept, saved again; one that is no name is dropped',k);
  const O=await open('baselines/r112.html',{browser,state:S,clock:'2026-11-14T10:00:00'});
  const old=await O.page.evaluate(a=>{const L=window.__ironlog;L.saveNow();const saved=JSON.parse(__stored());const e=saved.sessions.find(s=>s.id===a).ex[0];return {mc:e.mc,keys:Object.keys(e)};},s0.id);
  ok(old.mc==='0'&&JSON.stringify(old.keys)===JSON.stringify(k.keys),'2.66 keeps a session\'s machine when it saves, in the same place as here',{old,here:k.keys});
  ok(!M.errors.length&&!N.errors.length&&!O.errors.length,'no console errors with machines named',[...M.errors,...N.errors,...O.errors]);
  await M.ctx.close();await O.ctx.close();
}
// A lift's machines by name (2.70, NEW-168): a save from 2.69 names none, and loads here with its exercises byte for byte
// (their sync hashes unchanged); one naming machines keeps each name, trimmed, with its machine's key, and drops a name
// that is empty or no text, and a key no machine could have, as other names cutting one past 40 characters; 2.69 keeps the names, a field it does not know,
// in their place.
{
  const P=await open('baselines/r115.html',{browser,clock:'2026-11-15T10:00:00'});
  await P.page.evaluate(()=>{const L=window.__ironlog;L.state.settings.onboarded=true;L.makeDemo();L.state.draft=null;L.saveNow();});
  await P.page.waitForTimeout(300);
  const raw=await P.page.evaluate(()=>__stored());await P.ctx.close();
  const N=await open('index.html',{browser,state:JSON.parse(raw),clock:'2026-11-15T10:00:00'});
  const r=await N.page.evaluate(()=>{const L=window.__ironlog;L.saveNow();const saved=JSON.parse(__stored());return {named:saved.exercises.filter(e=>'machines' in e).length,ex:JSON.stringify(saved.exercises)};});
  const o=JSON.parse(raw);
  ok(r.named===0&&r.ex===JSON.stringify(o.exercises),'r115: saved again here, no lift given machine names, exercises byte for byte',{named:r.named});
  await N.ctx.close();
  const S=JSON.parse(raw);
  const long='x'.repeat(41);
  S.exercises=S.exercises.map(e=>e.id==='machPress'?{...e,machines:{'0':'  Hammer   Strength ',s123:'Newtech','':'Nameless key',bad:7,blank:'  ',big:long}}:e.id==='legPress'?{...e,machines:'Booty Builder'}:e);
  const M=await open('index.html',{browser,state:S,clock:'2026-11-15T10:00:00'});
  const k=await M.page.evaluate(()=>{const L=window.__ironlog;L.saveNow();const saved=JSON.parse(__stored());const ex=id=>saved.exercises.find(e=>e.id===id);return {press:ex('machPress').machines,leg:'machines' in ex('legPress'),keys:Object.keys(ex('machPress'))};});
  ok(JSON.stringify(k.press)===JSON.stringify({'0':'Hammer Strength',s123:'Newtech',big:'x'.repeat(40)})&&!k.leg,'a lift\'s machine names are kept, each in one line, a long one cut to 40 as other names are, saved again; an empty or non-text name, an empty key and names that are no list are dropped',k);
  const O=await open('baselines/r115.html',{browser,state:S,clock:'2026-11-15T10:00:00'});
  const old=await O.page.evaluate(()=>{const L=window.__ironlog;L.saveNow();const saved=JSON.parse(__stored());const e=saved.exercises.find(x=>x.id==='machPress');return {has:'machines' in e,keys:Object.keys(e)};});
  ok(old.has&&JSON.stringify(old.keys)===JSON.stringify(k.keys),'2.69 keeps a lift\'s machine names when it saves, in the same place as here',{old,here:k.keys});
  ok(!M.errors.length&&!N.errors.length&&!O.errors.length,'no console errors with machines named by name',[...M.errors,...N.errors,...O.errors]);
  await M.ctx.close();await O.ctx.close();
}
// A 2.69 save whose sessions name no machine (a first machine, a second begun by a session marked new, and a free
// weight marked new at another gym) loads and saves here as it was, every session byte for byte, each lift read on the
// machines 2.69 read it on; 2.69 opens the log saved here on the same machines.
{
  const READ=()=>{const by=window.__ironlog.IDX().byEx;const read={};for(const id of ['machPress','legPress','latPulldown','bench'])read[id]=(by[id]||[]).map(x=>[x.sid,x.mk]);return read;};
  const P=await open('baselines/r115.html',{browser,clock:'2026-11-15T10:00:00'});
  const base=await P.page.evaluate(READ=>{const L=window.__ironlog;L.state.settings.onboarded=true;const LB=0.45359237;const mk=(id,date,blocks)=>({id,date,dayIdx:0,dayId:null,dayName:'Session',routineId:'',notes:'',free:true,ex:blocks.map(([exId,w,more])=>({exId,rr:[8,12],sets:[11,11,10].map(r=>({w:w*LB,r,rir:2,done:true})),...(more||{})}))});
    L.state.sessions=[mk('a1','2026-10-03',[['machPress',200],['bench',185]]),mk('a2','2026-10-10',[['machPress',205],['legPress',300]]),mk('a3','2026-10-17',[['machPress',120,{nw:true}],['bench',165,{nw:true}]]),mk('a4','2026-10-24',[['machPress',125],['legPress',310],['bench',170]]),mk('a5','2026-10-31',[['machPress',130],['latPulldown',140]])];
    L.state=L.normalize(L.state);L.invalidate();L.saveNow();return {raw:__stored(),read:new Function('return ('+READ+')')()()};},READ.toString());
  await P.ctx.close();
  const N=await open('index.html',{browser,state:JSON.parse(base.raw),clock:'2026-11-15T10:00:00'});
  const here=await N.page.evaluate(READ=>{const L=window.__ironlog;L.saveNow();return {saved:JSON.parse(__stored()),read:new Function('return ('+READ+')')()()};},READ.toString());
  const o=JSON.parse(base.raw);
  const brief=xs=>xs.map(q=>q.id+' '+q.ex.map(b=>b.exId+':'+(b.mc||'-')).join(' '));
  ok(JSON.stringify(here.saved.sessions)===JSON.stringify(o.sessions),'a 2.69 save loads and saves here as it was, every session byte for byte, none given a machine',{here:brief(here.saved.sessions),r115:brief(o.sessions)});
  ok(JSON.stringify(here.read)===JSON.stringify(base.read),'and reads every lift on the machines 2.69 read it on',{here:here.read,r115:base.read});
  ok(JSON.stringify(here.saved.exercises)===JSON.stringify(o.exercises)&&JSON.stringify(here.saved.settings)===JSON.stringify(o.settings),'its exercises and settings byte for byte');
  await N.ctx.close();
  const O=await open('baselines/r115.html',{browser,state:here.saved,clock:'2026-11-15T10:00:00'});
  const back=await O.page.evaluate(READ=>{const L=window.__ironlog;L.saveNow();return {read:new Function('return ('+READ+')')()(),sessions:JSON.parse(__stored()).sessions};},READ.toString());
  ok(JSON.stringify(back.read)===JSON.stringify(base.read)&&JSON.stringify(back.sessions)===JSON.stringify(here.saved.sessions),'2.69 opens the log saved here on the same machines and saves its sessions as they are',{back:back.read});
  ok(!N.errors.length&&!O.errors.length,'no console errors reading machines in a 2.69 log',[...N.errors,...O.errors]);
  await O.ctx.close();
}
// Every load's unit (2.73): a save from 2.72 holds each load in kilograms alone, its unit read back from the number at
// every read. Opened here, each set and each number set on a lift (its step, heaviest load, goal and bar) and the bar in
// settings has the unit its number lies on the 0.05 steps of, last among its fields; saved, a unit its number gives is
// left out (merge.ts storedJson), so the save is the one 2.72 made, byte for byte, and nothing is sent again. A unit
// its number does not give (a load typed as 61.37 kg, on neither unit's steps) is saved, and 2.72 keeps it in its
// place. Every load stays as it was, and so does every number read from the log: the PRs, All-time bests, the weekly
// sets and History's sets.
{
  const SEED=LB=>{const L=window.__ironlog;const S=L.state;S.settings.onboarded=true;S.settings.unit='lb';L.makeDemo();S.draft=null;
    // A bench marked kg in the lb app, with sets typed in kg and one in lb, one on neither unit's steps with its unit, and a dumbbell lift with its own numbers.
    const set=(w,r,more)=>({w,r,rir:2,warm:false,drop:false,...(more||{})});
    const day=(id,date,ex)=>({id,date,dayIdx:0,dayName:'Mine',routineId:'',free:true,notes:'',ex});
    S.sessions.push(day('k1','2026-09-15',[{exId:'bench',rr:[6,10],sets:[set(100,8),set(100,8),set(102.5,6)]},{exId:'dbCurl',rr:[8,12],sets:[set(25*LB,12),set(27.5*LB,10)]}]),
      day('k2','2026-09-22',[{exId:'bench',rr:[6,10],sets:[set(102.5,8),set(225*LB,5),set(61.37,8,{u:'kg'})]},{exId:'dbCurl',rr:[8,12],sets:[set(30*LB,10)]}]));
    const e=id=>S.exercises.find(x=>x.id===id);
    Object.assign(e('bench'),{unit:'kg',inc:2.5,maxLoad:180,goal:{w:120,r:5},barKg:15});
    Object.assign(e('dbCurl'),{inc:5*LB,maxLoad:60*LB,goal:{w:40*LB,r:8}});
    S.settings.barKg=45*LB;
    L.state=L.normalize(S);L.invalidate();L.saveNow();};
  const P=await open('baselines/r118.html',{browser,clock:'2026-09-26T10:00:00'});
  await P.page.evaluate(SEED,LBK);await P.page.waitForTimeout(300);
  const was=await P.page.evaluate(READ);
  const raw=await P.page.evaluate(()=>__stored());await P.ctx.close();
  const N=await open('index.html',{browser,state:JSON.parse(raw),clock:'2026-09-26T10:00:00'});
  const now=await N.page.evaluate(READ);
  const mem=await N.page.evaluate(()=>{const S=window.__ironlog.state;return {sessions:S.sessions.filter(x=>/^k/.test(x.id)).map(x=>({id:x.id,u:x.ex.map(b=>b.sets.map(q=>q.u||null)),last:x.ex.map(b=>b.sets.map(q=>Object.keys(q).pop()))})),ex:['bench','dbCurl'].map(id=>{const e=S.exercises.find(x=>x.id===id);return {u:[e.incU||null,e.maxLoadU||null,e.goalU||null,e.barU||null],last:Object.keys(e).slice(-16).join()};}),bar:S.settings.barU||null};});
  const saved=await N.page.evaluate(()=>{const L=window.__ironlog;L.saveNow();return __stored();});
  const o=JSON.parse(raw);
  const k=id=>mem.sessions.find(x=>x.id===id);
  ok(JSON.stringify(k('k1').u)==='[["kg","kg","kg"],["lb","lb"]]'&&JSON.stringify(k('k2').u)==='[["kg","lb","kg"],["lb"]]'&&k('k2').last.flat().every(x=>x==='u'),'r118: opened here, each set has the unit its load lies on (100 and 102.5 in kg, 225 lb in lb on the same bench, the curls in lb) and 61.37 its own kg, last among its fields',mem.sessions);
  ok(JSON.stringify(mem.ex[0].u)==='["kg","kg","kg","kg"]'&&JSON.stringify(mem.ex[1].u)==='["lb","lb","lb",null]'&&mem.ex[0].last==='incU,maxLoadU,barU,goalU,machineU,equipOwn,machineSet,machineKind,of,from,hold,machineIs,pmax,pmaxU,pmaxOn,pmaxBy'&&mem.bar==='lb','r118: a lift\'s step, heaviest load, goal and bar each have the unit its number lies on, last among the lift\'s fields but its machines\' units (2.74), the lifter\'s pick of a refiled lift\'s equipment (2.75), its machines\' setups (2.78.2), their stack or plates (2.80), a variation\'s lift (2.95) and its plan max (2.98); the bar in settings too',mem);
  // From 2.85 the phone keeps the log as its documents (logstore.ts), each the text the account's document is: compared document by document.
  const docs=await N.page.evaluate(([raw,saved])=>{const L=window.__ironlog;const of=t=>{const c=L.chunksOf(JSON.parse(t));return Object.fromEntries(Object.keys(c).sort().map(id=>[id,L.storedJson(c[id])]));};const a=of(raw),b=of(saved);return {same:JSON.stringify(a)===JSON.stringify(b),ids:Object.keys(a).filter(id=>a[id]!==b[id])};},[raw,saved]);
  ok(docs.same,'r118: saved again here, every document of the log is 2.72\'s save byte for byte: each unit its number gives left out, the one it does not give (61.37 kg) kept, nothing to send again',docs);
  ok(JSON.parse(saved).sessions.find(x=>x.id==='k2').ex[0].sets[2].u==='kg','r118: the unit a number does not give is in the save',{});
  ok(JSON.stringify(now.w)===JSON.stringify(was.w),'r118: every load read here is the load 2.72 read',{});
  ok(JSON.stringify(now.prs)===JSON.stringify(was.prs),'r118: the PRs are on the lifts and workouts 2.72 read them on',{now:now.prs.length,was:was.prs.length});
  ok(JSON.stringify(now.bests)===JSON.stringify(was.bests),'r118: All-Time Bests are 2.72\'s, every heaviest set and rep record',{now:now.bests.bench,was:was.bests.bench});
  ok(JSON.stringify(now.rolling)===JSON.stringify(was.rolling),'r118: the weekly sets are 2.72\'s',{now:now.rolling,was:was.rolling});
  const rules=await N.page.evaluate(RULES);
  ok(!rules.bad.length&&rules.next>10,'r118: every estimate and next target follows from the sets as saved',rules);
  ok(JSON.stringify(now.history)===JSON.stringify(was.history),'r118: History shows every number 2.72 showed, set for set',{now:now.history.slice(0,60),was:was.history.slice(0,60)});
  await N.ctx.close();
  // A log made here with a set typed off every unit's steps (61.37 kg on a bench in lb), opened on 2.72 and saved
  // there: the unit is kept in its place, and back here it reads as typed.
  const M=await open('index.html',{browser,state:JSON.parse(raw),clock:'2026-09-26T10:00:00'});
  const made=await M.page.evaluate(()=>{const L=window.__ironlog;L.act(()=>{const s=L.state.sessions.find(x=>x.id==='k1');s.ex[0].sets.push({w:61.37,r:6,rir:2,warm:false,drop:false,u:'kg'});});L.saveNow();return __stored();});
  await M.ctx.close();
  const O=await open('baselines/r118.html',{browser,state:JSON.parse(made),clock:'2026-09-26T10:00:00'});
  const back=await O.page.evaluate(()=>{const L=window.__ironlog;L.state.settings.userName='Phone two';L.saveNow();return JSON.parse(__stored());});
  await O.ctx.close();
  const madeS=JSON.parse(made).sessions;
  ok(JSON.stringify(back.sessions)===JSON.stringify(madeS)&&back.sessions.find(x=>x.id==='k1').ex[0].sets[3].u==='kg','2.72 keeps the unit a number does not give when it saves, in its place: every session byte for byte',{});
  const B=await open('index.html',{browser,state:back,clock:'2026-09-26T10:00:00'});
  const again=await B.page.evaluate(()=>{const L=window.__ironlog;L.saveNow();const s=L.state.sessions.find(x=>x.id==='k1');return {saved:JSON.parse(__stored()),line:L.setStr(L.EX('bench'),s.ex[0].sets[3])};});
  ok(JSON.stringify(again.saved.sessions)===JSON.stringify(back.sessions)&&JSON.stringify(again.saved.exercises)===JSON.stringify(back.exercises)&&/^61\.4\skg×6/.test(again.line),
    'and back here the log saves as 2.72 left it, and 61.37 reads in kg, as typed (to a tenth: on no unit\'s steps)',{line:again.line});
  ok(!N.errors.length&&!M.errors.length&&!O.errors.length&&!B.errors.length,'no console errors reading a save from 2.72 with its units',[...N.errors,...M.errors,...O.errors,...B.errors]);
  await B.ctx.close();
}
// A weekly target typed before r58 (2.73, the full review's L01-5): stored as its numbers alone, it is the lifter's when it
// differs from the usual range, as every build read it, at every read, whatever muscles are made a priority since. Nothing is
// written for it. A number typed on one of the four muscles counted only, which never was a target, still is not one.
{
  const P=await open('baselines/r57.html',{browser,clock:'2026-10-24T10:00:00'});
  await P.page.evaluate(()=>{const L=window.__ironlog;const S=L.state;S.settings.onboarded=true;S.settings.bands.forearms=[2,12];S.settings.bands.serratus=[3,6];L.saveNow();});
  const raw=await P.page.evaluate(()=>__stored());await P.ctx.close();
  const N=await open('index.html',{browser,state:JSON.parse(raw),clock:'2026-10-24T10:00:00'});
  const r=await N.page.evaluate(()=>{const L=window.__ironlog;const S=L.state;const before={forearms:L.ownTarget('forearms'),serratus:L.ownTarget('serratus')};
    S.settings.profile={...(S.settings.profile||{}),focus:['traps']};L.invalidate();
    return {before,after:L.targetNow('forearms'),band:S.settings.bands.forearms.join('-')};});
  ok(r.before.forearms&&!r.before.serratus,'r57: forearms typed as 2 to 12 is the lifter\'s target; serratus typed as 3 to 6, which never counted, is not',r);
  ok(r.band==='2-12'&&r.after&&r.after.by==='own'&&r.after.lo===2,'r57: with a priority muscle set, the one typed still counts as the lifter\'s',r);
  const raw2=await N.page.evaluate(()=>{const L=window.__ironlog;delete L.state.settings.profile;L.invalidate();L.saveNow();return __stored();});await N.ctx.close();
  const B=await open('index.html',{browser,state:JSON.parse(raw2),clock:'2026-10-24T10:00:00'});
  const b=await B.page.evaluate(()=>{const L=window.__ironlog;return {own:L.ownTarget('forearms'),saved:__stored()};});
  ok(b.own&&b.saved===raw2,'opened again, nothing moves, and the target is still theirs',{own:b.own,same:b.saved===raw2});
  ok(!N.errors.length&&!B.errors.length,'no console errors reading a target typed before r58',[...N.errors,...B.errors]);
  await B.ctx.close();
}
// The Preacher Curl refiled with the barbells (2.75, V's decision 4 of 2026-11-17, the full review's L01-6): done on an
// EZ bar more often than on a machine. A save from 2.74 holds the library's old equipment (machine) on the lift: opened
// here it reads as a barbell lift, so it has no Machine sheet, and its sessions stay as saved; one the lifter refiled
// in the exercise editor (dumbbells) stays as set. Saved again, the log is 2.74's byte for byte (merge.ts savedAs:
// the refile rewrites no log, so it never clashes with an edit an older phone made, the review's REV27-1).
{
  const SEED=({LB,equip})=>{const L=window.__ironlog;const S=L.state;S.settings.onboarded=true;S.settings.unit='lb';
    const day=(id,date,w)=>({id,date,dayIdx:0,dayName:'Arms',routineId:'',free:true,notes:'',ex:[{exId:'preacher',rr:[8,12],sets:[10,10,9].map(r=>({w:w*LB,r,rir:2,warm:false,drop:false}))}]});
    S.sessions.push(day('pc1','2026-09-15',60),day('pc2','2026-09-22',65));
    if(equip)S.exercises.find(x=>x.id==='preacher').equip=equip;
    L.state=L.normalize(S);L.invalidate();L.saveNow();};
  for(const equip of [null,'dumbbell']){
    const P=await open('baselines/r120.html',{browser,clock:'2026-09-26T10:00:00'});
    await P.page.evaluate(SEED,{LB:LBK,equip});await P.page.waitForTimeout(300);
    const raw=await P.page.evaluate(()=>__stored());await P.ctx.close();
    const o=JSON.parse(raw);
    const N=await open('index.html',{browser,state:o,clock:'2026-09-26T10:00:00'});
    const got=await N.page.evaluate(()=>{const L=window.__ironlog;const e=L.state.exercises.find(x=>x.id==='preacher');L.saveNow();const saved=JSON.parse(__stored());
      return {equip:e.equip,saved,ids:L.state.sessions.filter(x=>/^pc/.test(x.id)).map(x=>x.id).join()};});
    const before=o.exercises.find(x=>x.id==='preacher'),after=got.saved.exercises.find(x=>x.id==='preacher');
    const rest=a=>JSON.stringify({...a,exercises:a.exercises.filter(x=>x.id!=='preacher')});
    const want=equip||'barbell';
    ok(got.equip===want&&JSON.stringify(after)===JSON.stringify(before),`r120 (${equip?'set to dumbbells by the lifter':'as the library gave it'}): the Preacher Curl reads on ${want} here, and is saved as 2.74 saved it`,{equip:got.equip,before,after});
    ok(got.ids==='pc1,pc2'&&JSON.stringify(got.saved.sessions)===JSON.stringify(o.sessions)&&rest(got.saved)===rest(o),`r120 (${equip||'library'}): every session, and everything else in the log, saved as 2.74 saved it`,{});
    const M=await open('index.html',{browser,state:got.saved,clock:'2026-09-26T10:00:00'});
    const again=await M.page.evaluate(()=>{const L=window.__ironlog;L.saveNow();return __stored();});
    ok(again===JSON.stringify(got.saved)||JSON.stringify(JSON.parse(again))===JSON.stringify(got.saved),`r120 (${equip||'library'}): opened again, nothing moves`,{});
    ok(!N.errors.length&&!M.errors.length,'no console errors reading the refiled Preacher Curl',[...N.errors,...M.errors]);
    await N.ctx.close();await M.ctx.close();
  }
}
// The refiled Preacher Curl's machines (the review's REV27-5 and REV27-6). A lifter on 2.74 who did it on two machines
// (the first at 80 lb, a second begun Oct 27 at 50 lb, back on the first since Nov 3): after the update a workout on
// the first machine, and an edit of the Nov 3 session, are saved on the first machine, so nothing is read on the second
// and 80 x 10 again is no PR. Machine picked for it in the exercise editor stays picked when the app is opened again.
{
  const SEED=({LB})=>{const L=window.__ironlog;const S=L.state;S.settings.onboarded=true;S.settings.unit='lb';S.settings.autoDone=false;S.settings.rirMode='off';
    const mk=(id,date,lb,reps,more)=>({id,date,dayIdx:0,dayName:'Arms',routineId:'',free:true,notes:'',ex:[{exId:'preacher',rr:[8,12],sets:[reps,reps,reps].map(r=>({w:lb*LB,r,rir:2,warm:false,drop:false})),...more}]});
    S.sessions.push(mk('pm1','2026-10-20',80,10,{mc:'0'}),mk('pm2','2026-10-23',80,10,{mc:'0'}),mk('pm3','2026-10-27',50,12,{nw:true,mc:'pm3'}),
      mk('pm4','2026-10-30',50,12,{mc:'pm3'}),mk('pm5','2026-11-03',80,10,{mc:'0'}),mk('pm6','2026-11-06',80,10,{mc:'0'}));
    L.state=L.normalize(S);L.invalidate();L.saveNow();};
  const P=await open('baselines/r120.html',{browser,clock:'2026-11-10T10:00:00'});
  await P.page.evaluate(SEED,{LB:LBK});await P.page.waitForTimeout(300);
  const o=JSON.parse(await P.page.evaluate(()=>__stored()));await P.ctx.close();
  const READ_PC=()=>{const L=window.__ironlog;const I=L.IDX();
    return {equip:L.EX('preacher').equip,on:(I.byEx.preacher||[]).map(x=>x.sid+':'+x.mk).join(' '),
      named:L.state.sessions.filter(s=>s.ex.some(b=>b.exId==='preacher')).map(s=>s.id+':'+(s.ex[0].mc||'-')).join(' '),
      prs:I.prs.filter(p=>p.exId==='preacher').map(p=>p.sid+' '+p.type).join()};};
  const closeAll=async page=>{for(let k=0;k<8;k++){const m=await page.evaluate(()=>{const m=window.__ironlog.ui.modal;return m?m.kind:null;});if(!m)break;
    // 3.0: "Complete Workout" with sets left opens its one sheet, where "Save N Sets" saves the sets done.
    if(m==='confirm')await page.click('#modal [data-act="mOk"]');else if(m==='finish')await page.click('#modal [data-act="finSave"]');else await page.evaluate(()=>window.__ironlog.ACT.mClose());await page.waitForTimeout(250);}};
  // A workout on the first machine: the Preacher Curl added to a blank session, 80 lb x 10 ticked once, Finish.
  const N=await open('index.html',{browser,state:o,clock:'2026-11-10T10:00:00'});
  const was=await N.page.evaluate(READ_PC);
  await N.page.evaluate(()=>window.__ironlog.ACT.startFree({dataset:{}}));await N.page.waitForTimeout(300);
  await N.page.evaluate(()=>{const L=window.__ironlog;if(L.ui.modal)L.ACT.mClose();L.openModal({kind:'picker',mode:'addBlock',title:'Add Exercise to Session',q:'',m:''});});await N.page.waitForTimeout(250);
  await N.page.click('#modal [data-act="pickDo"][data-ex="preacher"]');await N.page.waitForTimeout(350);
  const on=await N.page.evaluate(()=>({shown:window.__ironlog.draftMachine('preacher'),saved:window.__ironlog.machineToSave('preacher')}));
  const f=k=>`#view input[data-f="${k}"][data-b="0"][data-s="0"]`;
  await N.page.fill(f('w'),'80');await N.page.fill(f('r'),'10');await N.page.waitForTimeout(500);
  await N.page.click('#view [data-act="sDone"][data-b="0"][data-s="0"]');await N.page.waitForTimeout(400);
  await N.page.click('#view [data-act="finish"]');await N.page.waitForTimeout(400);await closeAll(N.page);
  const done=await N.page.evaluate(READ_PC);
  const sid=await N.page.evaluate(()=>{const s=window.__ironlog.state.sessions.find(x=>!/^pm/.test(x.id)&&x.ex.some(b=>b.exId==='preacher'));return s?s.id:null;});
  ok(was.equip==='barbell'&&was.on==='pm1:0 pm2:0 pm3:pm3 pm4:pm3 pm5:0 pm6:0','r120 (two machines): the Preacher Curl reads as a barbell lift, its sessions on the machines they name',was);
  ok(on.shown==='0'&&on.saved==='0','r120 (two machines): the workout is on the first machine, and the first machine is the one it is saved on',on);
  ok(!!sid&&done.named.endsWith(sid+':0')&&done.on.endsWith(sid+':0')&&!done.prs.includes(sid),'r120 (two machines): 80 lb x 10 on the first machine is saved and read on it, and is no PR',{sid,done});
  // The Nov 3 session opened from History, one set's reps corrected (10 to 9), saved.
  await N.page.evaluate(()=>{const L=window.__ironlog;L.ui.tab='history';L.ui.histOpen='pm5';L.render();});await N.page.waitForTimeout(250);
  await N.page.click('#view [data-act="histEdit"][data-id="pm5"]');await N.page.waitForTimeout(400);
  const edOn=await N.page.evaluate(()=>window.__ironlog.draftMachine('preacher'));
  await N.page.fill(f('r'),'9');await N.page.waitForTimeout(600);
  await N.page.click('#view [data-act="finish"]');await N.page.waitForTimeout(400);await closeAll(N.page);
  const ed=await N.page.evaluate(()=>{const s=window.__ironlog.state.sessions.find(x=>x.id==='pm5');return {mc:s.ex[0].mc||null,reps:s.ex[0].sets.map(q=>q.r).join()};});
  const edRead=await N.page.evaluate(READ_PC);
  ok(edOn==='0'&&ed.mc==='0'&&ed.reps==='9,10,10'&&edRead.on.includes('pm5:0')&&!edRead.prs.includes('pm5'),'r120 (two machines): the Nov 3 session edited stays on the first machine, and is no PR',{edOn,ed,edRead});
  ok(!N.errors.length,'no console errors on the refiled Preacher Curl\'s machines',N.errors);
  // Machine picked for it in the exercise editor: saved as the lifter's, and read as a machine lift when opened again.
  await N.page.evaluate(()=>{const A=window.__ironlog;A.ACT.exEdit({dataset:{ex:'preacher'}});const sel=document.querySelector('[data-ebind="equip"]');
    sel.value='machine';sel.dispatchEvent(new Event('change',{bubbles:true}));A.ACT.exSave();});await N.page.waitForTimeout(300);
  const picked=await N.page.evaluate(()=>{const L=window.__ironlog;L.saveNow();const st=JSON.parse(__stored());const e=st.exercises.find(x=>x.id==='preacher');
    return {now:L.EX('preacher').equip,saved:e.equip,own:e.equipOwn===true,st};});
  await N.ctx.close();
  const M=await open('index.html',{browser,state:picked.st,clock:'2026-11-10T10:00:00'});
  const back=await M.page.evaluate(()=>window.__ironlog.EX('preacher').equip);
  ok(picked.now==='machine'&&picked.saved==='machine'&&picked.own&&back==='machine','Machine picked for the refiled Preacher Curl in the editor stays picked when the app is opened again',{now:picked.now,saved:picked.saved,own:picked.own,back});
  await M.page.evaluate(()=>{const A=window.__ironlog;A.ACT.exEdit({dataset:{ex:'preacher'}});const sel=document.querySelector('[data-ebind="equip"]');
    sel.value='barbell';sel.dispatchEvent(new Event('change',{bubbles:true}));A.ACT.exSave();});await M.page.waitForTimeout(300);
  const unpicked=await M.page.evaluate(()=>{const L=window.__ironlog;L.saveNow();const e=JSON.parse(__stored()).exercises.find(x=>x.id==='preacher');return {now:L.EX('preacher').equip,saved:e.equip,own:'equipOwn' in e};});
  ok(unpicked.now==='barbell'&&unpicked.saved==='machine'&&!unpicked.own,'Barbell picked back is the library\'s again: saved as 2.74 saves the library\'s, with no mark',unpicked);
  ok(!M.errors.length,'no console errors picking the Preacher Curl\'s equipment',M.errors);
  await M.ctx.close();
}
// Recently deleted keeps the moment each entry was deleted (2.79): a save from 2.78.2, whose entries carry none, loads
// with each entry as it was saved and none added, one day's entries by id; an entry deleted here keeps its moment
// through a save and the app opened again, newest deleted first.
{
  const P=await open('baselines/r127.html',{browser,clock:'2026-11-20T10:00:00'});
  await P.page.evaluate(()=>{const L=window.__ironlog;const s=L.state;s.settings.onboarded=true;
    const e=(id,date)=>({id,kind:'session',date,data:{id,date:'2026-11-01',dayIdx:0,dayName:'Day '+id,notes:'',ex:[]}});
    s.trash=[e('zz','2026-11-20'),e('aa','2026-11-20'),e('mm','2026-11-19')];L.saveNow();});
  const raw=await P.page.evaluate(()=>__stored());await P.ctx.close();
  const old=JSON.parse(raw);
  const N=await open('index.html',{browser,state:old,clock:'2026-11-20T10:00:00'});
  const loaded=await N.page.evaluate(()=>window.__ironlog.state.trash.map(t=>({id:t.id,at:t.at})));
  ok(JSON.stringify(loaded)==='[{"id":"aa"},{"id":"zz"},{"id":"mm"}]','r127: Recently Deleted loads as saved, no moment added, one day\'s entries by id',loaded);
  await N.page.evaluate(()=>{const L=window.__ironlog;L.act(()=>{L.state.sessions.push({id:'nw',date:'2026-11-20',dayIdx:0,dayName:'New',notes:'',ex:[{exId:'bench',sets:[{w:60,r:8,rir:2}]}]});});L.ACT.histDel({dataset:{id:'nw'}});});
  await N.page.click('#modal [data-act="mOk"]');await N.page.waitForTimeout(200);await N.page.evaluate(()=>window.__ironlog.saveNow());
  const after=await N.page.evaluate(()=>window.__ironlog.state.trash.map(t=>t.id));
  const saved=JSON.parse(await N.page.evaluate(()=>__stored()));
  const A=await open('index.html',{browser,state:saved,clock:'2026-11-20T11:00:00'});
  const again=await A.page.evaluate(()=>window.__ironlog.state.trash.map(t=>({id:t.id,at:typeof t.at})));await A.ctx.close();
  ok(after[0]==='nw'&&JSON.stringify(again)==='[{"id":"nw","at":"number"},{"id":"aa","at":"undefined"},{"id":"zz","at":"undefined"},{"id":"mm","at":"undefined"}]','Recently Deleted: an entry deleted here keeps its moment when the app is opened again, newest deleted first',{after,again});
  ok(!N.errors.length,'no console errors with Recently Deleted\'s moments',N.errors);
  await N.ctx.close();
}
// A machine's stack or plates (2.80): a save from 2.79, whose lifts hold no kinds, loads with none and reads every machine
// as it did; kinds picked here, kept for each machine and never copied onto the lift, survive a save, the app opened
// again, and 2.79 opening the same log and saving it, which keeps the field it does not know (keepExtra) and reads every
// machine by the lift's own setting, as it always did.
{
  const P=await open('baselines/r128.html',{browser,clock:'2026-11-20T10:00:00'});
  await P.page.evaluate(()=>{const L=window.__ironlog;L.state.settings.onboarded=true;L.saveNow();});
  const raw=JSON.parse(await P.page.evaluate(()=>__stored()));await P.ctx.close();
  const N=await open('index.html',{browser,state:raw,clock:'2026-11-20T10:00:00'});
  const none=await N.page.evaluate(()=>{const L=window.__ironlog;L.saveNow();const e=L.state.exercises.find(x=>x.id==='machPress');return {has:__stored().includes('machineKind'),load:e.load??null,plates:e.plates??null};});
  ok(JSON.stringify(none)==='{"has":false,"load":null,"plates":null}','r128: a lift saved by 2.79 loads with no kinds, read as before',none);
  await N.page.evaluate(()=>{const L=window.__ironlog;L.act(()=>{const e=L.state.exercises.find(x=>x.id==='machPress');e.machines={0:'Cybex',c1:'Hammer'};e.machineKind={0:'plates'};});L.saveNow();});
  const ours=JSON.parse(await N.page.evaluate(()=>__stored()));await N.ctx.close();
  const O=await open('baselines/r128.html',{browser,state:ours,clock:'2026-11-20T11:00:00'});
  await O.page.evaluate(()=>{const L=window.__ironlog;L.act(()=>{L.state.settings.lastExport='2026-11-20';});L.saveNow();});
  const old=await O.page.evaluate(()=>{const e=window.__ironlog.EX('machPress');return {load:e.load??null,plates:e.plates??null};});
  const viaOld=JSON.parse(await O.page.evaluate(()=>__stored()));await O.ctx.close();
  const A=await open('index.html',{browser,state:viaOld,clock:'2026-11-20T12:00:00'});
  const back=await A.page.evaluate(()=>{const L=window.__ironlog;const e=L.state.exercises.find(x=>x.id==='machPress');const r=L.EX('machPress');return {kinds:e.machineKind||null,load:e.load??null,plates:e.plates??null,last:Object.keys(e).filter(f=>e[f]!==undefined).pop(),reads:[r.load??null,r.plates??null]};});
  ok(JSON.stringify(old)==='{"load":null,"plates":null}'&&JSON.stringify(back)==='{"kinds":{"0":"plates"},"load":null,"plates":null,"last":"machineKind","reads":["total","side"]}','r128: a kind picked here, saved, opened by 2.79 (which reads the lift by its own setting) and saved there, comes back whole, and the machine reads it again',{old,back});
  ok(!A.errors.length,'no console errors with machine kinds',A.errors);
  await A.ctx.close();
}
// A lift on more machines than a lift keeps (LIMITS.machineNames, 20): a log holding 21 names, setups, units and kinds
// keeps the newest 20 of each, in the order they came, so a unit or a kind picked on the 21st machine is kept when the
// app is opened again and the oldest machine's entry goes (NEW-260; until 2.82 the 21st was dropped).
{
  const keys=Array.from({length:21},(_,i)=>'mk'+String(i).padStart(2,'0'));
  const N=await open('index.html',{browser,clock:'2026-11-20T10:00:00'});
  await N.page.evaluate(keys=>{const L=window.__ironlog;L.state.settings.onboarded=true;const e=L.state.exercises.find(x=>x.id==='machPress');
    e.machines=Object.fromEntries(keys.map((k,i)=>[k,'Machine '+i]));e.machineSet=Object.fromEntries(keys.map((k,i)=>[k,'Seat '+i]));
    e.machineU=Object.fromEntries(keys.map(k=>[k,'kg']));e.machineKind=Object.fromEntries(keys.map(k=>[k,'plates']));L.saveNow();},keys);
  const raw=JSON.parse(await N.page.evaluate(()=>__stored()));await N.ctx.close();
  const A=await open('index.html',{browser,state:raw,clock:'2026-11-20T11:00:00'});
  const kept=await A.page.evaluate(()=>{const e=window.__ironlog.state.exercises.find(x=>x.id==='machPress');return ['machines','machineSet','machineU','machineKind'].map(f=>Object.keys(e[f]||{}));});
  ok(kept.every(k=>k.length===20&&k[0]==='mk01'&&k[19]==='mk20'),'a lift on 21 machines keeps the newest 20 names, setups, units and kinds, in the order they came, the oldest gone',kept.map(k=>[k.length,k[0],k[k.length-1]]));
  ok(!A.errors.length,'no console errors with 21 machines',A.errors);
  await A.ctx.close();
}
// Library names in the title style (NEW-279): a lift whose name took it (Pull-up, now Pull-Up) reads by it, and every log
// is saved, sent and compared by the name before (merge.ts savedAs), as the refiled Preacher Curl's equipment is, so the
// rename rewrites no log and the copy the build before holds is the same record. A name the lifter gave the lift, and a
// lift of the lifter's own named as the library names one now, are saved as given.
{
  const P=await open('baselines/r130.html',{browser,clock:'2026-11-20T10:00:00'});
  await P.page.evaluate(()=>{const L=window.__ironlog;L.state.settings.onboarded=true;L.saveNow();});
  const text=await P.page.evaluate(()=>__stored());await P.ctx.close();
  const N=await open('index.html',{browser,state:JSON.parse(text),clock:'2026-11-20T10:00:00'});
  const here=await N.page.evaluate(()=>{const L=window.__ironlog;L.saveNow();const n=id=>L.state.exercises.find(e=>e.id===id).name;
    return {reads:[n('pullup'),n('dips'),n('neckLat')],same:__stored()};});
  ok(here.reads.join('|')==='Pull-Up|Dips (Chest Lean)|Neck Lateral Flexion (Plate or Band)','r130: a lift renamed in the title style reads by its name now',here.reads);
  ok(JSON.parse(here.same).exercises.find(e=>e.id==='pullup').name==='Pull-up'&&JSON.stringify(JSON.parse(here.same).exercises)===JSON.stringify(JSON.parse(text).exercises),'r130: saved again here, its exercises byte for byte, the Pull-Up saved by the name r130 saved');
  const own=await N.page.evaluate(()=>{const L=window.__ironlog;L.act(()=>{L.state.exercises.find(e=>e.id==='chinup').name='Chin-Ups (Neutral)';
      L.state.exercises.push({id:'c_pu',name:'Pull-Up',primary:'lats',secondary:[],equip:'bodyweight',bw:true,custom:true,archived:false,note:''});});L.saveNow();
    const saved=JSON.parse(__stored()).exercises;return [saved.find(e=>e.id==='chinup').name,saved.find(e=>e.id==='c_pu').name];});
  ok(own.join('|')==='Chin-Ups (Neutral)|Pull-Up','a name the lifter gave a renamed lift, and their own lift named as the library names one now, are saved as given',own);
  ok(!N.errors.length,'no console errors with renamed lifts',N.errors);
  await N.ctx.close();
  const F=await open('index.html',{browser,clock:'2026-11-20T10:00:00'});
  const fresh=await F.page.evaluate(()=>{const L=window.__ironlog;L.state.settings.onboarded=true;L.saveNow();
    return [L.state.exercises.find(e=>e.id==='pullup').name,JSON.parse(__stored()).exercises.find(e=>e.id==='pullup').name];});
  ok(fresh.join('|')==='Pull-Up|Pull-up','a new install reads the Pull-Up by its name now and saves it by the name every log holds',fresh);
  await F.ctx.close();
}
console.log(fails.length?'FAILURES '+fails.length:'ALL PASS');await browser.close();})();
