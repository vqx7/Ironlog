// Size, reach and legibility, one rule for every screen: each tab, page and sheet in the states a lifter meets it in, on the
// three phone sizes, in both themes, with the phone's text as usual and at its largest. No screen's words are checked here,
// and no other suite needs a check of these on a screen of its own.
//   a  Nothing wider than the phone, and no text off its edge or cut off without an ellipsis.
//   b  Every control a finger presses is 44 px high and wide where it answers, touch area and all, but for NARROW's.
//   c  Two buttons side by side have 8 px between them.
//   d  Text stands out from what is behind it: 4.5 to 1, or 3 to 1 where it is large. Read in each theme.
//   e  a and b again with the phone's text at its largest, and no size of text in fixed pixels but FIXED's.
// A chart drawn on a canvas and the 3D body hold no text or control a page can read, so they are not measured.
// SCREENS_ONLY=plan,recap runs the screens whose name has one of the words.
const fs = require('fs');
const path = require('path');
const { open } = require('./h');
const { SHEETS, DEMO, DAY, START, TAP, OPEN } = require('./sheetstates');
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? '\n     ' + x.slice(0, 60).join('\n     ') : ''); } else console.log('ok  ', m); return !!c; };
const FILE = process.argv[2] || 'index.html';
const ONLY = process.env.SCREENS_ONLY ? process.env.SCREENS_ONLY.toLowerCase().split(',') : null;
const TODAY = '2026-10-24';
const SIZES = [[320, 568], [375, 667], [390, 844]];
/** The iPhone's largest usual size of text, where the app's own grows to its most, 1.35 times (src/02-style.css --t). */
const LARGEST = 23;

/* Controls that answer on less than 44 px across, all of them on a 320 px phone alone and all still 44 px high: a selector,
   how wide at least, and why. */
const SEVEN = 'seven days in a row: at 320 px seven of 44 do not fit (docs/RULES.md, H. Phone)';
const NARROW = [
  ['.wkbar .w', 37, SEVEN],
  ['.cal-g .cd', 38, SEVEN],
  ['.cwk button', 34, SEVEN],
  ['.w7 button', 33, SEVEN],
  ['.wd7 .chip', 41, SEVEN],
  ['.sg input', 37, "a set's weight, reps, reps in reserve and tick are one row, beside its number and last time's set"],
  ['.sg .rirb', 30, 'the same row']
];
/* Buttons nearer than 8 px on purpose: a selector both match, how near, and why. */
const JOINED = [
  ['.tiles .tile', 1, 'two halves of one panel, a line between them'],
  ['.w7 button', 5, 'seven days in a row: 8 px between them would come off days that are 41 px wide on a 375 px phone'],
  ['.wd7 .chip', 5, 'the same'],
  ['.sg button', 6, "a set's row is one thing, 6 px between all its parts: 8 would cut its weight on a 320 px phone"]
];
/* Sizes of text in fixed pixels: the rule's selector, and why. */
const MEDAL = "the number in a medal, a circle of one size: what it was earned for is under it, in text that grows";
const FIXED = [['.bdg .m', MEDAL], ['.bdg .m.sm3', MEDAL]];

/* ---------- the screens: [name, the log and tab, the taps, what it must show], as tests/sheetstates.js writes them ---------- */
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
  ['Today, a workout moved from an earlier day', WEEKDAYS(UL, 'w===0&&i===3'), '', /Moved from Thursday[\s\S]*Skip It[\s\S]*Do Lower Body B/],
  ['Today, a workout left for weeks', WEEKDAYS(UL, 'w>-4&&i===3') + BREAK('rest', 9, 10) + "L.state.breaks.push({id:L.today()+':W:w3:1',k:'skip',on:L.addDays(L.today(),-1),r:'W',day:'w3',t:1});L.invalidate();L.saveNow();", '', /Last full Upper Body B: 4 weeks ago[\s\S]*Do Upper Body B/],
  ['Today, back after weeks', WEEKDAYS(UL, 'w>-3'), '', /weeks since your last workout[\s\S]*I Rested/],
  ['Today, a deload asked', WEEKDAYS(UL), '', /A deload\?/],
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
  ['the workout, every set of a lift done', DEMO + START, TAP('markAll', { b: '0' }) + 'await wait(100);' + TAP('bOpen', { b: '0' }), /Complete Workout/],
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
const ALL = [...TABS, ...WORKOUT, ...SHEETS.filter(([n]) => !/3D/.test(n)), ...MORE].filter(([n]) => !ONLY || ONLY.some(w => n.toLowerCase().includes(w)));

