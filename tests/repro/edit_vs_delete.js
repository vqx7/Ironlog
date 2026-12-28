// Device B edits session S, not knowing device A has deleted it: the later of the two stands, so the edit is kept and S
// is in History, not in Recently deleted. The edit is made after the deletion by the pages' own clocks too (each page's
// clock starts at its opening, so B's runs behind A's by the time between the openings).
const {open,engine}=require(require('path').join(__dirname,'..','h.js'));
const {cloudSetup,ready,wait}=require('./cloud.js');const P=require('path').join(__dirname,'..','..','index.html');
(async()=>{const browser=await engine.launch();
const A=await open(P,{browser,clock:'2026-09-20T10:00:00',setup:cloudSetup});
const B=await open(P,{browser,clock:'2026-09-20T10:00:00',setup:cloudSetup});await ready(A,B);
await A.page.evaluate(()=>{const L=window.__ironlog;const R=L.state.routines[0];L.state.sessions.push({id:'S',date:'2026-09-18',dayIdx:0,dayId:R.days[0].id,dayName:'Chest',routineId:R.id,notes:'',ex:[{exId:'bench',sets:[{w:100,r:8,rir:2}]}]});L.invalidate();});
await A.page.evaluate(()=>window.__ironlog.flush());await wait(300);
await B.page.evaluate(()=>window.__ironlog.sync());await wait(500);
// A deletes S through the real handler path (toTrash + filter + commit)
await A.page.evaluate(()=>{const L=window.__ironlog;L.ui.tab='history';L.ui.histOpen='S';L.render();});
await A.page.click('[data-act="histDel"]');await A.page.click('[data-act="mOk"]');await wait(100);
await A.page.evaluate(()=>window.__ironlog.flush());await wait(400);
// B edits S offline (changes reps 8 -> 10, note) and saves
const [ta,tb]=[await A.page.evaluate(()=>Date.now()),await B.page.evaluate(()=>Date.now())];await wait(Math.max(0,ta-tb)+100);
await B.page.evaluate(()=>{const L=window.__ironlog;L.act(()=>{const s=L.state.sessions.find(x=>x.id==='S');s.ex[0].sets[0].r=10;s.notes='edited on B';});});
await B.page.evaluate(()=>window.__ironlog.sync());await wait(800);
const r=await B.page.evaluate(()=>({sessions:window.__ironlog.state.sessions.map(s=>s.id+':'+s.notes),trash:window.__ironlog.state.trash.map(t=>t.id+':'+t.data.notes)}));
console.log('B after sync:',JSON.stringify(r));
await browser.close();})();
