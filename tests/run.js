// Runs every suite from the repo root and fails if any suite does not pass.
// Since r44 suites run side by side (V: "more efficient across the board"):
// a full run took about 25 minutes one after another.
//   node tests/run.js                every suite, on this machine's cores (at most 4)
//   node tests/run.js --jobs 1       one at a time, as before r44
//   node tests/run.js --shard 2/8    the second eighth only (the GitHub workflow runs eight at once)
//   IRONLOG_JOBS=2 npm test          the same as --jobs 2
//   node tests/run.js --browser webkit   the same suites in WebKit, the engine of every iPhone browser
const {execFile,execFileSync}=require('child_process');const fs=require('fs');const os=require('os');const path=require('path');const {share,limitOf}=require('./shards');
fs.mkdirSync('screenshots',{recursive:true});
const suites=['unit-math','unit-analytics','dataflow','migration','acceptance','flows','charts-layout','cycle-create','fuzz','integrity','gym-ux','design','uat','essentials','comeback-removed','map3d','cleanup','ios-bar','pwa','update','accounts','install','r21','r22','r23','r25','preview','owner-doc','sql','report-fn','journey','progress','breach','custom','r27','r28','r29','r29b','r29c','r30','r31','r32','r33','r34','r34b','r35','r38','r39','r40','r41','realism','r42','r43','r44','r45','r46','r47','r49','r53','r54','r54b','r55','r55-1','lifter','engine','usual','bests','coherence','seams','r56','r56-2','mixed','wayback','inflight','personas','loadrules','room','r57','r58','r59','r60','r61','r62','r63','r64','r64a','r64b','r65','r65-2','r66b','r66s','uat-experienced','r67','r68','r68b','r69','r70','r71','r72','r73','r74','r76','r77','r78','r79','r80','r81','r81b','r82','r83','r84','r87','r88','r89','rulings','sync-race','security','hygiene','perf','week','typed-sets','week-kinds','one-ask','gray','askwords','beaten','nextload','sense','lines','setplans','set-style','set-cards','lookback','machine-join','importing','whole-log','units','real-days','days','set-days','hold-weight','priority','held','longbreak','bodyweight','progression','messages','dates','storage-sync','storage-sync-account','session','photo','sql-rows','rows','saving','old-accounts','sql-two','backup','operations','tested','sql-docs','sql-errors','errlog','supabase-real','frame','wording','breaks','first-open','plan-week','workout-menu','lift-order','set-extras','complete','taps','lift-page','stats-page','history-page','rewards','settings-page','said','screens','layout','warm-ups'];
/* Each suite runs once (V, 2026-12-27; until 2.98 these ran twice, on the page built from src/ and on dist/, and the two
   runs checked the same things). These run on the standalone build (dist/), the app a phone gets; a section that needs
   the source page opens it itself (tests/h.js SOURCE). The others run on the source page: they read the source, make a
   build of their own, stand in an account service, or need no page. map3d and r39 are among them: a file:// page can't
   import a module, and pwa checks the 3D body in dist/ over http. */
const distSuites=['dataflow','acceptance','flows','gym-ux','design','uat','essentials','comeback-removed','r21','r25','journey','progress','custom','r29c','r30','r31','r32','bests','r33','r34','r34b','r35','r38','r40','r41','r42','r43','r44','r46','r49','coherence','security','lifter','r55-1','r56-2','r57','r58','r59','r60','r66b','uat-experienced','r67','r68','r69','r70','r71','r72','r73','r74','r76','r77','r78','r79','r80','rulings','week','typed-sets','week-kinds','one-ask','gray','beaten','nextload','set-style','set-cards','lookback','machine-join','importing','whole-log','units','real-days','days','set-days','hold-weight','priority','held','longbreak','bodyweight','progression','messages','dates','storage-sync','session','breaks','first-open','plan-week','workout-menu','lift-order','set-extras','complete','taps','lift-page','stats-page','history-page','rewards','settings-page','said','screens','layout','warm-ups'];
/* Suites that lean on real time (rest timers, toasts, short waits, the clock)
   run one at a time after the others, so a busy machine cannot make them
   flaky (the r44 review). No retries: a retry would hide a real flake.
   The engine suite runs alone too (r59): it spreads its own batches over
   every core, so beside another suite on a two-core machine it reached its
   15 minutes (838 s alone on one core for its batches, 548 s on both); on
   GitHub each shard runs one suite at a time already (--jobs 1). */
const SERIAL=new Set(['gym-ux','r25','r33','update','journey','realism','r21','integrity','engine','storage-sync','session']);
/* WebKit (2026-10-14): every browser on an iPhone is WebKit, Safari and the
   home-screen app included, and until then nothing ran there. --browser webkit
   runs the same suites in WebKit
   (tests/h.js picks the engine from IRONLOG_BROWSER). A suite left out says
   why here; none is left out to hide a failure. */
