// Unit tests for the math, run in the page against the real functions.
const {open}=require('./h');
(async()=>{const {browser,page,errors}=await open('index.html',{clock:'2026-09-26T10:00:00'});
const res=await page.evaluate(()=>{
  const L=window.__ironlog;const out=[];const ok=(c,m,extra)=>out.push([!!c,m+(extra!==undefined?' → '+JSON.stringify(extra):'')]);
  const near=(a,b,t=1e-6)=>a!=null&&b!=null&&Math.abs(a-b)<=t;
  // ---- the 1RM estimate, by the published formulas: Brzycki, load x 36/(37 - reps), to 10; Epley, load x (1 + reps/30), past it
  const {scoreOf,statedE1,fitE}=L;const brz=(w,r)=>w*36/(37-r),epl=(w,r)=>w*(1+r/30);
  ok(statedE1(100,1)===100,'a single is its own load');
  ok(near(statedE1(100,2),brz(100,2)),'a double by Brzycki (102.86), not Epley 106.67',statedE1(100,2));
  ok(near(statedE1(100,10),brz(100,10))&&near(statedE1(100,10),epl(100,10)),'Brzycki and Epley meet at 10 reps');
  ok(near(statedE1(100,11),epl(100,11)),'11 reps by Epley');
  ok(near(statedE1(100,12),epl(100,12))&&statedE1(100,13)===null,'past 12 reps a screen shows no estimate');
  ok(statedE1(0,5)===null&&statedE1(100,0)===null&&statedE1(-5,5)===null&&scoreOf(0,5)===0&&scoreOf(100,0)===0,'zero or negative inputs give no estimate, and score nothing');
  let mono=true,prev=0;for(let r=1;r<=60;r++){const v=scoreOf(100,r);if(!(v>prev))mono=false;prev=v;}ok(mono,'a set scores higher with every added rep, 1 to 60, with no jump back where a formula ends');
  ok([1,5,9,10,11,12].every(r=>statedE1(80,r)===scoreOf(80,r)),'the number a screen shows is the set\'s score');
  let inv=true;for(let r=1;r<=30;r++){const est=scoreOf(87.5,r);if(!near(L.e1inv(est,r),87.5,1e-9))inv=false;if(!near(L.rtfAt(est,87.5),r,1e-9))inv=false;}ok(inv,'inverse functions round-trip for 1 to 30 reps to failure');
  // The reading a load is found by, never shown: the reps left by a rating are added, up to 4, and a blank adds none.
  ok(near(fitE(100,8,4),epl(100,12))&&near(fitE(100,8,null),brz(100,8))&&fitE(100,8,0)===fitE(100,8,''),'finding a load: 8 reps with 4 left reads as 12, a blank as 8');
  ok(fitE(100,8,5)===fitE(100,8,4),'a call past 4 left is read as 4: calls that far out mean no number');
  ok(near(fitE(100,30),epl(100,30))&&fitE(100,31)===null,'and it reads to 30 reps to failure, no further');
  // ---- hard sets and credit
  {const T=L.today();ok([0,3,4,null,''].every(rir=>L.isHard({r:8,rir},null,T))&&![4.5,5].some(rir=>L.isHard({r:8,rir},null,T))&&!L.isHard({r:8,rir:1,warm:true},null,T)&&!L.isHard({r:0,rir:1},null,T),'hard set: 4 or fewer left, or no rating at all; warm-ups and zero reps never');}
  ok(L.setCredit({drop:true})===0.5&&L.setCredit({})===1,'drop set = half a set');
  // ---- load modes and tonnage
  const EX=id=>L.state.exercises.find(e=>e.id===id);
  const lm={dbBench:'each',dbRow:'total',latPulldown:'stack',legPress:'total',pullup:'bw',bench:'total',landmineRow:'total',bss:'each',goblet:'total',cableCurl:'stack'};
  ok(Object.entries(lm).every(([k,v])=>L.loadMode(EX(k))===v),'default load modes',Object.fromEntries(Object.keys(lm).map(k=>[k,L.loadMode(EX(k))])));
  ok(L.loadWords(EX('dbBench'))==='per dumbbell'&&L.loadWords(EX('bench'))==='total, bar included'&&L.loadWords(EX('dbRow'))==='one dumbbell'&&L.loadWords(EX('pullup'))==='added to bodyweight','load words');
  ok(L.tonnage(EX('dbBench'),{w:50,r:10})===1000,'two dumbbells count twice');
  ok(L.tonnage(EX('dbRow'),{w:100,r:10})===2000,'one-arm row: reps per side count both sides');
  ok(L.tonnage(EX('bss'),{w:40,r:8})===40*2*8*2,'split squat: two dumbbells, both legs');
  ok(L.tonnage(EX('bench'),{w:225,r:5})===1125,'barbell total counts once');
  ok(L.tonnage({...EX('legPress'),load:'side'},{w:90,r:10})===1800,'plates per side count both sides');
  L.state.bodyweights=[{id:'b',date:'2026-09-01',kg:80}];L.invalidate();
  ok(near(L.tonnage(EX('pullup'),{w:20,r:5}),(80+20)*5),'pull-up tonnage adds bodyweight');
  ok(near(L.tonnage(EX('pushup'),{w:0,r:10}),80*0.64*10),'push-up uses 64% of bodyweight');
  ok(near(L.tonnage(EX('deficitPushup'),{w:0,r:10}),80*0.64*10)&&!!EX('declinePushup'),'deficit push-up 64%, decline push-up added');
  ok(L.noE1(EX('hangingLegRaise'))&&L.noE1(EX('nordic'))&&L.noE1(EX('plank'))&&!L.noE1(EX('pullup')),'joint-rotation and timed lifts get no estimate');
  // ---- progression steps
  const inc=5*0.45359237;
  // A plan's 5 lb is the unit's default, so each lift goes up by its equipment's step at its load (2.98, V 2026-12-27).
  const plan={sets:3,repMin:8,repMax:12,rir:1,rest:90,inc}, by=(id,lb)=>Math.round(L.usualStep(EX(id),plan,lb*0.45359237)/inc*50)/10;
  ok(by('bench',225)===10&&by('bench',95)===5,'a bar goes up 10 lb, and 5 under 100 lb',[by('bench',225),by('bench',95)]);
  ok(by('legPress',550)===20&&by('legPress',180)===10&&by('legPress',90)===5&&by('legPress',1000)===40,'a leg press: 5 lb under 100, 10 from there, 20 from 300, 40 from 1,000',[90,180,550,1000].map(w=>by('legPress',w)));
  ok(by('dbLateral',25)===5,'a dumbbell: 5 lb');
  ok(L.isCompound(EX('bench'))&&L.isCompound(EX('rackPull'))&&L.isCompound(EX('hackSquat'))&&!L.isCompound(EX('dbLateral'))&&!L.isCompound(EX('pallof'))&&!L.isCompound(EX('cableCurl')),'compound classification');
  // ---- time model
  ok(L.setSecs(EX('bench'),{repMin:8,repMax:12})===40&&near(L.setSecs(EX('legExt'),{repMin:15,repMax:20}),40+3*5.5)&&L.setSecs(EX('dbRow'),{repMin:8,repMax:12})===95&&L.setSecs(EX('plank'),{repMin:30,repMax:60})===65,'per-set seconds');
  ok(L.setupSecs(EX('bench'),0)===300&&L.setupSecs(EX('bench'),2)===180&&L.setupSecs(EX('dbLateral'),0)===60,'setup seconds');
  return out;});
let f=0;for(const [p,m] of res){console.log((p?'ok  ':'FAIL')+' '+m);if(!p)f++;}
console.log(errors.length?errors:'no errors');console.log(f?'FAILURES '+f:'ALL PASS');await browser.close();})();