/* ---------- the page's side: what is on the screen, measured ---------- */
const PAGE = () => {
  const sheet = new CSSStyleSheet(); // Nothing measured halfway through a fade; every layer under a point is found, a decoration too.
  sheet.replaceSync('*,*::before,*::after{transition:none!important;animation:none!important;scroll-behavior:auto!important}.seeall *{pointer-events:auto!important}');
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  const CONTROL = 'button,a[href],input:not([type=hidden]),select,textarea,summary,[role=button]:not(g),[role=switch],label:has(input)';
  const shown = e => e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true, opacityProperty: true, visibilityProperty: true });
  const root = () => { const m = document.getElementById('modal'); return m && !m.hidden ? m : document.body; };
  const words = s => (s || '').replace(/\s+/g, ' ').trim();
  /** An element as its rule in the stylesheet would name it, and what it says. */
  const where = e => { const c = e.closest('[class]'), cls = c ? [...c.classList].filter(x => !x.startsWith('u-')).slice(0, 3).join('.') : ''; return `${c === e || !cls ? '' : '.' + cls + ' '}${e.tagName.toLowerCase()}${c === e && cls ? '.' + cls : ''}${e.dataset.act ? `[${e.dataset.act}]` : e.id ? '#' + e.id : ''}`; };
  const name = e => words(e.getAttribute('aria-label') || e.innerText || e.placeholder || e.dataset.act || e.id || e.dataset.bind).slice(0, 34);
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgba = new Map(); // Any colour CSS can say, as red, green, blue (0 to 255) and alpha.
  const colour = c => { if (!rgba.has(c)) { ctx.canvas.width = ctx.canvas.height = 1; ctx.clearRect(0, 0, 1, 1); ctx.fillStyle = c; ctx.fillRect(0, 0, 1, 1); const d = ctx.getImageData(0, 0, 1, 1).data; rgba.set(c, [d[0], d[1], d[2], d[3] / 255]); } return rgba.get(c); };
  const over = (a, b) => { const k = a[3] + b[3] * (1 - a[3]); return k ? [0, 1, 2].map(i => (a[i] * a[3] + b[i] * b[3] * (1 - a[3])) / k).concat(k) : [0, 0, 0, 0]; };
  const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const of = n => { const r = document.createRange(); r.selectNodeContents(n); return [...r.getClientRects()].filter(b => b.width > 0.5 && b.height > 0.5); };
  /** Each run of text on the screen, with its element and its boxes; a field's own text or its gray as well. */
  const texts = () => {
    const out = [], w = document.createTreeWalker(root(), NodeFilter.SHOW_TEXT), seen = new Map();
    const see = e => { if (!seen.has(e)) { const b = e.getBoundingClientRect(); seen.set(e, shown(e) && b.width > 1 && b.height > 1 && !e.closest('script,style,option,textarea,.vh')); } return seen.get(e); };
    for (let n = w.nextNode(); n; n = w.nextNode()) { if (!n.data.trim() || !see(n.parentElement)) continue; const boxes = of(n); if (boxes.length) out.push({ e: n.parentElement, n, t: words(n.data), boxes }); }
    for (const e of root().querySelectorAll('input:not([type=hidden],[type=checkbox],[type=radio],[type=file],[type=range],[type=date]),select,textarea')) {
      const t = e.tagName === 'SELECT' ? (e.selectedOptions[0] || {}).textContent : e.value || e.placeholder; if (words(t) && see(e)) out.push({ e, t: words(t), field: true, gray: e.tagName !== 'SELECT' && !e.value, wraps: e.tagName === 'TEXTAREA', boxes: [e.getBoundingClientRect()] });
    }
    return out;
  };
  const size = (e, s = getComputedStyle(e)) => parseFloat(s.fontSize);

  /** The findings of one rule: each an element as the stylesheet names it, whose it is, and what is wrong. */
  const found = () => { const m = new Map(); return { add: (e, whose, what) => m.set([where(e), whose, what].join('|'), [where(e), whose, what]), all: () => [...m.values()] }; };

  /** a: what is wider than the phone, off its edge or cut off. */
  const fit = () => {
    const out = found(), W = innerWidth, doc = document.documentElement;
    if (doc.scrollWidth > W) out.add(doc, 'the page', `slides sideways, ${doc.scrollWidth} px on ${W}`);
    for (const e of root().querySelectorAll('.sheet')) if (e.scrollWidth > e.clientWidth + 1) out.add(e, 'the sheet', `slides sideways, ${e.scrollWidth} px in ${e.clientWidth}`);
    for (const { e, t, boxes, field, wraps } of texts()) {
      const cs = getComputedStyle(e);
      if (wraps) continue;
      if (field) { // Its text shows over the field's padding, a list's does not.
        ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        const need = ctx.measureText(t).width + (parseFloat(cs.letterSpacing) || 0) * t.length, room = e.clientWidth - (e.tagName === 'SELECT' ? parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) : 0);
        if (need > room + 1 && cs.textOverflow !== 'ellipsis') out.add(e, t, `cut off in its field, ${Math.round(need)} px in ${Math.round(room)}`);
        continue;
      }
      let slides = false, rolls = false, cut = ''; // What a list slides or scrolls out of its sight is not cut off.
      for (let p = e; p && p !== document.body && !cut; p = p.parentElement) {
        const s = p === e ? cs : getComputedStyle(p);
        if (s.overflowX !== 'visible' || s.overflowY !== 'visible') {
          if (s.textOverflow === 'ellipsis' || s.webkitLineClamp !== 'none') break;
          const b = p.getBoundingClientRect(), side = Math.max(...boxes.map(q => Math.max(b.left - q.left, q.right - b.right))), up = Math.max(...boxes.map(q => Math.max(b.top - q.top, q.bottom - b.bottom)));
          if (/auto|scroll/.test(s.overflowX) && p.scrollWidth > p.clientWidth + 1 && !p.matches('.sheet,#modal,#view')) slides = true;
          if (/auto|scroll/.test(s.overflowY) && p.scrollHeight > p.clientHeight + 1) rolls = true;
          if (side > 1 && !slides && s.overflowX !== 'visible') cut = `${Math.round(side)} px of its side`;
          else if (up > 0.3 * size(e, cs) && !rolls && s.overflowY !== 'visible') cut = `${Math.round(up)} px of its height`;
        }
        if (s.position === 'fixed') break;
      }
      const off = Math.max(...boxes.map(q => Math.max(-q.left, q.right - W)));
      if (cut) out.add(e, t, `cut off with no ellipsis, ${cut}`);
      else if (off > 0.5 && !slides) out.add(e, t, `${Math.round(off)} px past the screen's edge`);
    }
    return out.all();
  };

  /* A control is what a tap works: a field with its label, a box drawn by its label, a button with its touch area. Left
     out are a word with a dotted line under it, which is part of its sentence (what it opens is a tip), and the muscles on
     the body, which are as big as a body's are: Stats lists each one as a row. */
  const own = t => { const c = t && t.closest(CONTROL); return c && c.matches('label') ? c.querySelector('input,select,textarea') : c; };
  const controls = () => [...new Set([...root().querySelectorAll(CONTROL)].map(own))].flatMap(e => { const d = shown(e) ? e : e.closest('label'), b = d && !e.disabled && shown(d) && d.getBoundingClientRect(); return b && b.width > 2 && b.height > 2 ? [[e, d]] : []; });
  /** b: how high and wide each control answers, by asking the page what a tap at each point meets. */
  const reach = narrow => {
    const out = found(), used = new Set();
    for (const [e, d] of controls()) {
      let b, x, y; const at = () => { b = [...d.getClientRects()].sort((p, q) => q.width - p.width)[0]; x = b.left + b.width / 2; y = b.top + b.height / 2; }, on = (dx, dy) => own(document.elementFromPoint(x + dx, y + dy)) === e;
      at(); if (!on(0, -21.9) || !on(0, 21.9) || !on(-21.9, 0) || !on(21.9, 0)) { d.scrollIntoView({ block: 'center', inline: 'nearest' }); at(); }
      if (!on(0, 0)) { out.add(d, name(d), `under ${where(document.elementFromPoint(x, y) || document.body)}`); continue; }
      // Where it stops short of 22 px from its middle at another control, that one is named.
      const met = new Set(), far = (dx, dy) => { let n = 0; for (const step of [4, 1, 0.25]) while (n < 44 && on(dx * (n + step), dy * (n + step))) n += step; const by = n < 21.7 && own(document.elementFromPoint(x + dx * (n + 0.5), y + dy * (n + 0.5))); if (by && by !== e) met.add(where(by)); return n; };
      const high = on(0, -21.9) && on(0, 21.9) ? 44 : far(0, -1) + far(0, 1), wide = on(-21.9, 0) && on(21.9, 0) ? 44 : far(-1, 0) + far(1, 0);
      const may = narrow.findIndex(([sel, min]) => innerWidth === 320 && d.matches(sel) && wide > min - 0.6), thin = wide < 43.4;
      if (thin && may >= 0) used.add(may);
      if (high < 43.4 || (thin && may < 0)) out.add(d, name(d), `${wide > 43.9 ? '44+' : wide} x ${high > 43.9 ? '44+' : high} px${met.size ? ', up to ' + [...met].join(' and ') : ''}`);
    }
    return { out: out.all(), used: [...used] };
  };
  /** c: two buttons in a row, by what is drawn of them, nearer than 8 px. */
  const gaps = joined => {
    const out = found(), used = new Set();
    const drawn = controls().map(([, d]) => d).filter(d => { if (d.matches('input,select,textarea,summary')) return false; const s = getComputedStyle(d); return colour(s.backgroundColor)[3] > 0.02 || s.backgroundImage !== 'none' || (parseFloat(s.borderLeftWidth) > 0 && colour(s.borderLeftColor)[3] > 0.02) || /inset/.test(s.boxShadow); }).map(d => [d, d.getBoundingClientRect()]);
    for (const [e, a] of drawn) for (const [f, b] of drawn) {
      const gap = b.left - a.right, share = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (e === f || gap < -1 || gap > 7.5 || share < 0.5 * Math.min(a.height, b.height)) continue;
      const one = joined.findIndex(([sel, min]) => gap >= min - 0.5 && e.matches(sel) && f.matches(sel)); if (one >= 0) used.add(one); else out.add(e, `${name(e)}" and "${name(f)}`, `${Math.round(gap * 10) / 10} px apart`);
    }
    return { out: out.all(), used: [...used] };
  };
  /** d: text too close to what is behind it. The window is as tall as the page here, so every point is on it. */
  const faint = () => {
    const out = found(), css = new Map(), st = e => { if (!css.has(e)) { const s = getComputedStyle(e); css.set(e, { bg: s.backgroundColor, img: s.backgroundImage, clip: /text/.test(s.webkitBackgroundClip || s.backgroundClip), op: +s.opacity }); } return css.get(e); };
    const deep = new Map(), see = e => { if (!e) return 1; if (!deep.has(e)) deep.set(e, st(e).op * see(e.parentElement)); return deep.get(e); };
    const mid = b => [b.left + b.width / 2, b.top + b.height / 2], stops = img => (/gradient/.test(img) ? [...new Set(img.match(/(?:rgba?|color|oklab|oklch|lab|lch|hsla?)\([^()]*\)|#[0-9a-f]{3,8}/gi) || [])] : []);
    document.documentElement.classList.add('seeall');
    for (const { e, n, t, boxes, gray, field } of texts()) {
      if (e.closest(':disabled,[aria-disabled=true]')) continue;
      const s = getComputedStyle(e, gray ? '::placeholder' : null); let [x, y] = mid(boxes[0]), stack = document.elementsFromPoint(x, y), at = stack.indexOf(e);
      if (at < 0) { e.scrollIntoView({ block: 'center', inline: 'nearest' }); [x, y] = mid(field ? e.getBoundingClientRect() : of(n)[0]); stack = document.elementsFromPoint(x, y); at = stack.indexOf(e); }
      if (at < 0) { out.add(e, t.slice(0, 34), 'not to be seen where it is drawn'); continue; }
      const with_ = (c, k) => { const v = colour(c); return [v[0], v[1], v[2], v[3] * k]; };
      // Every layer from the text's own element down, a gradient as each of its colours.
      let back = [[0, 0, 0, 0]];
      for (const p of stack.slice(at)) {
        if (back.every(b => b[3] > 0.995)) break;
        const { bg, img, clip } = st(p), z = p.getBoundingClientRect(), f = getComputedStyle(p, '::before'), l = z.left + p.clientLeft + parseFloat(f.left), u = z.top + p.clientTop + parseFloat(f.top);
        const lay = (c, g) => { const cs = stops(g); if (cs.length) back = back.flatMap(b => cs.map(k => over(b, with_(k, see(p))))); back = back.map(b => over(b, with_(c, see(p)))); };
        // What it draws before its text (a pill, a band), then the element itself, each only where it is: its touch area may be all that is here.
        if (f.content !== 'none' && f.position === 'absolute' && x > l && x < l + parseFloat(f.width) && y > u && y < u + parseFloat(f.height)) lay(f.backgroundColor, f.backgroundImage);
        if (!clip && x >= z.left && x <= z.right && y >= z.top && y <= z.bottom) lay(bg, img);
      }
      // Text drawn in a gradient is as faint as its faintest colour.
      const inks = st(e).clip ? stops(st(e).img) : [e.ownerSVGElement ? s.fill : s.color], bold = +s.fontWeight >= 700, large = size(e) >= 24 || (bold && size(e) >= 18.66), need = large || !/[\p{L}\p{N}]/u.test(t) ? 3 : 4.5;
      const low = Math.min(...back.flatMap(b => { b = over(b, [255, 255, 255, 1]); return inks.map(c => ratio(over(with_(c, see(e) * (gray ? +s.opacity : 1)), b), b)); }));
      if (low < need - 0.005) out.add(e, t.slice(0, 34), `${Math.round(low * 100) / 100} to 1, needs ${need}${gray ? ', its gray' : ''}`);
    }
    document.documentElement.classList.remove('seeall');
    return out.all();
  };
  const first = JSON.stringify(window.__ironlog.state);
  const frame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
  window.__m = {
    /** A screen from the log the page opened with, every fold on it open. */
    async show(seed, prep) {
      const L = window.__ironlog, wait = ms => new Promise(r => setTimeout(r, ms)), m = document.getElementById('modal');
      L.ui.modal = null; m.hidden = true; L.ACT.tStop && document.getElementById('timer').hidden === false && L.ACT.tStop();
      L.toastHide && L.toastHide(); localStorage.removeItem('ironlog.v1.nudge');
      Object.assign(L.cloud, { on: false, status: '', err: '' });
      L.state = L.normalize(JSON.parse(first)); Object.assign(L.ui, { pages: [], away: null, todayDay: null, todayPart: null, todayAt: null, setQ: '', folds: {}, openItem: null, histOpen: null, dayFocus: undefined, bRoutine: null }); L.invalidate();
      seed(L); L.ui.tab = 'today'; L.invalidate(); L.render(); await frame();
      await prep(L, wait);
      await frame();
      for (let i = 0; i < 3; i++) { const shut = [...root().querySelectorAll('details:not([open])')]; if (!shut.length) break; shut.forEach(d => { d.open = true; }); await frame(); }
      return words(root().innerText + ' ' + document.getElementById('toast').innerText + ' ' + document.getElementById('timer').innerText);
    },
    async measure(px, narrow, joined) { document.documentElement.style.fontSize = px ? px + 'px' : ''; await frame(); const f = fit(), g = gaps(joined), r = reach(narrow); return { fit: f, reach: r.out, gaps: g.out, narrow: r.used, joined: g.used }; },
    async faint(theme) { document.documentElement.style.fontSize = ''; document.documentElement.dataset.theme = theme; await frame(); return faint(); },
    /** The height at which all of the screen shows at once, so few texts need a scroll. */
    tall: () => Math.min(12000, 200 + Math.max(...['html', 'body', '#page', '#view', '.sheet', '.sheet-scroll', '.sheet-scroll>*'].flatMap(q => [...document.querySelectorAll(q)].map(e => Math.ceil(e.scrollHeight / 0.8))))),
    unit: () => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--t'))
  };
};

(async () => {
  const P = await open(FILE, { w: 390, h: 844, touch: true, clock: TODAY + 'T10:00:00', rir: 'on' });
  const { page } = P;
  await page.evaluate(PAGE);
  const bad = { fit: new Map(), reach: new Map(), gaps: new Map(), faint: new Map(), fitBig: new Map(), reachBig: new Map() }, missed = [], used = { narrow: new Set(), joined: new Set() }, units = new Set(), kinds = new Set();
  // One fault of one element is one line, however many screens it is on: what it said, how bad, and where it was met.
  const note = (k, [el, whose, what], at) => { const l = bad[k].get(el) || bad[k].set(el, [new Set(), new Set(), new Set()]).get(el); l[0].add(`"${whose}"`); l[1].add(what); l[2].add(at); };
  const some = (s, n) => [...s].slice(0, n).join(', ') + (s.size > n ? ` and ${s.size - n} more` : '');
  const list = k => [...bad[k]].map(([el, [whose, what, at]]) => `${el}  ${some(what, 3)}: ${some(whose, 3)}  [${some(at, 3)}]`);
  for (const [screen, seed, prep, want] of ALL) {
    const said = await page.evaluate(`window.__m.show(L=>{${seed}},async(L,wait)=>{${prep}})`).catch(e => 'did not open: ' + e.message.split('\n')[0]);
    if (!want.test(said)) { missed.push(`${screen}: ${said.slice(0, 200)}`); continue; }
    kinds.add(await page.evaluate(() => (window.__ironlog.ui.modal || {}).kind));
    for (const [width, height] of SIZES) {
      await page.setViewportSize({ width, height });
      for (const px of [0, LARGEST]) {
        const r = await page.evaluate(a => window.__m.measure(...a), [px, NARROW, JOINED]);
        for (const k of ['narrow', 'joined']) r[k].forEach(i => used[k].add(i));
        for (const k of px ? ['fit', 'reach'] : ['fit', 'reach', 'gaps']) for (const x of r[k]) note(px ? k + 'Big' : k, x, `${screen} ${width}`);
        if (px) units.add(await page.evaluate(() => window.__m.unit()));
      }
    }
    await page.setViewportSize({ width: 390, height: await page.evaluate(() => window.__m.tall()) });
    for (const theme of ['light', 'dark']) for (const x of await page.evaluate(t => window.__m.faint(t), theme)) note('faint', [`${theme}: ${x[0]}`, x[1], x[2]], screen);
    await page.setViewportSize({ width: 390, height: 844 });
  }
  console.log(`${ALL.length} screens, each at ${SIZES.map(s => s.join('x')).join(', ')}`);
  ok(!missed.length, 'every screen opened in the state it is named for', missed);
  ok(!bad.fit.size, 'a. nothing wider than the phone, no text off its edge or cut off without an ellipsis', list('fit'));
  ok(!bad.reach.size, 'b. every control answers on 44 x 44 px at least, but for the narrow ones named here', list('reach'));
  ok(!bad.gaps.size, 'c. two buttons side by side have 8 px between them, but for the joined ones named here', list('gaps'));
  ok(!bad.faint.size, 'd. text stands out from what is behind it, in the dark and the light theme', list('faint'));
  ok(units.size === 1 && [...units][0] === 1.35, "e. the phone's largest text draws the app's 1.35 times as large", [...units].map(String));
  ok(!bad.fitBig.size, "e. a again, with the phone's text at its largest", list('fitBig'));
  ok(!bad.reachBig.size, "e. b again, with the phone's text at its largest", list('reachBig'));
  if (!ONLY) {
    ok(used.narrow.size === NARROW.length && used.joined.size === JOINED.length, 'b, c. every narrow or joined control named here is one still', [...NARROW.filter((_, i) => !used.narrow.has(i)), ...JOINED.filter((_, i) => !used.joined.has(i))].map(x => x[0]));
    const app = fs.readFileSync(path.join(__dirname, '../src/app/screens.ts'), 'utf8').split('export const SHEETS')[1].split('\n};')[0];
    const all = [...app.matchAll(/^ {2}(\w+): \{/gm)].map(m => m[1]), left = all.filter(k => !kinds.has(k));
    ok(all.length > 50 && !left.length, `every kind of sheet the app has was opened (${all.length})`, left);
  }
  // e. In the styles themselves: a size in pixels is one that doesn't grow with the phone's text.
  const css = fs.readFileSync(path.join(__dirname, '../src/02-style.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const fixed = [...css.matchAll(/([^{}]*)\{([^{}]*)\}/g)].flatMap(([, sel, body]) => body.split(';').filter(d => /^\s*(font|font-size)\s*:/.test(d) && /[\d.]px/.test(d.replace(/calc\([\d.]+\*var\(--t\)\)/g, ''))).map(d => `${sel.trim()} { ${d.trim()} }`));
  const inApp = fs.readdirSync(path.join(__dirname, '../src/app')).flatMap(f => (fs.readFileSync(path.join(__dirname, '../src/app', f), 'utf8').match(/font(-size)?:[^;"'`}]*\d(px|pt)[^;"'`}]*/g) || []).map(x => `${f}: ${x}`));
  ok(!fixed.filter(x => !FIXED.some(([s]) => x.startsWith(s + ' {'))).length && !inApp.length, 'e. no size of text is in fixed pixels but the ones named here', [...fixed, ...inApp]);
  ok(!P.errors.length, 'no page errors', P.errors);
  await P.browser.close();
  console.log(fails.length ? `\n${fails.length} FAILED` : '\nALL PASS');
  process.exit(fails.length ? 1 : 0);
})();