const WEBKIT_SKIP={
  hygiene:'reads the repo, no browser',
  'owner-doc':'reads the docs, no browser',
  'report-fn':'runs the report function in Node, no browser',
  sql:'runs the SQL in PGlite, no browser',
  'sql-rows':'runs the rows\' SQL in PGlite, no browser',
  'sql-two':'runs the rows\' SQL on a Postgres server, no browser',
  backup:'runs the nightly backup on a Postgres server, no browser',
  operations:'runs the operations check on GitHub answers made by hand, no browser',
  tested:'decides on git histories made by hand and GitHub answers stood in for, no browser',
  'sql-docs':'runs the documents guard\'s SQL in PGlite, no browser',
  'sql-errors':'runs the error log\'s SQL in PGlite, no browser',
  'supabase-real':'runs the account code in Node against the test project, in its own job; no browser',
  rows:'runs the sync\'s modules in Node against the rows\' SQL in PGlite; the page\'s own check of the rows is in storage-sync-account, which runs in WebKit',
  saving:'runs the saving modules in Node against the rows\' SQL in PGlite; a real update and a signed-in page are in storage-sync-account, which runs in WebKit',
  'old-accounts':'has builds long published save an account in Chromium, then opens it by the saving modules in Node; which browser wrote it changes nothing read',
  perf:'times the app, and one engine\'s milliseconds on a shared runner say nothing about another\'s',
  engine:'runs the engine in Node against Chromium\'s answers; the suites that drive the page run in WebKit',
  usual:'runs the session rule\'s modules in Node, no browser',
  sense:'judges the numbers and words of the advice, which no browser changes; the suites that drive the page run in WebKit',
};

const arg=k=>{const i=process.argv.indexOf(k);return i>0?process.argv[i+1]:null;};
const browserName=arg('--browser')||'chromium';
if(!['chromium','webkit'].includes(browserName)){console.error('--browser is chromium or webkit');process.exit(2);}
const wk=browserName==='webkit';
const jobs=Math.max(1,+(arg('--jobs')||process.env.IRONLOG_JOBS||Math.min(4,os.cpus().length))||1);
const shard=(arg('--shard')||'1/1').split('/').map(Number);
if(!(shard[1]>=1&&shard[0]>=1&&shard[0]<=shard[1])){console.error('--shard is i/n, as in 2/4');process.exit(2);}

// Every suite once, in the list's order, on the build it runs on.
const onDist=new Set(distSuites);
const all=suites.filter(s=>!(wk&&WEBKIT_SKIP[s])).map(s=>({s,tag:[onDist.has(s)?' (standalone build)':'',wk?' (WebKit)':''].join(''),env:{...(wk?{IRONLOG_BROWSER:'webkit'}:{}),...(onDist.has(s)?{IRONLOG_FILE:'dist/index.html'}:{})}}));
// A shard takes its share by how long each run took on GitHub (tests/shards.js).
const mine=share(all,shard[1],browserName).shards[shard[0]-1];

/* Both builds once, before anything runs: scripts/build.js starts by
   deleting dist/, so a suite rebuilding it would pull it from under another.
   Suites build for themselves only when run alone (tests/h.js build()). */
const t0=Date.now();
execFileSync('node',[path.join('scripts','build.js')],{stdio:'inherit'});
execFileSync('node',[path.join('scripts','build.js'),'--preview'],{stdio:'inherit',env:{...process.env,...require('./h').PREVIEW_PROJECT}});

let bad=0;const failed=[];
/* On GitHub each suite's start and end are also written to
   screenshots/times.txt, which the workflow keeps even from a job stopped
   at its limit (r61's WebKit shards, 2026-10-26: two passed the hour and
   the log, behind a sign-in, was all that could say where; the install had
   taken it, publish.yml). */
const timesLog=l=>{if(!process.env.GITHUB_ACTIONS)return;try{fs.mkdirSync('screenshots',{recursive:true});fs.appendFileSync(path.join('screenshots','times.txt'),`${new Date().toISOString()} ${l}\n`);}catch(e){/* a log of times only; the run goes on without it */}};
function runOne(x){
  timesLog(`start ${x.s}${x.tag}`);
  return new Promise(done=>{const t=Date.now();
    /* A suite stopped for time or by a signal says so. The limit is there to stop a hang, not to judge speed (tests/perf.js
       holds the app's), so it follows the suite's own time on GitHub: a fixed 15 minutes, then 20 for engine, stopped a suite
       that was going well whenever the machine was a slow one (2.94's next run; 3.0's, 1,025 s and then past 1,200). */
    // Since r43 a stopped suite also names the last check it passed: r33
    // stopped on GitHub twice and nowhere else, and the annotation, the only
    // part of the log readable without a sign-in, could not say where.
    const limit=limitOf(x,browserName)*1000;
    execFile('node',[`tests/${x.s}.js`],{encoding:'utf8',timeout:limit,maxBuffer:64<<20,env:{...process.env,...x.env,IRONLOG_BUILT:'1'}},(e,stdout,stderr)=>{
      let out=(stdout||'')+(stderr||'');
      /* Playwright catches SIGTERM and exits with a code of its own, so a
         suite stopped for time has killed set and no signal (r33 on
         2026-10-14: stopped at 15 minutes and said nothing). */
      if(e&&e.killed&&Date.now()-t>=limit-1000){const last=out.trim().split('\n').filter(l=>/^ok /.test(l)).slice(-1)[0]||'(no check passed)';out+=`\nFAIL stopped after ${Math.round(limit/60000)} minutes; the last check that passed: ${last.replace(/^ok +/,'').slice(0,200)}`;}
      else if(e&&(e.signal||e.killed))out+=`\nFAIL stopped by ${e.signal||'the runner'}`;
      timesLog(`end ${x.s}${x.tag} ${Math.round((Date.now()-t)/1000)} s`);
      done({...x,out,sec:Math.round((Date.now()-t)/1000)});});});
}
/* What a failed suite says of itself: its failing lines, with what each was waiting for and where in the suite it stopped
   (the lines of its stack in tests/). A click that ran out of time said only that (r64b, 2026-12-24), and named neither. */
const failLines=(out,most)=>out.split('\n').filter(l=>!/^ok /.test(l)&&(/FAIL|Error|error/.test(l)||/ - waiting for /.test(l)||/^\s+at .*[/\\]tests[/\\]/.test(l))).slice(0,most);
// Results print in suite order whatever order they finish in, so a log reads the same every run.
function report(r){
  const pass=/ALL PASS|fuzz clean/.test(r.out)&&!/^FAIL/m.test(r.out);
  console.log(`${pass?'PASS':'FAIL'}  ${r.s}${r.tag}  ${r.sec}s`);
  /* A note is something that went wrong outside the checks, such as a
     teardown step tests/h.js settle let go of. It does not fail the suite,
     so on GitHub it is written as a notice, which the API serves; else a
     stall that comes back would pass unseen. */
  const notes=r.out.split('\n').filter(l=>/^note /.test(l));
  /* A suite that runs four minutes or more is named with its time, readable
     through the API as the notes are: a shard past its hour said nothing
     of what took it there (r61's first run, 2026-10-26; the install). */
  if(r.sec>=240)notes.push(`note ran for ${r.sec} s`);
  for(const l of notes){console.log(l);if(process.env.GITHUB_ACTIONS)console.log(`::notice title=${r.s}${r.tag}::${l.replace(/%/g,'%25').replace(/\r/g,'').replace(/\n/g,'%0A').slice(0,400)}`);}
  if(!pass){bad++;failed.push(r);const lines=failLines(r.out,24);console.log(lines.join('\n'));
    // On GitHub the job log sits behind a sign-in, but annotations can be read
    // through the API, so each failing line is also written as one.
    if(process.env.GITHUB_ACTIONS)for(const l of (lines.length?lines:[r.out.slice(-300)]))console.log(`::error title=${r.s}${r.tag}::${l.replace(/%/g,'%25').replace(/\r/g,'').replace(/\n/g,'%0A').slice(0,400)}`);}
}
async function pool(list,n){
  const res=new Array(list.length);let next=0,shown=0;
  const flush=()=>{while(shown<list.length&&res[shown]){report(res[shown]);shown++;}};
  await Promise.all(Array.from({length:Math.min(n,list.length)},async()=>{while(next<list.length){const i=next++;res[i]=await runOne(list[i]);flush();}}));
}
(async()=>{
  await pool(mine.filter(x=>!SERIAL.has(x.s)),jobs);
  await pool(mine.filter(x=>SERIAL.has(x.s)),1);
  /* GitHub shows at most 10 error annotations a step, so a shard with more
     failing lines than that lost the rest (the first WebKit run, 2026-10-14).
     Every failure in the shard is also written as warnings, a separate
     allowance, one entry per failed suite with all its failing lines. */
  if(process.env.GITHUB_ACTIONS&&failed.length){
    const esc=t=>t.replace(/%/g,'%25').replace(/\r/g,'').replace(/\n/g,'%0A');
    const parts=failed.map(r=>{const ls=failLines(r.out,40).map(l=>'  '+l.slice(0,1500));return `${r.s}${r.tag}\n${(ls.length?ls:['  '+r.out.slice(-300)]).join('\n')}`;});
    const chunks=[];let cur='';for(const p of parts){if(cur&&cur.length+p.length>20000){chunks.push(cur);cur='';}cur+=(cur?'\n':'')+p.slice(0,20000);}if(cur)chunks.push(cur);
    chunks.slice(0,9).forEach((c,i)=>console.log(`::warning title=Every failure in this shard (${i+1} of ${Math.min(chunks.length,9)})::${esc(c)}`));
  }
  const min=Math.round((Date.now()-t0)/6000)/10;
  console.log(bad?`${bad} suite(s) failed (${min} min, ${jobs} at a time${wk?', WebKit':''})`:`All suites passed (${min} min, ${jobs} at a time${shard[1]>1?`, shard ${shard.join('/')}`:''}${wk?', WebKit':''})`);
  process.exit(bad?1:0);
})();
