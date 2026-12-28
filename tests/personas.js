// Lifters by persona (PENDING 349; V, 2026-10-15 and 16: acceptance testing
// organised by who uses the app). Every other comparison suite asks whether
// behaviour changed; this one asks whether it is right for the person using
// it, the way that person uses it: the session screen driven by taps and
// typing (the checkmark, the fields, the effort strip, Finish and its
// questions), and what a knowledgeable lifter expects checked from the rules
// in docs/EVIDENCE.md, worked out here rather than read from the app's own
// functions. Each persona's history is seeded as that lifter's own log;
// everything after it goes through the screen.
//   1  a first-time lifter: the Set up page, a ready-made routine, a first
//      session with nothing suggested (a tick waits for the weight), Finish,
//      what History, Today and Stats then say, and the same day a week later;
//   2  steady progress in pounds: double progression (every set at the top of
//      the range adds one step; short of it, beat last time's reps at the
//      load), a PR, and a heavier set that is not one;
//   3  back after six weeks off (V's case, 341): the first session back at
//      about 90% of the last working load with 2 or more in reserve, then
//      V's rules for the next sets and the next session (341 b, and since
//      r64 V's decision 1: a set back in the range whose estimate gives a
//      heavier load moves the next sets, a blank effort there read as 2 in
//      reserve);
//   4  in kilograms with effort as RPE: the strip reads RPE and stores RIR,
//      loads on the kilogram step, the plates per side, a PR in kilograms;
//   5  at home with bodyweight work: the bodyweight question, pull-ups with
//      no load moving by reps, an assisted lift moving by less help, a plank
//      in seconds, started ahead of the assisted lift and moved up;
//   6  the lifter who slips: a load of 0 on the bench (under the bar), a load
//      with a digit too many and reps typed as 105 are asked about and fixed
//      in place, − Set and Undo, a change of units mid-session (nothing
//      stored changes, no PR made of it), an edit from History that the next
//      session reads, a session deleted and restored;
//   7  a deload week with a superset and cardio: half the sets at about 90%
//      in whole steps, the rest timer after the pair, cardio saved, and the
//      week after reading its target from before the deload;
//   8  short on time: Short on time trims sets, nothing typed is lost, and a
//      lift done with fewer sets than usual repeats its target;
//   9  a gym change (r61, 343 7; 390 C): the leg press put on a new machine
//      from its menu's Machine sheet reads as a first session there (no grey
//      load from the old gym), the new gym's heavier numbers are no PR while
//      the squat, the same bar at either gym, keeps its target and its PR, and
//      the week after the leg press asks from the new gym's own session.
//  10  Pick for me, Limited equipment and Short on time (r62).
//  11  switching from notes, and reporting a problem (r63: import, the
//      account's sheets and problem reports moved): a new install imports
//      a notes app's workouts typed in pounds from the Set up page (each set
//      stored as typed, in kilograms, on its own date, matched to the
//      library's lifts), gets a routine made from them, adds a Strong
//      export (its RPE stored as RIR, its warm-up kept as one), and its first
//      session suggests last time's load or one step on; a report sent with
//      no connection leaves Sending within the sync's limit with words that
//      say so and the text kept, and goes when sent again; the owner's
//      inbox shows each report's text as written, with a ticket link only
//      to a real ticket. (Signing up with the email's code is
//      tests/accounts.js's, on the real account script and a stand-in
//      Supabase.)
//  13  an experienced lifter's push day (r66, PENDING 372 to 376): bench and
//      rows as a superset, each set ticked by its checkmark, the row's set
//      brought up after the bench's and the rest only after the pair; a drop
//      set added under the last bench set and done straight after it; the
//      rows ended a set early with Done, Skip; a seat note with a picture on
//      the bench; Finish saving what was done (the drop flagged, the rows
//      two sets); the week counting the drop as half a set; and the next
//      week the bench reading its three working sets, not the drop, and the
//      rows repeating their target, two sets of three being short of usual.
//  14  a lifter with no routine (r67, NEW-39 and NEW-40): a blank session
//      started from Today, each lift added as it comes and typed set by set;
//      the bench stopped a set short, and finishing the pulldown after it
//      leaves the screen at the pulldown rather than taking it back up to the
//      bench; Finish times it by the clock (50 minutes), keeps the two bench
//      sets and History says 50 min; the next day, yesterday's second
//      workout logged after the gym as a past workout with the 45 minutes it
//      took typed beside its date, saved and shown as 45 min; and a session
//      typed in on Today in 3 minutes after the gym, saved untimed with the
//      recap saying so, since no minutes were given and the clock's are not
//      how long it took.
//  15  a lifter who found the app text heavy (r69, V, 2026-11-03): three
//      days a week for five weeks, one session missed; a Monday session
//      started from Today, whose header says when it began and the minutes
//      left with the sets done counted by the bar alone (worked out here: the
//      sets of the day's plan), a set ticked moving it on; the check-in from
//      its button beside the date, answered by taps and saved with the
//      session by Finish; then Stats read by taps: adherence as sessions,
//      11 of the 12 the routine planned in the 4 full weeks before, with the
//      percentage a tap away (92%), and By region's weeks named short, in
//      full a tap away; read on down by a chip, the top bar has gone up with
//      the page and the section starts under the chips (NEW-138, 2.52).
//  16  a bad day on the bench and a small win on raises (r72, NEW-63, 387-B3 and 387-B4): after two weeks of 185 x
//      10 x 3, the bench's third set missed (0 reps ticked); finishing it brings the raises up in one glide, never
//      a jump to the session's title; 20 lb raises for 11 at 2 in reserve after 10 are a PR on the row, in the
//      toast, in the recap and in the counted list alike; and the next week the bench repeats its target, 31+ reps
//      at 185, as after any weaker session, and never asks more weight because of the miss; History then says the
//      session's one PR in gold and marks the raises, not the bench (2.33, ST-4).
//  17  back after ten years away (NEW-110, V 2026-11-10: an old best is entered, never made a goal, and new numbers
//      are seen as they come): a 315 x 1 from 2016 entered by Add an old best on Stats; Today and the session say
//      the bench is back after 10 years and ask no load from it; a first session at 135, then a week on the usual
//      step up from 135, never a share of 315; the recap says the best since you came back, the first session back
//      says none; All-time bests keeps 315 x 1 with its year and shows the best since you came back beside it.
//  19  dumbbells marked in kg at a gym in pounds (2.66, 390's Release B): two weeks of 185 lb bench and 50 lb
//      dumbbells; in the session, the dumbbells' LB tapped to KG: their rows ask the nearest load in kg, said so, the
//      bench stays in lb; the sets done as asked, the dumbbells first, which moves them up above the bench, and Finish;
//      History shows the dumbbells in kg and the bench in lb; and
//      the week after the dumbbells read last time in kg, nothing converted back, the bench in lb.
//  21  Sunset Coast (2.77.1): Style picked in Settings by a tap; Today's card with the sun and palms, Start in the
//      sunset gradient with dark text, and today in the week bar once trained; the rest timer a dusk strip that turns neon pink as rest ends; the
//      sets saved as typed; no sideways scroll at 320 px on any tab; kept after a reload; Standard again brings Ember back.
//  22  a split squat on a plate-loaded machine at one gym and a pin machine at another (2.80, 2026-11-29):
//      two weeks logged on the plate machine as the total in a Stack column; the lift's lb tapped, Plates: the column
//      says Total and the next load is 75 (a 2.5 lb plate a side), where the stack's 10 lb step held him at 70, with
//      nothing logged changed; Finish;
//      the next week a pin machine added at the other gym: the lift still reads plates (one setting for the lift), its lb
//      tapped, Stack; the week after, back on the plate machine by its name, Plates tapped again: 75 from its own
//      sessions; History as typed throughout.
//  23  breaks (2.83, NEW-283): after six straight weeks Today asks about a deload; Plan, 1 Week, Start: three
//      deload days at half the sets and about 90% in whole steps; it ends by itself and the squat reads its target from
//      before it; a holiday planned on the calendar; Wednesday missed and its Push carried over to Thursday; the rest
//      week's card; back, an 8-week streak and 9 of 9 adherence over the rest week; a knee flagged on the body holds the
//      squat at 225; asked after a week, Ease Back In: 2 sets at 200 once, then 230 the week after.
// Run on r59 (`node tests/personas.js baselines/r59.html`) to see which of
// these the build before already got wrong. PERSONAS=1,3 runs some of them.
const { open, engine, touchDriver, placeOf, wkOp } = require('./h');
let browser;
const FILE = process.argv[2] || process.env.IRONLOG_FILE || 'index.html';
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 1200) : ''); } else console.log('ok  ', m); return !!c; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const ONLY = process.env.PERSONAS ? process.env.PERSONAS.split(',') : null;
const run = n => !ONLY || ONLY.includes(String(n));
const LB = 0.45359237;
const addD = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);

/* A phone whose clock can be moved: the day a session is done is the day
   the clock says, as on a phone. */
async function phone(start, o = {}) {
  const setup = async ctx => { if (o.init) await ctx.addInitScript(o.init); await ctx.addInitScript(`(()=>{const R=Date;let off=new R(${JSON.stringify(start + 'T09:00:00')}).getTime()-R.now();window.__setClock=t=>{off=new R(t).getTime()-R.now();};class D extends R{constructor(...a){if(a.length)super(...a);else super(R.now()+off);}static now(){return R.now()+off;}}window.Date=D;})()`); };
  const P = await open(FILE, { browser, realStarter: !!o.realStarter, setup, w: 390, h: 844, touch: !!o.touch });
  const page = P.page;
  const ev = (f, a) => page.evaluate(f, a);
  const sel = (f, b, s) => `#view .sg input[data-f="${f}"][data-b="${b}"][data-s="${s}"]`;
  const h = {
    P, page, ev, sel,
    // The day moves on; the page is drawn as it would be when the phone is picked up.
    day: async d => { await ev(t => { window.__setClock(t); const L = window.__ironlog; L.invalidate(); L.render(); }, d + 'T09:00:00'); await wait(100); },
    // A field typed into as a thumb does: focus, the old text replaced, then left (the change).
    type: async (f, b, s, v) => { const q = sel(f, b, s); await page.click(q); await page.fill(q, ''); await page.keyboard.type(String(v)); await ev(() => { const a = document.activeElement; if (a && a.blur) a.blur(); }); await wait(60); },
    tick: async (b, s) => { await page.click(`#view [data-act="sDone"][data-b="${b}"][data-s="${s}"]`); await wait(120); },
    // Where an exercise is in the workout, once none is due to move up (h.js settled says why a suite waits).
    at: id => placeOf(page, id),
    // The effort strip: its button on the row, then the number.
    // Whether the row has the button (a lift with no effort reading, a timed hold, has none).
    effort: async (b, s, v) => { const q = `#view [data-act="rirOpen"][data-b="${b}"][data-s="${s}"]`; if (!(await page.$(q))) return false; await page.click(q); await wait(80); await page.click(`#view [data-act="rirPick"][data-b="${b}"][data-s="${s}"][data-v="${v}"]`); await wait(80); return true; },
    draft: () => ev(() => JSON.parse(JSON.stringify(window.__ironlog.state.draft))),
    // What a row shows: the load typed or in grey, the reps typed or in grey.
    row: (b, s) => ev(q => { const w = document.querySelector(q[0]), r = document.querySelector(q[1]); return { w: w ? w.value || w.placeholder : null, wTyped: w ? w.value : null, r: r ? r.value || r.placeholder : null }; }, [sel('w', b, s), sel('r', b, s)]),
    text: () => ev(() => document.getElementById('view').innerText),
    toast: () => ev(() => { const t = document.getElementById('toast'); return t && !t.hidden ? t.innerText.trim() : ''; }),
    quiet: () => ev(() => { const t = document.getElementById('toast'); if (t) t.hidden = true; }),
    // Today's start card, as the lifter taps it.
    start: async () => { await page.click('#view .hero [data-act="startSession"]:not([data-light="1"])'); await wait(150); },
    /* "Complete Workout", answered as one who means to save what was done. 3.0 asks on one sheet where 2.98 asked a
       question at a time, and the answers are the same ones: with sets left empty, "Save N Sets" (2.98: "Finish Now",
       or "Mark Them Done and Save" where some of them held reps); with every set left holding reps and no checkmark,
       "Save Only What's Done" (2.98: "Save Without Them"); sets that look like warm-ups are kept as typed. */
    finish: async () => {
      await page.click('#view [data-act="finish"]'); const asked = [];
      for (let k = 0; k < 6; k++) {
        await wait(120);
        const q = await ev(() => {
          const L = window.__ironlog, m = L.ui.modal; if (!m) return null;
          if (m.kind !== 'finish') return { kind: m.kind, title: m.title || '' };
          const left = (L.state.draft ? L.state.draft.ex : []).flatMap(b => b.sets.filter(x => !x.done && !x.warm));
          const typed = left.filter(x => x.r !== '' && x.r != null).length;
          return { kind: m.kind, title: [...document.querySelectorAll('#finH, #finN, #modal .rv .m')].map(e => e.textContent.trim()).join(' · '), only: !!typed && typed === left.length && !!document.querySelector('#modal [data-act="finDone"]') };
        });
        if (!q || (q.kind !== 'confirm' && q.kind !== 'finish')) break;
        asked.push(q.title);
        await page.click(q.kind === 'finish' ? (q.only ? '#modal [data-act="finDone"]' : '#modal [data-act="finSave"]') : '#modal [data-act="mAlt"]');
      }
      await wait(150);
      const m = await ev(() => { const L = window.__ironlog; const m = L.ui.modal; const t = m && document.getElementById('modal') ? document.getElementById('modal').innerText : ''; if (m) L.ACT.mClose(); return { kind: m && m.kind, text: t }; });
      return { asked, recap: m };
    }
  };
  return h;
}

/* A lifter's own log, seeded in the unit they type in: a routine of the days
   given (each lift as [exId, sets, repMin, repMax, RIR, rest, step, superset]),
   and sessions on those days (each lift as [exId, sets as [load, reps, RIR]]),
   loads stored in kilograms as the app stores them. */
const seed = (H, o) => H.ev(o => {
  const L = window.__ironlog; const S = L.state; const LB = 0.45359237;
  const kg = v => (v == null ? null : o.unit === 'kg' ? v : v * LB);
  S.settings.onboarded = true; S.settings.unit = o.unit; S.settings.autoDone = false;
  if (o.rirScale) S.settings.rirScale = o.rirScale;
  const R = { id: 'R1', name: o.name || 'Mine', schedule: 'weekly', days: o.days.map(d => ({ id: d.id, name: d.name, ...(d.rest ? { rest: true } : {}), items: d.items.map(([exId, sets, repMin, repMax, rir, rest, inc, ss], k) => ({ uid: d.id + k, exId, sets, repMin, repMax, rir, rest, inc: kg(inc), ss: ss || null })) })) };
  S.routines = [R]; S.activeRoutineId = 'R1';
  S.sessions = o.sessions.map((x, i) => { const di = o.days.findIndex(d => d.id === x.day); const day = o.days[di]; return { id: 'h' + i, date: x.date, dayIdx: di, dayId: day.id, dayName: day.name, routineId: 'R1', notes: '', ex: x.ex.map(([exId, sets]) => { const it = day.items.find(y => y[0] === exId); return { exId, rr: [it[2], it[3]], sets: sets.map(([w, r, rir]) => ({ w: kg(w), r, rir: rir == null ? null : rir, warm: false, drop: false })) }; }) }; });
  S.bodyweights = (o.bw || []).map(([date, w], i) => ({ id: 'w' + i, date, kg: kg(w) }));
  L.state = L.normalize(S);
  // A step set on a lift, as the Plan editor sets it (o.steps, in the unit): it comes before the default by equipment (r68).
  for (const [id, v] of Object.entries(o.steps || {})) { const e = L.state.exercises.find(x => x.id === id); if (e) e.inc = kg(v); }
  L.invalidate(); L.saveNow(); L.ui.tab = 'today'; L.render();
}, o);
// Last time's set beside a row, as shown (100×8).
const lastCell = (H, b, s) => H.ev(([b, s]) => { const btn = document.querySelector(`#view [data-act="sDone"][data-b="${b}"][data-s="${s}"]`); const ls = btn && btn.closest('.sg') && btn.closest('.sg').querySelector('.ls'); return ls ? ls.innerText.replace(/\s+/g, '') : null; }, [b, s]);
// The effort strip opened on a row and a number tapped by its label (an RPE on the RPE scale).
const effortByLabel = async (H, b, s, label) => { await H.page.click(`#view [data-act="rirOpen"][data-b="${b}"][data-s="${s}"]`); await wait(80); const v = await H.ev(([b, s, label]) => { const x = [...document.querySelectorAll(`#view [data-act="rirPick"][data-b="${b}"][data-s="${s}"]`)].find(e => e.textContent.trim() === label); if (x) x.click(); return x ? x.dataset.v : null; }, [b, s, String(label)]); await wait(80); return v; };

// The end of the run: the browser closed and the count said.
async function finish() {
  await browser.close();
  console.log(fails.length ? `\n${fails.length} FAILED` : '\nALL PASS');
  process.exit(fails.length ? 1 : 0);
}

(async () => {
  browser = await engine.launch();
  // ---- 1. A first-time lifter.
  if (run(1)) {
    const T0 = '2026-10-05'; // a Monday
    const H = await phone(T0, { realStarter: true });
    const { ev, page } = H;
    const t0 = await H.text();
    // 3.0's first page asks one thing, how to start; its first way in is "Pick a Routine", which asks the days a week and lists the routines that fit.
    const way = await ev(() => (document.querySelector('#obPage [data-act="obDays"]') || {}).textContent || '');
    ok(/^Pick a Routine$/.test(way), '1. a new install opens on the Set up page', t0.slice(0, 200));
    await page.click('#view [data-act="obDays"]'); await wait(150);
    await page.click('#view [data-act="tplPick"][data-k="full3"]'); await page.click('#modal [data-act="whenAny"]'); await wait(200);
    const R = await ev(() => { const L = window.__ironlog; const R = L.state.routines.find(r => r.id === L.state.activeRoutineId); return { name: R.name, day: R.days.find(d => !d.rest && d.items.length) }; });
    ok(R.name === 'Full body, 3 days', '1. the routine picked is the one in use', R.name);
    const t1 = await H.text();
    ok(t1.toLowerCase().includes(R.day.name.toLowerCase()), `1. Today offers its first day (${R.day.name})`, t1.slice(0, 300));
    await H.start();
    let d = await H.draft();
    ok(d && d.ex.map(b => b.exId).join() === R.day.items.map(i => i.exId).join(), '1. the session holds the day\'s exercises, in order', d && d.ex.map(b => b.exId));
    // A new lifter is not asked to rate his sets (V, 2026-12-03): reps in reserve off, auto-mark on, no RIR on the workout.
    const noRir = await ev(() => ({ s: (({ rirMode, autoDone }) => ({ rirMode, autoDone }))(window.__ironlog.state.settings), boxes: document.querySelectorAll('#view [data-f="rir"]').length, text: /\bRIR\b|\bRPE\b/.test(document.getElementById('view').innerText) }));
    ok(noRir.s.rirMode === 'off' && noRir.s.autoDone === true && !noRir.boxes && !noRir.text, '1. a new lifter starts with reps in reserve off and auto-mark on: no RIR box or word on the workout', noRir);
    // Nothing is suggested before anything is logged: no load in grey on any lift that takes one.
    const lifts = await ev(() => { const L = window.__ironlog; return L.state.draft.ex.map((b, i) => { const e = L.EX(b.exId); return { i, id: b.exId, bw: !!e.bw, timed: !!e.timed, equip: e.equip, sets: b.sets.length, plan: b.plan }; }); });
    const loaded = lifts.filter(x => !x.bw && !x.timed);
    const greys = [];
    for (const x of loaded) greys.push((await H.row(x.i, 0)).w);
    ok(loaded.length && greys.every(g => !/\d/.test(g || '')), '1. no load is suggested on a first session', greys);
    // A tick before any weight is typed is refused (344).
    const L0 = loaded[0];
    await H.type('r', L0.i, 0, L0.plan.repMin + 1);
    await H.quiet(); await H.tick(L0.i, 0);
    d = await H.draft();
    ok(!d.ex[L0.i].sets[0].done && (await H.toast()) === 'Add the weight first', '1. a tick with no weight is refused: "Add the weight first"', d.ex[L0.i].sets[0]);
    // Every set of every lift typed and ticked, as the lifter does: a load by equipment, reps one over the bottom of the range
    // (2 in reserve where the workout asks, which it does not with reps in reserve off).
    const LOAD = { barbell: 65, dumbbell: 30, machine: 80, cable: 40, smith: 65, other: 25 };
    const typed = [];
    for (const x of lifts) {
      for (let s = 0; s < x.sets; s++) {
        const w = x.bw || x.timed ? null : (LOAD[x.equip] || 40);
        const r = x.plan.repMin + 1;
        if (w != null) await H.type('w', x.i, s, w);
        await H.type('r', x.i, s, r);
        const rir = (await H.effort(x.i, s, 2)) ? 2 : null;
        await H.tick(x.i, s);
        typed.push({ b: x.i, s, id: x.id, w, r, rir });
      }
    }
    d = await H.draft();
    const notDone = typed.filter(t => !d.ex[t.b].sets[t.s].done);
    ok(!notDone.length, '1. every set typed is ticked', notDone.slice(0, 3));
    const fin = await H.finish();
    ok(fin.recap.kind === 'recap', '1. Finish saves and shows the recap', fin);
    ok(/Want to log how many reps you had left in each set\? Turn on Reps in Reserve\./.test(fin.recap.text), '1. the recap of the first workout says reps in reserve can be turned on', fin.recap.text);
    const saved = await ev(() => { const L = window.__ironlog; return { draft: !!L.state.draft, ss: L.state.sessions.map(s => ({ date: s.date, ex: s.ex.map(b => ({ exId: b.exId, sets: b.sets.map(x => [x.w, x.r, x.rir, !!x.warm]) })) })) }; });
    ok(!saved.draft && saved.ss.length === 1 && saved.ss[0].date === T0, '1. one session saved, today', saved.ss.map(s => s.date));
    const lostSets = typed.filter(t => { const b = saved.ss[0] && saved.ss[0].ex.find(e => e.exId === t.id); const x = b && b.sets[t.s]; return !x || x[1] !== t.r || x[2] !== t.rir || (t.w == null ? !(x[0] == null || x[0] === 0) : Math.abs(x[0] / LB - t.w) > 1e-6); });
    ok(!lostSets.length, '1. every set saved as typed: load, reps and RIR', lostSets.slice(0, 3));
    // What the week says: with reps in reserve off every working set is a hard set (with it on, RIR 3 or less, Robinson 2024).
    // Sections start folded; opened as a tap on each title opens it.
    const opened = () => ev(() => { document.querySelectorAll('#view details:not([open]) > summary').forEach(x => x.click()); return document.getElementById('view').innerText; });
    await ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); });
    await wait(80);
    const t2 = await opened();
    // 3.0 (docs/GLOSSARY.md, weekly sets): the ring says the week's workouts, "1/3" over "week", and This Week its sets, "Weekly Sets" then "13 of 40"; 2.98 said "1 of 3 sessions" and "13 hard sets logged".
    const m = t2.match(/\b(\d+)\/(\d+)\nWEEK\n[\s\S]*?Weekly Sets[^\n]*\n([\d.]+) of [\d.]+\n/);
    ok(m && +m[1] === 1 && +m[3] === typed.length, `1. Today's week: 1 session, ${typed.length} hard sets`, m ? m[0] : t2.slice(0, 1500));
    // Chest this week: 1 for a set where chest is the lift's main muscle, a half where it helps (Pelland 2025).
    const chest = await ev(ids => { const L = window.__ironlog; return ids.reduce((a, id) => { const e = L.EX(id); return a + (e.primary === 'chest' ? 1 : (e.secondary || []).includes('chest') ? 0.5 : 0); }, 0); }, typed.map(t => t.id));
    // Chest this week, by a tap on the muscle map (Stats reads 4 weeks from 2.90; this week is Today's).
    await ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.ui.mapSrc = 'week'; L.ui.folds['today:map'] = true; L.render(); });
    await wait(80);
    // The chest is two shapes with the sternum between them, so the tap goes on one of them, as a finger would.
    await page.locator('#view [data-act="mapSel"][data-m="chest"] > :not(title)').first().click(); await wait(120);
    const cm = await ev(() => { const d = document.querySelector('.bm-detail p'); const m = d && /([\d.]+) sets? so far this week/.exec(d.textContent); return m ? +m[1] : null; });
    ok(cm != null && Math.abs(+cm - chest) < 1e-9, `1. the map: chest this week is ${chest} (1 a direct set, a half a helping one)`, cm != null ? cm : await ev(() => (document.querySelector('.bm-detail') || {}).textContent));
    // A week later, the same day: last time's loads in grey, last time's sets beside each row, and reps to beat (the sets were inside the range).
    await H.day(addD(T0, 7));
    await ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); });
    const R1 = await ev(() => { const L = window.__ironlog; const R = L.state.routines.find(r => r.id === L.state.activeRoutineId); return R.days.findIndex(d => !d.rest && d.items.length); });
    await ev(di => window.__ironlog.ACT.startSession({ dataset: { day: String(di) } }), R1);
    await wait(150);
    d = await H.draft();
    const off = [];
    for (const x of loaded) {
      const t = typed.find(y => y.b === x.i && y.s === 0);
      const rw = await H.row(x.i, 0);
      const last = await ev(([b]) => { const r = document.querySelectorAll(`#view .sg`); const btn = document.querySelector(`#view [data-act="sDone"][data-b="${b}"][data-s="0"]`); const row = btn && btn.closest('.sg'); const ls = row && row.querySelector('.ls'); return ls ? ls.innerText.replace(/\s+/g, '') : null; }, [x.i]);
      const tg = d.ex[x.i].tgt;
      if (Number(rw.w) !== t.w || last !== `${t.w}×${t.r}` || !tg || tg.kind !== 'reps' || tg.total !== t.r * x.sets) off.push({ id: x.id, grey: rw.w, last, tgt: tg, want: { w: t.w, last: `${t.w}×${t.r}`, total: t.r * x.sets } });
    }
    ok(!off.length, '1. a week later: last time\'s load in grey, its set beside the row, and its reps to beat at that load', off.slice(0, 3));
    ok(!H.P.errors.length, '1. no page errors', H.P.errors);
    await H.P.ctx.close();
  }

  // ---- 2. Steady progress, in pounds.
  if (run(2)) {
    const T0 = '2026-10-12';
    const H = await phone(T0);
    const { ev } = H;
    // A routine of one day: bench press 3 x 6-10 at 1 in reserve, 5 lb a step (set on the lift, as the Plan editor
    // sets it; the default by equipment, 10 lb, is tests/r68.js section 4); two sessions logged.
    await ev(([T0]) => {
      const L = window.__ironlog; const S = L.state; const LB = 0.45359237;
      S.settings.onboarded = true; S.settings.unit = 'lb'; S.settings.autoDone = false;
      const R = { id: 'Rp', name: 'Bench', schedule: 'weekly', days: [{ id: 'Dp', name: 'Push', items: [{ uid: 'u1', exId: 'bench', sets: 3, repMin: 6, repMax: 10, rir: 1, rest: 120, inc: 5 * LB, ss: null }] }] };
      S.routines = [R]; S.activeRoutineId = 'Rp';
      const day = R.days[0];
      const mk = (id, date, sets) => ({ id, date, dayIdx: 0, dayId: 'Dp', dayName: 'Push', routineId: 'Rp', notes: '', ex: [{ exId: 'bench', rr: [6, 10], sets: sets.map(([w, r, rir]) => ({ w: w * LB, r, rir, warm: false, drop: false })) }] });
      const add = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
      S.sessions = [mk('s1', add(T0, -14), [[135, 9, 1], [135, 8, 1], [135, 8, 1]]), mk('s2', add(T0, -7), [[135, 10, 1], [135, 10, 1], [135, 10, 1]])];
      L.state = L.normalize(S); L.state.exercises.find(x => x.id === 'bench').inc = 5 * LB; L.invalidate(); L.saveNow(); L.ui.tab = 'today'; L.render();
    }, [T0]);
    await H.start();
    let d = await H.draft();
    // Every set reached the top of the range (10) at the target: one step more, 140 (the step costs about a rep at 10, not a large one).
    const r0 = await H.row(0, 0);
    ok(Number(r0.w) === 140 && d.ex[0].tgt && d.ex[0].tgt.kind === 'load', '2. every set at the top of the range: the next session adds one step, 140 lb', { grey: r0.w, tgt: d.ex[0].tgt, hint: d.ex[0].hint });
    // Done at 140 for 8, 7, 7: short of the top, so next time the reps at 140 are to beat (22, and the target says 23).
    for (const [s, r] of [[0, 8], [1, 7], [2, 7]]) { await H.type('r', 0, s, r); await H.effort(0, s, 1); await H.tick(0, s); }
    await H.finish();
    await H.day(addD(T0, 7));
    await H.start();
    d = await H.draft();
    const r1 = await H.row(0, 0);
    ok(Number(r1.w) === 140 && d.ex[0].tgt && d.ex[0].tgt.kind === 'reps' && d.ex[0].tgt.total === 22, '2. short of the top at the new load: the same load, last time\'s 22 reps to beat', { grey: r1.w, tgt: d.ex[0].tgt });
    ok(/2[23]/.test(await H.text()), '2. the screen names the reps to beat', (await H.text()).match(/[^\n]*(beat|Beat)[^\n]*/));
    // A heavier first set that beats every earlier set's estimate is a PR, said once, on the row and in a toast.
    await H.type('w', 0, 0, 150); await H.type('r', 0, 0, 8); await H.effort(0, 0, 1); await H.quiet(); await H.tick(0, 0);
    const pr = await ev(() => { const b = document.querySelector('#view [data-act="sDone"][data-b="0"][data-s="0"]'); const row = b && b.closest('.sg'); return { pr: row && row.dataset.pr, toast: (document.getElementById('toast') || {}).innerText }; });
    ok(!!pr.pr && /PR|best/i.test(pr.toast || ''), '2. 150 x 8 at 1 in reserve beats every earlier set: a PR on the row and in a toast', pr);
    // A heavier set that is not stronger (155 x 2) is not a PR (r58: Heaviest yet).
    await H.type('w', 0, 1, 155); await H.type('r', 0, 1, 2); await H.effort(0, 1, 1); await H.quiet(); await H.tick(0, 1);
    const pr2 = await ev(() => { const b = document.querySelector('#view [data-act="sDone"][data-b="0"][data-s="1"]'); const row = b && b.closest('.sg'); return { pr: row && row.dataset.pr || null, toast: (document.getElementById('toast') || {}).innerText || '' }; });
    ok(!/^PR|New best/.test(pr2.toast) && pr2.pr !== 'Best', '2. 155 x 2, heavier but weaker, is not a PR', pr2);
    ok(!H.P.errors.length, '2. no page errors', H.P.errors);
    await H.P.ctx.close();
  }

  // ---- 3. Back after six weeks off (V on the live r56.1, 341).
  if (run(3)) {
    const T0 = '2026-10-19';
    const seed = async H => H.ev(([T0]) => {
      const L = window.__ironlog; const S = L.state; const LB = 0.45359237;
      S.settings.onboarded = true; S.settings.unit = 'lb'; S.settings.autoDone = false;
      const R = { id: 'Rb', name: 'Chest', schedule: 'weekly', days: [{ id: 'Db', name: 'Chest', items: [{ uid: 'u1', exId: 'bench', sets: 3, repMin: 6, repMax: 10, rir: 1, rest: 120, inc: 5 * LB, ss: null }] }] };
      S.routines = [R]; S.activeRoutineId = 'Rb';
      const mk = (id, date, sets) => ({ id, date, dayIdx: 0, dayId: 'Db', dayName: 'Chest', routineId: 'Rb', notes: '', ex: [{ exId: 'bench', rr: [6, 10], sets: sets.map(([w, r, rir]) => ({ w: w * LB, r, rir, warm: false, drop: false })) }] });
      const add = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
      // Three sessions at 185, the last six weeks ago.
      S.sessions = [mk('b1', add(T0, -56), [[185, 8, 1], [185, 7, 1], [185, 7, 1]]), mk('b2', add(T0, -49), [[185, 8, 1], [185, 8, 1], [185, 7, 1]]), mk('b3', add(T0, -42), [[185, 8, 1], [185, 8, 1], [185, 7, 1]])];
      // 5 lb a step, set on the lift (the climb on the default 10 lb step is tests/r68.js section 4).
      L.state = L.normalize(S); L.state.exercises.find(x => x.id === 'bench').inc = 5 * LB; L.invalidate(); L.saveNow(); L.ui.tab = 'today'; L.render();
    }, [T0]);
    // The first session back: about 90% of 185 (166.5), down to the step, 165, with 2 or more in reserve (Bosquet 2013; r34.2).
    {
      const H = await phone(T0); await seed(H); await H.start();
      const d = await H.draft(); const r0 = await H.row(0, 0);
      ok(Number(r0.w) === 165 && /Back after 6 weeks/.test(d.ex[0].hint) && /2 or more reps in reserve/.test(d.ex[0].hint), '3. first session back: 165 lb (90% of 185, down to the step), 2 or more in reserve', { grey: r0.w, hint: d.ex[0].hint });
      // 165 x 10 at 3 in reserve: the set says 185 is in reach again. The next sets aim at the bottom of the range with 2 in reserve (V's rule 4): 185 for 6.
      await H.type('r', 0, 0, 10); await H.effort(0, 0, 3); await H.tick(0, 0);
      const a = await H.draft(); const r1 = await H.row(0, 1);
      ok(Number(r1.w) === 185 && a.ex[0].adj && a.ex[0].adj.r === 6, '3. 165 x 10 at 3 in reserve: the next sets go to 185 for 6 (341 b, rule 4)', { grey: r1.w, adj: a.ex[0].adj });
      ok(!H.P.errors.length, '3. no page errors (a)', H.P.errors);
      await H.P.ctx.close();
    }
    {
      const H = await phone(T0); await seed(H); await H.start();
      // 165 x 6 at 3 in reserve: the next sets go to 170 (V's rule 4).
      await H.type('r', 0, 0, 6); await H.effort(0, 0, 3); await H.tick(0, 0);
      const a = await H.draft(); const r1 = await H.row(0, 1);
      ok(Number(r1.w) === 170, '3. 165 x 6 at 3 in reserve: the next sets go to 170 (341 b, rule 4)', { grey: r1.w, adj: a.ex[0].adj });
      await H.P.ctx.close();
    }
    {
      const H = await phone(T0); await seed(H); await H.start();
      // The case V decided (decision 1, r64): 165 x 10 rated 2 in reserve, as the return asked. 12 to failure, Epley 165 x (1 + 12/30) = 231.0;
      // the bottom of the range with 2 in reserve is 8 to failure: 231.0 x 29/36 = 186.1, past 185, so 185; there 37 - 36 x 185/231.0 = 8.17 to failure, less 2: 6.
      await H.type('r', 0, 0, 10); await H.effort(0, 0, 2); await H.tick(0, 0);
      const a = await H.draft(); const r1 = await H.row(0, 1);
      ok(Number(r1.w) === 185 && a.ex[0].adj && a.ex[0].adj.r === 6, '3. 165 x 10 at 2 in reserve: the next sets go to 185 for 6 (decision 1; r63: they stayed at 165)', { grey: r1.w, adj: a.ex[0].adj });
      await H.P.ctx.close();
    }
    {
      const H = await phone(T0); await seed(H); await H.start();
      /* Done as asked: 165 x 8, 8, 8, effort not rated. Set 1 read as 2 in reserve (decision 1, r64) is 10 to failure, 165 x 36/27 = 220.0;
         the bottom of the range with 2 in reserve, 8 to failure: 220.0 x 29/36 = 177.2, so 175; there 37 - 36 x 175/220.0 = 8.36, less 2: 6.
         The lifter keeps 165, as the return asked, and the next session asks what the return's estimate gives at the usual 8 reps and the
         planned 1 in reserve, up to 185: 220.0 x 28/36 = 171.1, so 170 (rule 5, decision 1). */
      await H.type('r', 0, 0, 8); await H.tick(0, 0);
      const up = await H.draft(); const u1 = await H.row(0, 1);
      ok(Number(u1.w) === 175 && up.ex[0].adj && up.ex[0].adj.r === 6, '3. 165 x 8 unrated, read as 2 in reserve: the next sets go to 175 for 6 (decision 1; r63: they stayed at 165)', { grey: u1.w, adj: up.ex[0].adj });
      if (await H.page.$('#view [data-act="adjKeep"][data-b="0"]')) { await H.page.click('#view [data-act="adjKeep"][data-b="0"]'); await wait(120); }
      const kept = await H.row(0, 1);
      ok(Number(kept.w) === 165, '3. Keep 165: the next sets go back to 165', kept);
      for (const s of [1, 2]) { await H.type('r', 0, s, 8); await H.tick(0, s); }
      const before = await H.draft();
      await H.finish();
      await H.day(addD(T0, 7)); await H.start();
      const d = await H.draft(); const r0 = await H.row(0, 0);
      ok(Number(r0.w) === 170, '3. done as asked (165 x 8 x 3, unrated): the next session asks 170 (341 b, rule 5), not 165 again', { grey: r0.w, tgt: d.ex[0].tgt, hint: d.ex[0].hint, ticked: before.ex[0].sets.map(s => [s.w && Math.round(s.w / LB), s.r, s.done]) });
      ok(!H.P.errors.length, '3. no page errors (c)', H.P.errors);
      await H.P.ctx.close();
    }
    {
      /* The way back at full strength (V's decision 1, r64), by taps: the return 165 x 10 x 3 at 2 in reserve (the next sets kept at
         165), then each session's sets as a full-strength lifter does them. The usual reps before the break are 8 at 1 in reserve, 9 to failure:
           165 x 10 at 2, 12 to failure, Epley 231.0; x 28/36 = 179.7: 175 next;
           175 x 9 at 1, 10 to failure, Brzycki 175 x 36/27 = 233.3; x 28/36 = 181.5: 180 next;
           180 x 9 at 1, 10 to failure, 240.0; x 28/36 = 186.7, past 185: 185 next, the load from before the break. */
      const H = await phone(T0); await seed(H);
      const sess = async (day, r, rir) => {
        await H.day(day); await H.start();
        const g = Number((await H.row(0, 0)).w);
        for (const s of [0, 1, 2]) {
          await H.type('r', 0, s, r); await H.effort(0, s, rir); await H.tick(0, s);
          if (await H.page.$('#view [data-act="adjKeep"][data-b="0"]')) { await H.page.click('#view [data-act="adjKeep"][data-b="0"]'); await wait(120); }
        }
        await H.finish();
        return g;
      };
      // The routine's chest day is a Monday: a session a week.
      const asked = [await sess(T0, 10, 2), await sess(addD(T0, 7), 9, 1), await sess(addD(T0, 14), 9, 1)];
      await H.day(addD(T0, 21)); await H.start();
      asked.push(Number((await H.row(0, 0)).w));
      ok(asked.join() === '165,175,180,185', '3. back at full strength by taps: 165, then 175, 180 and 185 (decision 1; r63: 165, 175, 175, 175)', asked);
      ok(!H.P.errors.length, '3. no page errors (d)', H.P.errors);
      await H.P.ctx.close();
    }
  }

  // ---- 4. Kilograms, effort as RPE.
  if (run(4)) {
    const T0 = '2026-10-19';
    const H = await phone(T0);
    await seed(H, { unit: 'kg', rirScale: 'rpe', days: [{ id: 'D1', name: 'Legs', items: [['backSquat', 3, 6, 10, 2, 180, 2.5]] }], sessions: [{ date: addD(T0, -14), day: 'D1', ex: [['backSquat', [[100, 8, 2], [100, 8, 2], [100, 8, 2]]]] }, { date: addD(T0, -7), day: 'D1', ex: [['backSquat', [[100, 8, 2], [100, 8, 2], [100, 8, 2]]]] }] });
    await H.start();
    let d = await H.draft();
    const r0 = await H.row(0, 0);
    ok(Number(r0.w) === 100 && d.ex[0].tgt && d.ex[0].tgt.kind === 'reps' && d.ex[0].tgt.total === 24, '4. 100 kg x 8 x 3 inside 6-10: the same 100 kg, 24 reps to beat', { grey: r0.w, tgt: d.ex[0].tgt });
    // The strip reads RPE; RPE 8 is stored as 2 in reserve (RPE = 10 - RIR).
    await H.type('r', 0, 0, 9);
    const v = await effortByLabel(H, 0, 0, 8);
    d = await H.draft();
    ok(v === '2' && d.ex[0].sets[0].rir === 2, '4. RPE 8 tapped is stored as 2 in reserve', { v, rir: d.ex[0].sets[0].rir });
    await H.tick(0, 0);
    // 102.5 kg typed on the 20 kg bar. The plates line read here is gone (2.42, NEW-103: V removed the plates line and its Small plates toggle; tests/r88.js holds that neither is drawn).
    await H.type('w', 0, 1, 102.5);
    await H.type('r', 0, 1, 9); await effortByLabel(H, 0, 1, 8); await H.quiet(); await H.tick(0, 1);
    const t = await H.toast();
    ok(/kg/.test(t) && /PR|best/i.test(t), '4. 102.5 x 9 at RPE 8 is a new best, said in kilograms', t);
    ok(!H.P.errors.length, '4. no page errors', H.P.errors);
    await H.P.ctx.close();
  }

  // ---- 5. At home, bodyweight work.
  if (run(5)) {
    const T0 = '2026-10-19';
    const H = await phone(T0);
    await seed(H, { unit: 'lb', days: [{ id: 'D1', name: 'Home', items: [['pullup', 3, 5, 10, 1, 120, 5], ['assistPullup', 3, 6, 10, 1, 90, 5], ['plank', 3, 30, 60, 1, 60, 5]] }], sessions: [{ date: addD(T0, -7), day: 'D1', ex: [['pullup', [[null, 8, 1], [null, 7, 1], [null, 6, 1]]], ['assistPullup', [[-40, 10, 1], [-40, 10, 1], [-40, 10, 1]]], ['plank', [[null, 45, null], [null, 45, null], [null, 40, null]]]] }] });
    /* 3.0 asks for a first weigh-in once, on Today, where a bodyweight lift is planned, and the workout opened after it
       does not ask the same again (tests/said.js, "with a pull-up planned and no weigh-in, Today asks for the
       bodyweight"); 2.98 asked in the workout. The lifter answers where it is asked, then starts. */
    const t = await H.ev(() => (document.getElementById('bwDue') || {}).innerText || '');
    ok(/Your Bodyweight/.test(t), '5. with no weigh-in, the session asks for bodyweight', (await H.text()).slice(0, 300));
    await H.page.fill('#bwDueVal', '176'); await H.page.click('#bwDue [data-act="addBW"]'); await wait(150);
    const bw = await H.ev(() => window.__ironlog.state.bodyweights.map(b => Math.round(b.kg / 0.45359237)));
    ok(bw.includes(176) && !/Your bodyweight/i.test(await H.text()), '5. bodyweight saved as a weigh-in, and the question goes', bw);
    await H.start();
    let d = await H.draft();
    // Pull-ups never done with added load move by reps: no load in grey, last time's 21 reps to beat.
    const p0 = await H.row(0, 0);
    ok(!/\d/.test(p0.wTyped || '') && !(Number(p0.w) > 0) && d.ex[0].tgt && d.ex[0].tgt.kind === 'reps' && d.ex[0].tgt.total === 21, '5. pull-ups: no load added, 21 reps to beat', { row: p0, tgt: d.ex[0].tgt });
    // Every assisted set reached the top of the range: less help, by one step (40 to 35 lb of help).
    const a0 = await H.row(1, 0);
    ok(Number(a0.w) === 30, '5. assisted pull-up at the top of the range with 40 lb of help: 30 lb of help next, one plate of the stack off', { grey: a0.w, hint: d.ex[1].hint });
    // Pull-ups typed and ticked with no load: a bodyweight set needs none.
    for (const [s, r] of [[0, 9], [1, 7], [2, 6]]) { await H.type('r', 0, s, r); await H.tick(0, s); }
    d = await H.draft();
    ok(d.ex[0].sets.every(x => x.done), '5. pull-ups tick with no load typed', d.ex[0].sets.map(x => [x.w, x.r, x.done]));
    // The plank in seconds. Started while the assisted pull-up is untouched, it moves up to just after the pull-ups.
    await H.type('r', 2, 0, 50); await H.tick(2, 0);
    const pk = await H.at('plank');
    ok(pk === 1, '5. the plank, started ahead of the untouched assisted pull-up, moves up to just after the pull-ups', pk);
    for (const s of [1, 2]) { await H.type('r', pk, s, 50); await H.tick(pk, s); }
    const fin = await H.finish();
    const saved = await H.ev(() => { const s = window.__ironlog.state.sessions.find(x => x.date === '2026-10-19'); return s && s.ex.map(b => ({ exId: b.exId, sets: b.sets.map(x => [x.w, x.r]) })); });
    const pl = saved && saved.find(b => b.exId === 'plank');
    ok(pl && pl.sets.every(x => x[1] === 50), '5. the plank saved as 50 seconds a hold', { saved, asked: fin.asked });
    ok(!H.P.errors.length, '5. no page errors', H.P.errors);
    await H.P.ctx.close();
  }

  // ---- 6. The lifter who slips.
  if (run(6)) {
    const T0 = '2026-10-19';
    const H = await phone(T0);
    const { ev, page } = H;
    await seed(H, { unit: 'lb', days: [{ id: 'D1', name: 'Push', items: [['bench', 3, 6, 10, 1, 120, 5]] }], sessions: [{ date: addD(T0, -7), day: 'D1', ex: [['bench', [[135, 8, 1], [135, 8, 1], [135, 8, 1]]]] }] });
    await H.start();
    // Before any set is done (a lift with every set done folds away): − Set takes an untouched last row quietly (+ Set brings one back).
    let d = await H.draft();
    const n0 = d.ex[0].sets.length;
    await page.click('#view [data-act="sDel"][data-b="0"]'); await wait(120);
    const n1 = (await H.draft()).ex[0].sets.length;
    await page.click('#view [data-act="sAdd"][data-b="0"]'); await wait(120);
    const n2 = (await H.draft()).ex[0].sets.length;
    ok(n1 === n0 - 1 && n2 === n0, '6. − Set takes an untouched row, + Set adds one back', [n0, n1, n2]);
    // − Set takes a blank row first; with every row holding reps 2.98 asked, naming the set. 3.0 asks nothing (decision of 2026-12-25): the set is taken off at once, and Undo is the way back.
    for (let k = 0; k < n2; k++) await H.type('r', 0, k, 7);
    await page.click('#view [data-act="sDel"][data-b="0"]'); await wait(120);
    const asked = await ev(() => { const m = window.__ironlog.ui.modal; return m && m.kind === 'confirm' ? m.title : null; });
    if (asked) await page.click('#modal [data-act="mOk"]');
    await wait(120);
    const n3 = (await H.draft()).ex[0].sets.length;
    await page.click('#toast [data-act="undo"]'); await wait(150);
    const d4 = await H.draft();
    ok(!asked && n3 === n2 - 1 && d4.ex[0].sets.length === n2 && d4.ex[0].sets[n2 - 1].r === 7, '6. with every row holding reps, − Set asks first, and Undo brings the row back with its reps', { asked, n: [n2, n3, d4.ex[0].sets.length], last: d4.ex[0].sets[n2 - 1] });
    // A load under the bar: 0 lb on the bench (the thumb meant 135), bench pressing air. Asked first; Fix it goes back to the load (V, 2026-10-25).
    await H.type('w', 0, 0, 0); await H.type('r', 0, 0, 8); await H.tick(0, 0);
    let q = await ev(() => { const m = window.__ironlog.ui.modal; return m && m.kind === 'confirm' ? m.body : null; });
    ok(!!q && /^0\slb is under the 45\slb bar/.test(q) && !(await H.draft()).ex[0].sets[0].done, '6. 0 lb on the bench is asked about, not logged: under the 45 lb bar', q);
    if (q) await page.click('#modal [data-act="mAlt"]');
    await wait(120);
    const f0 = await ev(() => { const a = document.activeElement; return a && a.dataset ? a.dataset.f + a.dataset.b + a.dataset.s : null; });
    ok(f0 === 'w00', '6. Fix it puts the cursor back in that load', f0);
    // A digit too many: 1350 for 135. Asked first; Fix it goes back to the load, and 135 then logs.
    await H.type('w', 0, 0, 1350); await H.tick(0, 0);
    q = await ev(() => { const m = window.__ironlog.ui.modal; return m && m.kind === 'confirm' ? m.title : null; });
    ok(!!q && /1350/.test(q), '6. 1350 lb is asked about before it is logged', q);
    await page.click('#modal [data-act="mAlt"]'); await wait(120);
    const f1 = await ev(() => { const a = document.activeElement; return a && a.dataset ? a.dataset.f + a.dataset.b + a.dataset.s : null; });
    ok(f1 === 'w00', '6. Fix it puts the cursor back in that load', f1);
    await H.type('w', 0, 0, 135); await H.tick(0, 0);
    d = await H.draft();
    ok(d.ex[0].sets[0].done && Math.round(d.ex[0].sets[0].w / LB) === 135, '6. corrected, 135 x 8 logs', d.ex[0].sets[0]);
    // Reps typed as 105 for 10: asked first, fixed in place.
    await H.type('r', 0, 1, 105); await H.tick(0, 1);
    q = await ev(() => { const m = window.__ironlog.ui.modal; return m && m.kind === 'confirm' ? m.title + ' ' + m.body : null; });
    ok(!!q && /105/.test(q), '6. 105 reps are asked about before they are logged', q);
    await page.click('#modal [data-act="mAlt"]'); await wait(120);
    const f2 = await ev(() => { const a = document.activeElement; return a && a.dataset ? a.dataset.f + a.dataset.b + a.dataset.s : null; });
    ok(f2 === 'r01', '6. Fix it puts the cursor back in those reps', f2);
    await H.type('r', 0, 1, 10); await H.tick(0, 1);
    d = await H.draft();
    ok(d.ex[0].sets[1].done && d.ex[0].sets[1].r === 10, '6. corrected, the set logs at 10 reps', d.ex[0].sets[1]);
    // Units changed to kg mid-session in Settings: the rows show kilograms, nothing stored changes, no PR comes of it.
    const st0 = JSON.stringify((await H.draft()).ex[0].sets.map(x => x.w));
    // 3.0: Settings is seven pages, and "Units" is on Your Gym, changed by a tap.
    const unitTo = async u => {
      await ev(() => { const L = window.__ironlog; L.ui.tab = 'settings'; L.ui.pages = []; L.render(); });
      await wait(80);
      await page.click('#view [data-act="setOpen"][data-g="gym"]'); await page.click(`#set-unit [data-act="setTo"][data-s="unit"][data-v="${u}"]`);
      await wait(150);
      await ev(() => { const L = window.__ironlog; L.ui.pages = []; L.ui.tab = 'today'; L.render(); });
      await wait(100);
    };
    await unitTo('kg');
    const kgRow = await H.row(0, 0);
    const st1 = JSON.stringify((await H.draft()).ex[0].sets.map(x => x.w));
    ok(Math.abs(Number(kgRow.w) - 61.2) < 0.06 && st1 === st0, '6. in kg the first set shows 61.2 (135 lb), and no stored load changed', { shown: kgRow.w, same: st1 === st0 });
    await unitTo('lb');
    await H.type('r', 0, 2, 8); await H.tick(0, 2);
    await H.finish();
    // An edit from History: the second set was 9, not 10. The next session reads the edit.
    const sid = await ev(() => window.__ironlog.state.sessions.find(s => s.date === '2026-10-19').id);
    await ev(id => { const L = window.__ironlog; L.ui.tab = 'history'; L.render(); L.ACT.histEdit({ dataset: { id } }); }, sid);
    await wait(150);
    await H.type('r', 0, 1, 9);
    await page.click('#view [data-act="finish"]'); await wait(200);
    await ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); });
    const ed = await ev(id => window.__ironlog.state.sessions.find(s => s.id === id).ex[0].sets.map(x => x.r), sid);
    ok(ed.join() === '8,9,8', '6. the edit is saved: 8, 9, 8', ed);
    // 3.0 goes back to History after an edit made from it (2.98 went to Today): the lifter taps Today.
    await H.day(addD(T0, 7)); await page.click('#tabs button[data-tab="today"]'); await wait(100); await H.start();
    const lc = await lastCell(H, 0, 1);
    d = await H.draft();
    ok(lc === '135×9' && d.ex[0].tgt && d.ex[0].tgt.total === 25, '6. the next session reads the edit: last time 135×9 on set 2, 25 reps to beat', { last: lc, tgt: d.ex[0].tgt });
    await ev(() => { const L = window.__ironlog; L.ACT.discard(); if (L.ui.modal) document.querySelector('#modal [data-act="mOk"]').click(); });
    await wait(150);
    // Deleted from History, then restored from Recently deleted: every set back.
    const before = await ev(id => JSON.stringify(window.__ironlog.state.sessions.find(s => s.id === id).ex), sid);
    await ev(id => { const L = window.__ironlog; L.ui.tab = 'history'; L.render(); L.ACT.histDel({ dataset: { id } }); }, sid);
    await wait(120);
    await ev(() => { const m = document.querySelector('#modal [data-act="mOk"]'); if (m) m.click(); });
    await wait(120);
    const gone = await ev(id => !window.__ironlog.state.sessions.some(s => s.id === id), sid);
    // 3.0: "Recently Deleted" is a row of History that opens a sheet (2.98: a folded section of the page).
    await ev(() => { const L = window.__ironlog; L.render(); });
    await page.click('#view [data-act="trashOpen"]'); await wait(80);
    await ev(id => { const b = document.querySelector(`#modal [data-act="restore"][data-id="${id}"]`); if (b) b.click(); }, sid);
    await wait(150);
    const back = await ev(id => { const s = window.__ironlog.state.sessions.find(x => x.id === id); return s ? JSON.stringify(s.ex) : null; }, sid);
    ok(gone && back === before, '6. deleted, then restored from Recently Deleted with every set', { gone, same: back === before });
    ok(!H.P.errors.length, '6. no page errors', H.P.errors);
    await H.P.ctx.close();
  }

  // ---- 7. A deload week, a superset and cardio.
  if (run(7)) {
    const T0 = '2026-10-19';
    const H = await phone(T0);
    const { ev, page } = H;
    const hist = [[135, 10, 1], [135, 10, 1], [135, 10, 1], [135, 10, 1]], row = [[50, 10, 1], [50, 10, 1], [50, 10, 1], [50, 10, 1]];
    await seed(H, { unit: 'lb', steps: { bench: 5 }, days: [{ id: 'D1', name: 'Upper', items: [['bench', 4, 8, 12, 1, 90, 5, 'A'], ['dbRow', 4, 8, 12, 1, 90, 5, 'A']] }], sessions: [{ date: addD(T0, -14), day: 'D1', ex: [['bench', hist], ['dbRow', row]] }, { date: addD(T0, -7), day: 'D1', ex: [['bench', hist], ['dbRow', row]] }] });
    // The target before the deload: 40 reps at 135 to beat. The deload week set by taps: Take a Break, 1 Week, Start.
    await ev(() => { const L = window.__ironlog; L.state.settings.timerMode = 'auto'; L.saveNow(); L.render(); });
    await page.click('#view .hero [data-act="brkOpen"]'); await wait(150);
    // 3.0: a deload is a week, this one, with no length to pick (2.98: "1 Week"); its button says so.
    await page.click('#modal [data-act="brkKind"][data-k="deload"]'); await wait(80);
    await page.click('#modal [data-act="brkGo"]:has-text("Start 7-Day Deload")'); await wait(150);
    await H.start();
    let d = await H.draft();
    const b0 = await H.row(0, 0), r0 = await H.row(1, 0);
    // A deload: half the sets (4 to 2), about 90% of the load in whole steps, never back on the full load (135 x 0.9 = 121.5, so 120; 50 x 0.9 = 45).
    ok(d.ex[0].sets.length === 2 && d.ex[1].sets.length === 2, '7. a deload halves the sets: 2 of 4', d.ex.map(b => b.sets.length));
    ok(Number(b0.w) === 120 && Number(r0.w) === 45, '7. at about 90% in whole steps: bench 120, row 45', { bench: b0.w, row: r0.w });
    // The superset: no rest after the bench set while the row waits; the rest starts after the row.
    await H.type('r', 0, 0, 10); await H.tick(0, 0);
    const t1 = await ev(() => !document.getElementById('timer').hidden);
    await H.type('r', 1, 0, 10); await H.tick(1, 0);
    const t2 = await ev(() => !document.getElementById('timer').hidden);
    ok(!t1 && t2, '7. in the superset the rest timer starts after the pair, not between', { afterBench: t1, afterRow: t2 });
    for (const [b, s] of [[0, 1], [1, 1]]) { await H.type('r', b, s, 10); await H.tick(b, s); }
    // The Cardio and mobility section opened by its title, as a tap opens it, then + After lifting.
    await ev(() => { const sm = [...document.querySelectorAll('#view details:not([open]) > summary')].find(x => /Cardio/.test(x.textContent)); if (sm) sm.click(); });
    await wait(80);
    await page.click('#view [data-act="cDraftAdd"][data-when="post"]'); await wait(100);
    await page.fill('#view input[data-cf="min"][data-c="0"]', '10'); await ev(() => { const f = document.querySelector('#view input[data-cf="min"][data-c="0"]'); f.dispatchEvent(new Event('input', { bubbles: true })); f.dispatchEvent(new Event('change', { bubbles: true })); });
    await H.finish();
    const c = await ev(() => window.__ironlog.state.cardio.filter(x => x.date === '2026-10-19').map(x => x.min));
    ok(c.join() === '10', '7. the cardio is saved: 10 minutes', c);
    // The week after, the deload over by itself: it set no target, so bench asks to beat the 40 reps at 135 from before it.
    await H.day(addD(T0, 7)); await H.start();
    d = await H.draft();
    const nb = await H.row(0, 0);
    ok(Number(nb.w) === 135 && d.ex[0].tgt && d.ex[0].tgt.kind === 'reps' && d.ex[0].tgt.total === 40, '7. the week after: 135, 40 reps to beat, as before the deload', { grey: nb.w, tgt: d.ex[0].tgt });
    ok(!H.P.errors.length, '7. no page errors', H.P.errors);
    await H.P.ctx.close();
  }

  // ---- 8. Short on time.
  if (run(8)) {
    const T0 = '2026-10-19';
    const H = await phone(T0);
    const { ev } = H;
    const ex = [['bench', [[135, 10, 1], [135, 9, 1], [135, 9, 1]]], ['bbRow', [[135, 10, 1], [135, 10, 1], [135, 9, 1]]], ['ohp', [[85, 8, 1], [85, 8, 1], [85, 7, 1]]], ['dbCurl', [[25, 12, 1], [25, 11, 1], [25, 10, 1]]]];
    await seed(H, { unit: 'lb', days: [{ id: 'D1', name: 'Upper', items: [['bench', 3, 6, 12, 1, 150, 5], ['bbRow', 3, 6, 12, 1, 150, 5], ['ohp', 3, 6, 12, 1, 150, 5], ['dbCurl', 3, 8, 15, 1, 90, 5]] }], sessions: [{ date: addD(T0, -14), day: 'D1', ex }, { date: addD(T0, -7), day: 'D1', ex }] });
    await H.start();
    const d0 = await H.draft();
    const tg0 = d0.ex.map(b => b.tgt && b.tgt.total);
    // A set typed before Short on time is kept.
    await H.type('r', 0, 0, 10); await H.tick(0, 0);
    await ev(() => { const L = window.__ironlog; L.ACT.shortOpen(); L.ui.modal.mins = 15; L.ACT.shortApply(); });
    await wait(150);
    const d1 = await H.draft();
    const fewer = d1.ex.map((b, i) => b.sets.filter(x => !x.warm && !x.drop).length < d0.ex[i].sets.filter(x => !x.warm && !x.drop).length);
    ok(fewer.some(Boolean) && d1.ex[0].sets[0].done && d1.ex[0].sets[0].r === 10, '8. Short on Time trims sets and keeps the set done', { sets: d1.ex.map(b => b.sets.length), first: d1.ex[0].sets[0] });
    // Every set left done at last time's numbers (the grey reps), then Finish.
    for (let b = 0; b < d1.ex.length; b++) for (let s = 0; s < d1.ex[b].sets.length; s++) if (!d1.ex[b].sets[s].done) await H.tick(b, s);
    await H.finish();
    await H.day(addD(T0, 7)); await H.start();
    const d2 = await H.draft();
    // A lift done with fewer sets than usual sets no target: it asks the same reps as before (V's one rule).
    const same = d2.ex.map((b, i) => !fewer[i] || (b.tgt && b.tgt.total === tg0[i]));
    ok(same.every(Boolean), '8. each trimmed lift repeats its target the week after', { before: tg0, after: d2.ex.map(b => b.tgt && b.tgt.total), trimmed: fewer });
    ok(!H.P.errors.length, '8. no page errors', H.P.errors);
    await H.P.ctx.close();
  }

  // ---- 9. A gym change (r61, 343 7): a new leg press, the same barbell.
  if (run(9)) {
    const T0 = '2026-10-19';
    const H = await phone(T0);
    // Four Mondays at the old gym: leg press 3 x 10 from 360 to 390 lb, back squat 3 x 6 from 225 to 240 lb, each at 2 in reserve.
    await seed(H, { unit: 'lb', days: [{ id: 'Dg', name: 'Legs', items: [['legPress', 3, 8, 12, 2, 120, 10], ['backSquat', 3, 5, 8, 2, 180, 5]] }],
      sessions: [0, 1, 2, 3].map(i => ({ day: 'Dg', date: addD(T0, -7 * (4 - i)), ex: [['legPress', [0, 1, 2].map(() => [360 + 10 * i, 10, 2])], ['backSquat', [0, 1, 2].map(() => [225 + 5 * i, 6, 2])]] })) });
    await H.start();
    const b0 = await H.draft();
    const lp = b0.ex.findIndex(b => b.exId === 'legPress'), sq = b0.ex.findIndex(b => b.exId === 'backSquat');
    const sqGrey = (await H.row(sq, 0)).w;
    ok(Number((await H.row(lp, 0)).w) >= 390 && Number(sqGrey) >= 240, '9. at the new gym, before marking: both lifts suggest from the old gym (leg press 390 or more, squat 240 or more)', { lp: await H.row(lp, 0), sq: sqGrey });
    // The leg press's menu, as a thumb opens it: a machine, so Machine, and in its sheet Add a machine (390 C).
    // 3.0: the menu's "Weight and Equipment" holds the row, named Machine, that opens the machines' sheet.
    await H.page.click(`#view [data-act="bMenu"][data-b="${lp}"]`); await wait(100);
    await H.page.click('#modal [data-op="equipOpen"]'); await wait(120);
    const mcRow = await H.ev(() => [...document.querySelectorAll('#modal [data-act="machineOpen"] .a b')].map(x => x.textContent.trim()).join('|'));
    if (!ok(mcRow === 'Machine' && !(await H.page.$('#modal [data-op="bNew"]')), '9. the leg press\'s menu offers Machine', mcRow)) { await H.P.ctx.close(); return finish(); }
    await H.page.click('#modal [data-act="machineOpen"]'); await wait(150);
    // Add a machine, its name typed as the lifter reads it off the machine, then Add.
    await H.page.click('#modal [data-act="machineNaming"][data-k="new"]'); await wait(150);
    await H.page.fill('#mcName', 'Newtech'); await H.page.click('#modal [data-act="machineNameSave"]'); await wait(200);
    // 3.0: the machines' sheet closes back to "Weight and Equipment": each sheet still open is closed.
    await H.ev(() => { const L = window.__ironlog; for (let i = 0; i < 3 && L.ui.modal; i++) L.ACT.mClose(); }); await wait(120);
    const b1 = await H.draft();
    const lpRow = await H.row(lp, 0);
    const lpTag = () => H.ev(lp => { const t = document.querySelector(`#blk-${lp} .mctag`); return t ? t.textContent.trim() : null; }, lp);
    ok(b1.ex[lp].nw === true && b1.ex[lp].sw == null && !/^\d/.test(lpRow.w || '') && /First time on Newtech: pick a weight/.test(await H.text()) && (await H.row(sq, 0)).w === sqGrey && await lpTag() === 'Newtech',
      '9. Newtech added: the leg press has no grey load and reads as a first session there, its card naming Newtech; the squat is as it was', { lpRow, nw: b1.ex[lp].nw, tag: await lpTag() });
    // The new gym's leg press reads heavier: 500 x 10 at 2 in reserve. The squat at its grey load, 6 reps at 2 in reserve.
    for (const s of [0, 1, 2]) { await H.type('w', lp, s, 500); await H.type('r', lp, s, 10); await H.effort(lp, s, 2); await H.quiet(); await H.tick(lp, s); }
    for (const s of [0, 1, 2]) { await H.type('r', sq, s, 6); await H.effort(sq, s, 2); await H.quiet(); await H.tick(sq, s); }
    const prs = await H.ev(([lp, sq]) => { const n = bi => [...document.querySelectorAll(`#view [data-act="sDone"][data-b="${bi}"]`)].filter(b => b.closest('.sg') && b.closest('.sg').dataset.pr).length; return { lp: n(lp), sq: n(sq) }; }, [lp, sq]);
    ok(prs.lp === 0, '9. 500 x 10 on the new leg press is no PR (the old gym\'s 390 x 10 is another machine)', prs);
    const fin = await H.finish();
    /* The squat matched its last (240 x 6 at 2 in reserve), so the recap has no PR at all and names no target beaten: the
       squat's was matched, not beaten, and the leg press on its new machine had none to beat, however heavy against the
       old gym's. A target missed is never counted (V, 2026-12-13). */
    ok(/No PRs this time/.test(fin.recap.text || '') && !/beaten/i.test(fin.recap.text || '') && !/ of \d+ exercise targets?/.test(fin.recap.text || ''), '9. the recap: no PRs, and no target named beaten, the squat matched and the new leg press having none', fin.recap.text);
    // A week later: the leg press asks from 500 x 10 (the new gym's session), the squat from its own last.
    await H.day(addD(T0, 7));
    await H.start();
    const b2 = await H.draft();
    const lp2 = b2.ex.findIndex(b => b.exId === 'legPress');
    const g2 = Number((await H.row(lp2, 0)).w);
    const saved = await H.ev(() => { const L = window.__ironlog; return { n: L.state.sessions.filter(x => x.ex.some(b => b.exId === 'legPress')).length, nw: L.state.sessions.filter(x => x.ex.some(b => b.exId === 'legPress' && b.nw)).length }; });
    const tag2 = await H.ev(lp => { const t = document.querySelector(`#blk-${lp} .mctag`); return t ? t.textContent.trim() : null; }, lp2);
    ok(g2 >= 500 && !b2.ex[lp2].nw && tag2 === 'Newtech', '9. the week after: the leg press is on Newtech by name and asks from its 500 x 10, unmarked', { grey: g2, tgt: b2.ex[lp2].tgt, tag2 });
    // The old gym's leg press, by its last session in the sheet the card's name opens, named as the lifter names it.
    await H.page.click(`#blk-${lp2} .mctag`); await wait(150);
    const listed = await H.ev(() => document.querySelector('#modal .sheet').innerText.replace(/\s+/g, ' '));
    ok(/Newtech\s*\S+ \d+ · 500\slb × 10\s*✎\s*\S+ \d+ · 390\slb × 10\s*✎\s*Add a Machine/.test(listed), '9. the name on the card opens the Machine sheet: Newtech first, the old gym\'s leg press by its last session', listed);
    await H.ev(() => window.__ironlog.ACT.mClose()); await wait(120);
    ok(saved.n === 5 && saved.nw === 1, '9. History keeps all five leg press sessions, the new gym\'s marked', saved);
    ok(!H.P.errors.length, '9. no page errors', H.P.errors);
    await H.P.ctx.close();
  }

  // ---- 10. Pick for me, Limited equipment and Short on time (r62: their sheets and rules moved, pick.ts).
  if (run(10)) {
    const T0 = '2026-10-19'; // a Monday: the plan says Push
    const H = await phone(T0);
    const { ev, page } = H;
    // Push on Mondays, Pull on Tuesdays. Push was trained hard on Saturday (12 hard sets for chest, two days ago:
    // a dose that needs 3 days); Pull last five weeks ago, so the back has had nothing for over three weeks.
    const push = [['bench', [[185, 8, 1], [185, 8, 1], [185, 7, 0], [185, 7, 0], [185, 6, 0], [185, 6, 0]]], ['dbBench', [[60, 10, 1], [60, 9, 1], [60, 9, 0], [60, 8, 0], [60, 8, 0], [60, 8, 0]]]];
    const pull = [['bbRow', [[135, 10, 2], [135, 10, 2], [135, 9, 2]]], ['latPulldown', [[120, 10, 2], [120, 10, 2], [120, 9, 2]]]];
    await seed(H, { unit: 'lb', days: [{ id: 'Dp', name: 'Push', items: [['bench', 3, 6, 10, 1, 150, 5], ['dbBench', 3, 8, 12, 1, 120, 5]] }, { id: 'Dl', name: 'Pull', items: [['bbRow', 3, 6, 12, 1, 150, 5], ['latPulldown', 3, 8, 12, 1, 120, 5]] }, ...[3, 4, 5, 6, 7].map(n => ({ id: 'Dr' + n, name: 'Rest', items: [] }))],
      sessions: [{ date: addD(T0, -35), day: 'Dl', ex: pull }, { date: addD(T0, -2), day: 'Dp', ex: push }] });
    // Pick for me from Change, by taps: the back's day beats the plan's, which leans on a chest still recovering.
    await page.click('#view [data-act="startAltOpen"]'); await wait(150);
    await page.click('#modal [data-act="altGo"][data-go="pickToday"]'); await wait(200);
    const pt = await ev(() => document.getElementById('modal').innerText.replace(/\s+/g, ' '));
    /* 3.0's sheet is a list, best first: each day a row with when the plan has it and why it ranks where it does, the
       first marked "Best Fit"; 2.98 said the two days' order in a sentence above its cards. */
    const days = await ev(() => [...document.querySelectorAll('#modal [data-act="dayPick"]')].map(r => r.innerText.replace(/\s+/g, ' ').trim()));
    ok(days.length === 2 && /^Pull Best Fit Planned Tuesday\. /.test(days[0]) && /^Push Planned today\. Chest trained 2 days ago$/.test(days[1]), '10. Pick for Me: Pull fits today better than the plan\'s Push, whose chest is still recovering', pt.slice(0, 300));
    const first = await ev(() => { const c = [...document.querySelectorAll('#modal [data-act="dayPick"]')].find(r => r.querySelector('.fit')); return c ? c.innerText.replace(/\s+/g, ' ') : ''; });
    ok(/Pull/.test(first) && /Best Fit/.test(first) && /not trained hard in 3 weeks|Last done 35 days ago/.test(first), '10. the best fit is Pull, and it says the back has had nothing for weeks', first.slice(0, 300));
    // Start from the Pull row: 3.0 puts the day on Today, whose "Start Workout" begins it (2.98: a Start button on the card). The session is the Pull day.
    await page.click('#modal [data-act="dayPick"]:has(.fit)'); await wait(250);
    await H.start();
    const d = await H.draft();
    ok(d && d.dayName === 'Pull' && d.ex.map(b => b.exId).join() === 'bbRow,latPulldown', '10. Start on the best fit begins the Pull day', d && { day: d.dayName, ex: d.ex.map(b => b.exId) });
    /* Short on time at 15 minutes, as the session starts: what is left fits or says it is still over. (Until 2.32 it
       was opened with one set done, at "Planned: ~15 min", where 15 trimmed only because the trim counted minutes
       its own way, NEW-77; 2.32 says everything fits there. Done sets are kept by every trim, tests/r78.js section 2.) */
    await wkOp(page, 'shortOpen');
    await page.click('#modal [data-act="shortPick"][data-v="15"]'); await wait(150);
    const st = await ev(() => document.getElementById('modal').innerText.replace(/\s+/g, ' '));
    const est = +((st.match(/~(\d+)\smin after the change/) || [])[1] || NaN);
    ok(/→ \d+ sets?|Skip [A-Z]/.test(st) && /Done sets are never touched/.test(st) && (est <= 15 || /Still over/.test(st)), '10. Short on Time at 15 minutes lists the sets or exercises it takes off (from "Planned: ~25 min", 2.32 skips Lat Pulldown and keeps the row whole) and fits 15 minutes', st.slice(0, 300));
    await page.click('#modal [data-act="shortApply"]'); await wait(200);
    await H.type('w', 0, 0, 135); await H.type('r', 0, 0, 10); if (!(await H.draft()).ex[0].sets[0].done) await H.tick(0, 0);
    const dt = await H.draft();
    ok(dt.ex[0].sets[0].done && dt.ex[0].sets[0].r === 10 && dt.ex.every(b => b.sets.filter(x => !x.warm).length >= 2), '10. Trim the Session keeps at least 2 sets of each lift (SHORT_MIN_SETS), and the first set is then logged', dt.ex.map(b => [b.exId, b.sets.length, b.sets[0].done]));
    // Every set left done, then Pick for me inside the session: never a chest lift (recovering, and already at its target this week).
    for (let b = 0; b < dt.ex.length; b++) for (let s = 0; s < dt.ex[b].sets.length; s++) { if (dt.ex[b].sets[s].done) continue; await H.type('w', b, s, b === 0 ? 135 : 120); await H.type('r', b, s, 10); const now = await H.draft(); if (!now.ex[b].sets[s].done) await H.tick(b, s); }
    await ev(() => window.__ironlog.ACT.pickEx({ dataset: {} })); await wait(200);
    const picks = await ev(() => [...document.querySelectorAll('#modal .pcard')].map(c => ({ name: c.querySelector('b').textContent, text: c.innerText.replace(/\s+/g, ' '), ex: c.querySelector('[data-act="pickExAdd"]').dataset.ex, sets: +c.querySelector('[data-act="pickExAdd"]').dataset.sets })));
    const prim = await ev(ids => ids.map(id => window.__ironlog.EX(id).primary), picks.map(p => p.ex));
    ok(picks.length === 3 && !prim.includes('chest'), '10. in the session, Pick for Me offers three lifts and none for the chest', { picks: picks.map(p => p.name), prim });
    ok(picks.every(p => /\bsets in the last 7 days, counting this workout/.test(p.text) && /× /.test(p.text)), '10. each pick says its muscle\'s week and its sets', picks.map(p => p.text.slice(0, 160)));
    // Add the best fit: it joins the session with the sets the card shows.
    await page.click('#modal .pcard.best [data-act="pickExAdd"]'); await wait(250);
    const d2 = await H.draft();
    const added = d2.ex[d2.ex.length - 1];
    ok(added.exId === picks[0].ex && added.sets.filter(x => !x.warm).length === picks[0].sets, '10. Add to session adds the first pick with the sets its card shows', { added: added.exId, sets: added.sets.length, card: picks[0] });
    await H.finish();
    // Limited equipment the week after, from Today, by taps (Change, then Limited Equipment): no barbell, so the bench
    // becomes a chest lift on other equipment.
    await H.day(addD(T0, 7));
    await page.click('#view .hero [data-act="startAltOpen"]'); await wait(150);
    await page.click('#modal [data-act="altGo"][data-go="eqOpen"]'); await wait(150);
    const on = await ev(() => document.querySelector('#modal [data-act="eqToggle"][data-k="barbell"]').getAttribute('aria-pressed'));
    if (on === 'true') { await page.click('#modal [data-act="eqToggle"][data-k="barbell"]'); await wait(150); }
    const sw = await ev(() => document.querySelector('#modal .eqsw') ? document.querySelector('#modal .eqsw').innerText : '');
    await page.click('#modal [data-act="eqStart"]'); await wait(250);
    const d4 = await H.draft();
    const lifts = await ev(ids => ids.map(id => { const e = window.__ironlog.EX(id); return { id, primary: e.primary, equip: e.equip }; }), d4.ex.map(b => b.exId));
    ok(/Barbell Bench Press →/.test(sw) && !lifts.some(e => e.equip === 'barbell') && lifts.some(e => e.primary === 'chest') && d4.ex[0].sets.filter(x => !x.warm).length === 3, '10. Limited Equipment without a barbell swaps the bench for a chest lift on other equipment, its 3 planned sets kept', { sw, lifts });
    ok(!H.P.errors.length, '10. no page errors', H.P.errors);
    await H.P.ctx.close();
  }

  // ---- 11. Switching from notes, and reporting a problem (r63).
  if (run(11)) {
    const T0 = '2026-10-05'; // a Monday
    // Signed in as the app's owner, who reads reports; a report service whose first send never answers (no connection), then answers.
    // The tickets' address is config's (TICKETS_AT); the second link only starts like it.
    const TICKETS_AT = require('../scripts/config').TICKETS_AT;
    const ITEMS = [
      { id: 1, created_at: '2026-10-04T09:12:00Z', category: 'bug', message: 'The timer <b>stuck</b> & went silent', reply_to: 'a@example.com', context: {}, screenshot: null, issue_url: TICKETS_AT + 'vqx7/ironlog-feedback/issues/7' },
      { id: 2, created_at: '2026-10-03T18:00:00Z', category: 'idea', message: 'A dark theme for the plates line', reply_to: null, context: {}, screenshot: null, issue_url: TICKETS_AT.replace(/\/$/, '.example.net/') + 'issues/8' }
    ];
    const init = `window.ironlogAuth={landing:null,onChange(){},user(){return Promise.resolve({id:'u11',email:'owner@example.com'});},signIn(){return new Promise(()=>{});},signUp(){return new Promise(()=>{});},signOut(){return Promise.resolve();},resetPassword(){return Promise.resolve();},updatePassword(){return Promise.resolve();},release(){}};
      window.__sent=[];window.ironlogFeedback={send(r){window.__sent.push(r);return window.__sent.length===1?new Promise(()=>{}):Promise.resolve();},isReader(){return Promise.resolve(true);},inbox(){return Promise.resolve(${JSON.stringify(ITEMS)});}};`;
    const H = await phone(T0, { realStarter: true, init });
    const { ev, page } = H;
    // From the Set up page: Import my workouts, the notes pasted, read, in pounds, imported.
    // Two weeks of two days, so the days repeat and a routine can be made from them (with nothing repeated the routine picker opens instead).
    const LOGGED = [
      ['2026-09-24', 'Sep 24 Push', [['Bench press', [[180, 8], [180, 8], [180, 8]]], ['Incline DB press', [[55, 10], [55, 10], [55, 10]]]]],
      ['2026-09-26', 'Sep 26 Legs', [['Squat (Barbell)', [[215, 5], [215, 5], [215, 5]]], ['Leg press', [[340, 12], [340, 12], [340, 12]]]]],
      ['2026-10-01', 'Oct 1 Push', [['Bench press', [[185, 8], [185, 8], [185, 7]]], ['Incline DB press', [[60, 10], [60, 10], [60, 9]]]]],
      ['2026-10-03', 'Oct 3 Legs', [['Squat (Barbell)', [[225, 5], [225, 5], [225, 5]]], ['Leg press', [[360, 12], [360, 12], [360, 10]]]]]
    ];
    const NOTES = LOGGED.map(([, head, lifts]) => [head, ...lifts.map(([n, sets]) => n + ' ' + sets.map(([w, r]) => `${w}x${r}`).join(', '))].join('\n')).join('\n\n') + '\n';
    await ev(() => { const b = document.querySelector('[data-act="obAcctLater"]'); if (b) b.click(); });
    await wait(120);
    await page.click('#view [data-act="impOpen"]'); await wait(150);
    await page.fill('#impText', NOTES);
    await page.click('#modal [data-act="impRead"]'); await wait(300);
    const pv = await ev(() => { const m = window.__ironlog.ui.modal; return { step: m && m.step, unitKnown: m && m.unitKnown, text: document.getElementById('modal').innerText }; });
    ok(pv.step === 'preview' && /Import 4 Workouts/.test(pv.text), '11. the notes read as four sessions, shown before anything is saved', pv.text.slice(0, 300));
    if (await page.$('#modal [data-act="impUnit"][data-v="lb"]')) { await page.click('#modal [data-act="impUnit"][data-v="lb"]'); await wait(150); }
    await page.click('#modal [data-act="impGo"]'); await wait(400);
    const after = await ev(() => { const L = window.__ironlog; return { sessions: L.state.sessions.map(s => ({ date: s.date, ex: s.ex.map(b => ({ id: b.exId, name: L.EX(b.exId).name, custom: !!L.EX(b.exId).custom, sets: b.sets.map(x => [x.w, x.r]) })) })), routine: L.state.routines.find(r => r.id === L.state.activeRoutineId), onboarded: L.state.settings.onboarded }; });
    const S = [...after.sessions].sort((a, b) => (a.date < b.date ? -1 : 1));
    ok(S.length === 4 && S.every((s, i) => s.date === LOGGED[i][0]), '11. each session is saved on its own date', S.map(s => s.date));
    const asTyped = S.length === 4 && S.every((s, i) => s.ex.length === 2 && s.ex.every((b, j) => { const sets = LOGGED[i][2][j][1]; return b.sets.length === sets.length && b.sets.every(([w, r], k) => Math.abs(w - sets[k][0] * LB) < 1e-9 && r === sets[k][1]); }));
    ok(asTyped, '11. every set is stored as typed: the pounds in kilograms exactly, the reps as typed', S.map(s => s.ex.map(b => [b.name, b.sets])));
    const all = S.flatMap(s => s.ex);
    const LIKE = [/bench/i, /incline/i, /squat/i, /leg press/i];
    ok(all.every(b => !b.custom) && S.every(s => s.ex.every((b, j) => LIKE[(s.date === '2026-09-24' || s.date === '2026-10-01' ? 0 : 2) + j].test(b.name))), '11. each lift is matched to the library\'s, none made new', all.map(b => b.name));
    // An imported machine lift's sessions read on the machine their dates give, the lift's first here.
    const legs = await ev(() => { const L = window.__ironlog; return L.state.sessions.flatMap(s => s.ex.filter(b => b.exId === 'legPress').map(b => [s.id, b.mc || null, ((L.IDX().byEx.legPress || []).find(x => x.sid === s.id) || {}).mk])); });
    ok(legs.length === 2 && legs.every(([, , mk]) => mk === '0'), '11. each imported leg press session reads on the lift\'s first machine', legs);
    const R = after.routine;
    const trained = R ? R.days.filter(d => !d.rest && d.items.length) : [];
    ok(after.onboarded && trained.length === 2 && trained.every(d => d.items.length === 2) && trained.map(d => d.name).sort().join() === 'Legs,Push', '11. a routine is made from the days that repeat, Push and Legs, and the app opens on it', R && R.days.map(d => [d.name, d.items.map(i => i.exId)]));
    // Then a Strong export with two older weeks, from Settings: added beside the notes' sessions, its RPE stored as RIR, its warm-up as one.
    const STRONG = ['Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE',
      '2026-09-17 18:02:11,"Push",1h 5m,"Bench Press (Barbell)",W,95,10,0,0,"","",',
      '2026-09-17 18:02:11,"Push",1h 5m,"Bench Press (Barbell)",1,175,8,0,0,"","",8',
      '2026-09-17 18:02:11,"Push",1h 5m,"Bench Press (Barbell)",2,175,8,0,0,"","",9',
      '2026-09-19 07:30:00,"Legs",50m,"Squat (Barbell)",1,205,5,0,0,"","",7.5',
      '2026-09-19 07:30:00,"Legs",50m,"Squat (Barbell)",2,205,5,0,0,"","",8'].join('\n') + '\n';
    const fs = require('fs'), os = require('os'), path = require('path');
    const strongFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ironlog-p11-')), 'strong.csv'); fs.writeFileSync(strongFile, STRONG);
    // 3.0: Settings is seven pages, and "Import" is on Your Data.
    await ev(() => { const L = window.__ironlog; L.ui.tab = 'settings'; L.ui.pages = []; L.render(); }); await wait(150);
    await page.click('#view [data-act="setOpen"][data-g="data"]'); await wait(150);
    await page.click('#view [data-act="impOpen"]'); await wait(150);
    await page.setInputFiles('#impFile', strongFile); await wait(600);
    if (await page.$('#modal [data-act="impUnit"][data-v="lb"]')) { await page.click('#modal [data-act="impUnit"][data-v="lb"]'); await wait(150); }
    await page.click('#modal [data-act="impGo"]'); await wait(400);
    const st = await ev(() => { const L = window.__ironlog; return L.state.sessions.filter(s => s.date < '2026-09-24').map(s => ({ date: s.date, ex: s.ex.map(b => ({ name: L.EX(b.exId).name, sets: b.sets.map(x => [x.w, x.r, x.rir, !!x.warm]) })) })).sort((a, b) => (a.date < b.date ? -1 : 1)); });
    const bs = st[0] && st[0].ex[0], sq = st[1] && st[1].ex[0];
    ok(st.length === 2 && st[0].date === '2026-09-17' && st[1].date === '2026-09-19' && /bench/i.test(bs.name) && /squat/i.test(sq.name), '11. a Strong export adds its two sessions on their dates, matched to the library', st);
    ok(bs && bs.sets.length === 3 && bs.sets[0][3] === true && Math.abs(bs.sets[1][0] - 175 * LB) < 1e-9 && bs.sets[1][2] === 2 && bs.sets[2][2] === 1 && sq.sets[0][2] === 2.5, '11. its warm-up is kept as one, its loads as typed, and its RPE 8, 9 and 7.5 stored as RIR 2, 1 and 2.5', st);
    await ev(() => { const L = window.__ironlog; L.ui.pages = []; L.ui.tab = 'today'; L.render(); }); await wait(150);
    // The first session from it: each lift's grey load is last time's, or at most one step (about 5%) on, never below it.
    await H.start();
    const d1 = await H.draft();
    const last = id => { const b = [...all].reverse().find(x => x.id === id); return b ? Math.max(...b.sets.map(x => x[0])) / LB : null; };
    const loads = [];
    for (let b = 0; b < (d1 ? d1.ex.length : 0); b++) { const r = await H.row(b, 0); loads.push({ id: d1.ex[b].exId, grey: +r.w, last: last(d1.ex[b].exId) }); }
    ok(loads.length === 2 && loads.every(x => x.last != null && x.grey >= x.last - 1e-6 && x.grey <= x.last * 1.06 + 1e-6), '11. its first session suggests last time\'s load or one step on, for each lift', loads);
    // A report from the menu, mid-session, with no connection: Sending, then within the sync's limit (20 s) words that say so, the text kept.
    await page.click('[data-act="menuOpen"]'); await wait(150);
    await page.click('#modal [data-act="fbOpen"]'); await wait(150);
    const MSG = 'The rest timer stopped when the phone locked.';
    await page.fill('#modal textarea[data-fbind="msg"]', MSG); await wait(60);
    await page.click('#modal [data-act="fbSend"]'); await wait(150);
    const busy = await ev(() => document.getElementById('modal').innerText);
    await wait(21000);
    const late = await ev(() => { const m = window.__ironlog.ui.modal; return { busy: m && m.busy, err: m && m.err, text: document.getElementById('modal').innerText, field: (document.querySelector('#modal textarea[data-fbind="msg"]') || {}).value }; });
    ok(/Sending/.test(busy) && !late.busy && /No answer/.test(late.err || '') && late.field === MSG, '11. a report sent with no connection says Sending, then no answer within 20 s, its text kept', { busy: busy.slice(0, 200), late });
    await page.click('#modal [data-act="fbSend"]'); await wait(300);
    const sent = await ev(() => ({ sent: window.__sent.map(r => [r.message, r.client_id]), text: document.getElementById('modal').innerText }));
    ok(sent.sent.length === 2 && sent.sent[1][0] === MSG && sent.sent[0][1] === sent.sent[1][1] && /Thanks/.test(sent.text), '11. sent again it goes, under the same key as the first try (so a lost answer cannot make it twice)', sent);
    // The owner's inbox, from the menu: each report's words as written, a ticket link only to a real ticket.
    // The report's sheet closed by its ✕, then the menu.
    await page.click('#modal [data-act="mClose"]'); await wait(150);
    await page.click('[data-act="menuOpen"]'); await wait(150);
    await page.click('#modal [data-act="fbInbox"]'); await wait(300);
    const inbox = await ev(() => ({ text: document.getElementById('modal').innerText, links: [...document.querySelectorAll('#modal a')].map(a => a.getAttribute('href')), bold: document.querySelectorAll('#modal li b').length }));
    ok(inbox.text.includes('The timer <b>stuck</b> & went silent') && inbox.bold === 0, '11. the inbox shows a report\'s words as written, markup and all, never as markup', inbox.text.slice(0, 300));
    ok(inbox.links.length === 1 && inbox.links[0] === ITEMS[0].issue_url, '11. a ticket link only to the real ticket, none for an address that merely starts like one', inbox.links);
    ok(!H.P.errors.length, '11. no page errors', H.P.errors);
    await H.P.ctx.close();
  }

  // ---- 12. A lifter who picks the Red accent and trains (r65.2, PENDING 369 and 370): every step a tap or typing.
  if (run(12)) {
    const T0 = '2026-10-05'; // a Monday
    const H = await phone(T0);
    const { ev, page } = H;
    await seed(H, { unit: 'lb', days: [{ id: 'A', name: 'Push', items: [['bench', 3, 6, 10, 1, 180, 5]] }], sessions: [{ day: 'A', date: '2026-09-28', ex: [['bench', [[185, 8, 1], [185, 8, 1], [185, 7, 1]]]] }] });
    // Settings > Appearance (General until 2.34), the Red chip, as a thumb taps it.
    await page.click('#tabs [data-tab="settings"]'); await wait(150);
    // 3.0: Settings is seven pages, and "Accent Color" is on Look.
    await page.click('#view [data-act="setOpen"][data-g="look"]'); await wait(150);
    await page.click('#set-accent [data-act="setTo"][data-s="accent"][data-v="red"]'); await wait(150);
    // The magenta is a deeper one in light and a brighter one in dark, as each theme's red was.
    const col = () => ev(() => { const g = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim().toLowerCase(); return { volt: g('--volt'), red: g('--red'), dark: getComputedStyle(document.body).backgroundColor === 'rgb(8, 9, 11)' }; });
    const c = await col();
    const MAG = c.dark ? { hex: '#f472d0', rgb: 'rgb(244, 114, 208)' } : { hex: '#a3168f', rgb: 'rgb(163, 22, 143)' };
    ok(c.volt === '#ff2d46' && c.red === MAG.hex, '12. tapping Red makes the accent red and the red status colour magenta', c);
    await page.click('#tabs [data-tab="today"]'); await wait(150);
    await H.start();
    const discard = await ev(() => { const b = document.querySelector('#view .fin3 [data-act="discard"]'); return b ? getComputedStyle(b).color : null; });
    ok(discard === MAG.rgb, '12. Discard reads in the magenta, not the accent', discard);
    // A set typed and ticked; the load then selected whole and typed over, as a thumb fixes a typo.
    await H.type('w', 0, 0, 185); await H.type('r', 0, 0, 9); await H.tick(0, 0);
    const tickBg = await ev(() => getComputedStyle(document.querySelector('#view [data-act="sDone"][data-b="0"][data-s="0"]')).backgroundColor);
    ok(tickBg === 'rgb(255, 45, 70)', '12. a done set is ticked in the accent', tickBg);
    const q = H.sel('w', 0, 1); await page.click(q); await page.keyboard.type('190');
    await page.keyboard.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A'); await page.keyboard.type('195');
    await ev(() => document.activeElement.blur()); await wait(80);
    const typed = await ev(s => document.querySelector(s).value, q);
    ok(typed === '195', '12. a load typed, selected whole and typed over reads as the last typing (fields stay selectable)', typed);
    await H.type('r', 0, 1, 8); await H.tick(0, 1);
    // A set missed: 0 reps at the working load, ticked; it keeps the accent's tick and says missed.
    await H.type('w', 0, 2, 195); await H.type('r', 0, 2, 0); await H.tick(0, 2);
    await wait(100);
    const ask = await ev(() => { const m = window.__ironlog.ui.modal; return m ? m.title || m.kind : null; });
    if (ask) await page.click('#modal [data-act="mOk"]').catch(() => {}), await wait(120);
    const miss = await ev(() => { const b = document.querySelector('#view [data-act="sDone"][data-b="0"][data-s="2"]'); return b ? { label: b.getAttribute('aria-label'), bg: getComputedStyle(b).backgroundColor } : null; });
    ok(miss && /missed/.test(miss.label) && miss.bg === 'rgb(255, 45, 70)', '12. a 0-rep set ticked says missed and keeps the accent\'s tick, as in every accent', miss);
    const fin = await H.finish();
    const saved = await ev(() => { const S = window.__ironlog.state.sessions; const x = S[S.length - 1]; return x && x.date === '2026-10-05' ? x.ex[0].sets.map(s => [Math.round(s.w / 0.45359237), s.r]) : null; });
    ok(JSON.stringify(saved) === JSON.stringify([[185, 9], [195, 8], [195, 0]]), '12. Finish saves the three sets as typed, the missed one with them', { saved, fin });
    // The week bar: today trained, in the accent; a page reload keeps Red.
    await page.reload(); await page.waitForFunction(() => window.__ironlog && window.__ironlog.state); await wait(200);
    const after = await ev(() => ({ acc: document.documentElement.dataset.accent, set: window.__ironlog.state.settings.accent }));
    ok(after.acc === 'red' && after.set === 'red', '12. Red is still chosen after a reload', after);
    // History: the session's row counts the two sets done (a missed set counts toward no volume); opened, it shows all three, the missed one said.
    await page.click('#tabs [data-tab="history"]'); await wait(150);
    const sid = await ev(() => { const S = window.__ironlog.state.sessions; return S[S.length - 1].id; });
    await page.click(`#view [data-act="histToggle"][data-id="${sid}"]`); await wait(150);
    const hist = await ev(id => { const b = document.querySelector(`#view [data-act="histToggle"][data-id="${id}"]`); const it = b && b.closest('.hc'); return it ? it.innerText : null; }, sid);
    ok(hist && /2 sets/.test(hist) && /missed/i.test(hist) && /195/.test(hist), '12. History opens the session: two sets counted, the missed one shown and said', hist);
    await H.P.ctx.close();
  }

  // ---- 13. An experienced lifter's push day (r66).
  if (run(13)) {
    const T0 = '2026-11-02';
    const H = await phone(T0);
    const { ev, page } = H;
    await seed(H, { unit: 'lb', days: [{ id: 'Dp', name: 'Push', items: [['bench', 3, 6, 10, 2, 150, 5, 'g'], ['bbRow', 3, 8, 12, 2, 150, 5, 'g']] }],
      sessions: [addD(T0, -14), addD(T0, -7)].map(date => ({ date, day: 'Dp', ex: [['bench', [[225, 8, 2], [225, 8, 2], [225, 8, 2]]], ['bbRow', [[185, 10, 2], [185, 10, 2], [185, 10, 2]]]] })) });
    await ev(() => { const L = window.__ironlog; L.state.settings.timerMode = 'auto'; L.saveNow(); L.render(); });
    await H.start();
    const timer = () => ev(() => !document.getElementById('timer').hidden);
    const stop = () => ev(() => { const L = window.__ironlog; if (L.ACT.tStop) L.ACT.tStop(); });
    for (let k = 0; k < 2; k++) {
      await H.type('r', 0, k, 9); await H.effort(0, k, 2); await H.tick(0, k); await wait(500);
      const seen = await ev(k => { const r = document.querySelector(`[data-act="sDone"][data-b="1"][data-s="${k}"]`).closest('.sg').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }, k);
      ok(!(await timer()) && seen, `13. bench set ${k + 1}: no rest, the row's set ${k + 1} brought up`, { seen });
      await H.type('r', 1, k, 10); await H.effort(1, k, 2); await H.tick(1, k);
      ok(await timer(), `13. row set ${k + 1}: the rest after the pair`);
      if (k === 0) {
        // r71's rest card (364 b-1): after the pair it names the superset's first lift, as the screen brings it up;
        // the lifter takes 15 seconds off and skips the rest from the card, by taps.
        const c0 = await ev(() => ({ label: document.querySelector('#timer [data-t="l"]').textContent, bench: window.__ironlog.exName('bench'), t: document.querySelector('#timer [data-t="v"]').textContent }));
        await page.click('#timer [data-act="tSub"]'); await wait(150);
        const c1 = await ev(() => document.querySelector('#timer [data-t="v"]').textContent);
        await page.click('#timer [data-act="tStop"]'); await wait(150);
        const secs = t => { const [m, s2] = t.split(':').map(Number); return m * 60 + s2; };
        ok(c0.label === 'Next: ' + c0.bench && secs(c0.t) - secs(c1) >= 14 && !(await timer()), '13. the rest card names the bench next, -15 takes 15 off, and Skip ends the rest', { c0, c1 });
      } else await stop();
    }
    // The last bench set, then a drop straight under it, done with no rest between.
    await H.type('r', 0, 2, 8); await H.effort(0, 2, 1); await H.tick(0, 2); await stop();
    await page.click('#view [data-act="dropAdd"][data-b="0"]'); await wait(150);
    let d = await H.draft();
    ok(d.ex[0].sets[3] && d.ex[0].sets[3].drop, '13. + Drop goes under the last bench set', d.ex[0].sets.map(x => x.drop));
    await H.type('r', 0, 3, 10); await H.effort(0, 3, 0); await H.tick(0, 3); await stop();
    // The rows end a set early. 3.0: "Skip Remaining" under the sets takes off the ones not done, with Undo and no question (2.98: "Done", then "Skip the Rest").
    await page.click('#view [data-act="skipLeft"][data-b="1"]'); await wait(150);
    d = await H.draft();
    ok(d.ex[1].sets.length === 2 && d.ex[1].sets.every(x => x.done), '13. Done, Skip: the rows end at two sets', d.ex[1].sets.length);
    // A seat note with a picture, from the bench's own note button.
    // The bench folded once done; opened again with a tap, as a lifter does, then its note button.
    if (await page.$('#view [data-act="bOpen"][data-b="0"]')) { await page.click('#view [data-act="bOpen"][data-b="0"]'); await wait(150); }
    await page.click('#view [data-act="bNote"][data-b="0"]'); await wait(150);
    const png = await ev(async () => { const c = document.createElement('canvas'); c.width = 400; c.height = 300; c.getContext('2d').fillRect(0, 0, 400, 300); const b = await new Promise(r => c.toBlob(r, 'image/png')); return Array.from(new Uint8Array(await b.arrayBuffer())); });
    await page.setInputFiles('#modal input[type="file"][data-pic="0"]', { name: 'seat.png', mimeType: 'image/png', buffer: Buffer.from(png) });
    for (let k = 0; k < 30 && !(await H.draft()).ex[0].pics; k++) await wait(100);
    await ev(() => { document.getElementById('mNote').value = 'Seat 4'; }); await page.click('#modal [data-act="noteSave"]'); await wait(150);
    const fin = await H.finish();
    ok(fin.recap.kind === 'recap', '13. Finish saves', fin);
    const sv = await ev(() => window.__ironlog.state.sessions.find(s => s.date === '2026-11-02').ex.map(b => ({ id: b.exId, n: b.sets.length, drops: b.sets.filter(x => x.drop).length, note: b.note, pics: (b.pics || []).length })));
    ok(sv[0].n === 4 && sv[0].drops === 1 && sv[0].note === 'Seat 4' && sv[0].pics === 1 && sv[1].n === 2, '13. saved: bench 3 sets and the drop, its note and picture; rows 2 sets', sv);
    // The week: 3 + 2 hard working sets, and the drop as half a set (its tip's rule).
    await ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); });
    const t = await ev(() => { document.querySelectorAll('#view details:not([open]) > summary').forEach(x => x.click()); return document.getElementById('view').innerText; });
    // 3.0 (docs/GLOSSARY.md, weekly sets): This Week says "Weekly Sets", then the count against the plan's; 2.98 said "5.5 hard sets logged".
    const hs = t.match(/Weekly Sets[^\n]*\n([\d.]+)(?: of [\d.]+)?\n/);
    ok(hs && +hs[1] === 5.5, '13. this week: 5.5 hard sets (3 bench, 2 rows, the drop a half)', hs ? hs[0] : t.slice(0, 600));
    // Next week: the bench from its three working sets (225 x 9, 9, 8: short of the top, the same load); the rows repeat, two sets of three.
    await H.day(addD(T0, 7)); await H.start();
    d = await H.draft();
    const b0 = await H.row(0, 0), r0 = await H.row(1, 0);
    ok(Number(b0.w) === 225 && d.ex[0].tgt && d.ex[0].tgt.kind === 'reps' && d.ex[0].tgt.total === 26, '13. next week the bench asks 225 for 27 reps: its three sets (26), never the drop', { grey: b0.w, tgt: d.ex[0].tgt });
    ok(Number(r0.w) === 185 && d.ex[1].tgt && d.ex[1].tgt.total === 30, '13. the rows repeat 185 for 30+ over 3 sets: two sets of three are short of usual', { grey: r0.w, tgt: d.ex[1].tgt });
    ok(!H.P.errors.length, '13. no page errors', H.P.errors);
    await H.P.ctx.close();
  }

  // ---- 14. A lifter with no routine (r67): blank sessions, added as they come; logged after the gym.
  if (run(14)) {
    const T0 = '2026-11-02';
    const H = await phone(T0);
    const { ev, page } = H;
    await ev(() => { const L = window.__ironlog; const S = L.state; S.settings.onboarded = true; S.settings.unit = 'lb'; S.settings.autoDone = false; L.state = L.normalize(S); L.invalidate(); L.saveNow(); L.ui.tab = 'today'; L.render(); });
    // A lift added from the picker the session keeps open, or from + Add exercise once it is closed.
    const add = async q => {
      if ((await ev(() => { const m = window.__ironlog.ui.modal; return m && m.kind; })) !== 'picker') { await page.click('#view [data-act="pickSession"]'); await wait(200); }
      await page.fill('#pickQ', q); await wait(200); await page.click('#modal [data-act="pickDo"]'); await wait(250);
      await ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); }); await wait(100);
    };
    // Today's card, Change, Blank session: as V starts one.
    const blank = async () => { await page.click('#view .hero [data-act="startAltOpen"]'); await wait(200); await page.click('#modal [data-act="altGo"][data-go="startFree"]'); await wait(250); };
    await blank();
    await add('bench press');
    await H.type('w', 0, 0, 185); await H.type('r', 0, 0, 8); await H.tick(0, 0);
    await H.type('r', 0, 1, 7); await H.tick(0, 1);
    await add('lat pulldown');
    // The pulldown's last set 50 minutes after the session began: since 2.93 a workout's time runs from its first set to
    // its last (items 12 and 14), so the clock moves on before that set, as it does at the gym, not before Finish.
    const t0 = await ev(() => window.__ironlog.state.draft.startedAt);
    for (let k = 0; k < 3; k++) { if (k === 0) await H.type('w', 1, 0, 140); if (k === 2) await ev(t => window.__setClock(t + 50 * 60000), t0); await H.type('r', 1, k, 10); await H.tick(1, k); }
    const y0 = await ev(() => (document.getElementById('page')||document.documentElement).scrollTop);
    await wait(2600);
    const y1 = await ev(() => (document.getElementById('page')||document.documentElement).scrollTop);
    const at = await ev(() => ({ benchTop: Math.round(document.getElementById('blk-0').getBoundingClientRect().top), end: Math.round((document.getElementById('page')||document.documentElement).scrollHeight - innerHeight) }));
    // The pulldown folding shortens the page, so at its end the screen can only move up by what folded.
    ok((y1 >= y0 - 40 || y1 >= at.end - 2) && !(at.benchTop >= -2 && at.benchTop < 140), '14. the pulldown done, the screen stays there and does not go back up to the bench', { y0, y1, ...at });
    let fin = await H.finish();
    let sv = await ev(() => window.__ironlog.state.sessions.map(s => ({ date: s.date, durMin: s.durMin, ex: s.ex.map(b => [b.exId, b.sets.length]) })));
    ok(fin.recap.kind === 'recap' && sv.length === 1 && sv[0].durMin === 50, '14. Finish times the blank session by the clock: 50 minutes', sv);
    ok(sv[0] && JSON.stringify(sv[0].ex) === JSON.stringify([['bench', 2], ['latPulldown', 3]]), '14. ... with the two bench sets done, the row left empty not saved', sv[0] && sv[0].ex);
    await ev(() => { const L = window.__ironlog; L.ui.tab = 'history'; L.render(); });
    ok(/50\smin/.test(await H.text()), '14. History says 50 min');

    // The next day: the evening's second workout, logged after the gym as a past workout with its minutes.
    await H.day(addD(T0, 1));
    await ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); L.ACT.pastOpen({ dataset: {} }); }); await wait(200);
    await page.click('#modal [data-act="pastGo"][data-day="free"]'); await wait(250);
    await add('barbell curl');
    const mf = '#view input[data-bind="draftMin"]';
    ok(!!(await page.$(mf)), '14. the past workout has a Minutes field beside its date');
    if (await page.$(mf)) { await page.click(mf); await page.keyboard.type('45'); await ev(() => document.activeElement && document.activeElement.blur()); await wait(100); }
    for (let k = 0; k < 3; k++) { if (k === 0) await H.type('w', 0, 0, 65); await H.type('r', 0, k, 12); await H.tick(0, k); }
    fin = await H.finish();
    sv = await ev(() => window.__ironlog.state.sessions.map(s => ({ date: s.date, durMin: s.durMin })));
    ok(sv.some(s => s.durMin === 45), '14. saved with the 45 minutes typed', sv);

    // That evening, a session typed in on Today after the gym, all of it in 3 minutes: saved untimed.
    await ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); });
    await blank();
    await add('squat');
    for (let k = 0; k < 3; k++) { if (k === 0) await H.type('w', 0, 0, 225); await H.type('r', 0, k, 5); await H.tick(0, k); }
    await add('leg press');
    for (let k = 0; k < 3; k++) { if (k === 0) await H.type('w', 1, 0, 360); await H.type('r', 1, k, 10); await H.tick(1, k); }
    // Its clock started at its first set ticked (NEW-129): Finish 3 minutes after that.
    const t1 = await ev(() => window.__ironlog.state.draft.startedAt);
    await ev(t => window.__setClock(t + 3 * 60000), t1);
    fin = await H.finish();
    const last = await ev(() => { const S = window.__ironlog.state.sessions; const s = S.find(x => x.ex.length === 2 && x.ex.every(b => b.sets.length === 3) && !x.ex.some(b => b.exId === 'bench')); return s && { durMin: s.durMin, ex: s.ex.map(b => b.exId) }; });
    ok(last && last.durMin == null && /Not timed/.test(fin.recap.text || ''), '14. six sets typed in 3 minutes are saved untimed, and the recap says so', { last, recap: (fin.recap.text || '').slice(0, 300) });
    ok(!H.P.errors.length, '14. no page errors', H.P.errors);
    await H.P.ctx.close();
  }

  // ---- 15. A lifter who found the app text heavy (r69): the slimmer session header, the check-in behind its button, Stats' short lines.
  if (run(15)) {
    const T0 = '2026-11-02';
    const H = await phone(T0);
    const { ev, page } = H;
    // Monday bench and rows, Wednesday squat, Friday pulldown, 3 x 8-12 each, from Monday Sep 28; Friday Oct 16 missed.
    const days = [{ id: 'Dm', name: 'Push', items: [['bench', 3, 8, 12, 2, 90, 5], ['cableRow', 3, 8, 12, 2, 90, 5]] }, { id: 'Dt', name: 'Rest', items: [] }, { id: 'Dw', name: 'Legs', items: [['backSquat', 3, 8, 12, 2, 120, 5]] }, { id: 'Dh', name: 'Rest', items: [] }, { id: 'Df', name: 'Pull', items: [['latPulldown', 3, 8, 12, 2, 90, 5]] }, { id: 'Ds', name: 'Rest', items: [] }, { id: 'Du', name: 'Rest', items: [] }];
    const sessions = [];
    for (let w = 0; w < 5; w++) for (const [k, day, ex] of [[0, 'Dm', [['bench', [[135, 10, 2], [135, 10, 2], [135, 9, 2]]], ['cableRow', [[120, 10, 2], [120, 10, 2], [120, 10, 2]]]]], [2, 'Dw', [['backSquat', [[185, 10, 2], [185, 9, 2], [185, 9, 2]]]]], [4, 'Df', [['latPulldown', [[110, 10, 2], [110, 10, 2], [110, 10, 2]]]]]]) {
      const date = addD('2026-09-28', 7 * w + k);
      if (date !== '2026-10-16') sessions.push({ date, day, ex });
    }
    await seed(H, { unit: 'lb', days, sessions });
    await ev(() => { const L = window.__ironlog; for (const d of L.state.routines[0].days) d.rest = !d.items.length; L.state = L.normalize(L.state); L.invalidate(); L.saveNow(); L.render(); });
    await H.start();
    const planned = 6; // the Monday's two lifts, 3 sets each
    const head = () => ev(() => { const b = document.querySelector('#view .sprog .band'); return { meta: document.querySelector('#view .ph .meta').innerText.trim(), of: (document.getElementById('sessOf') || {}).textContent, now: b && b.getAttribute('aria-valuenow'), vt: b && b.getAttribute('aria-valuetext') }; });
    const h0 = await head();
    // NEW-129: the workout's clock starts at its first set ticked, so the header says when it began from then.
    ok(/^Not started · ~\d+\smin left$/.test(h0.meta) && h0.of === `0 of ${planned}` && h0.vt === `0 of ${planned} sets done`, '15. the session header: not started until a set is ticked, and the minutes left; the bar counts the 6 sets planned', h0);
    await H.type('w', 0, 0, 140); await H.type('r', 0, 0, 10); await H.effort(0, 0, 2); await H.tick(0, 0);
    const h1 = await head();
    ok(/^Started 9:0[01] AM · ~\d+\smin left$/.test(h1.meta) && h1.of === `1 of ${planned}` && h1.now === '1' && !/sets? done/.test(h1.meta), '15. one set ticked: the header says when it began and the minutes left, the bar 1 of 6, and the line still says no count', h1);
    await wkOp(page, 'chkOpen');
    for (const [k, v] of [['sleep', 3], ['energy', 2], ['joints', 3]]) { await page.click(`#modal [data-act="chk"][data-k="${k}"][data-v="${v}"]`); await wait(100); }
    // 3.0: a second tap takes an answer back, so the sheet stays open until "Done" (tests/workout-menu.js, "it stays open until Done"); in 2.98 the third answer closed it.
    const ck = await ev(() => ({ open: (window.__ironlog.ui.modal || {}).kind === 'checkin', chk: window.__ironlog.state.draft.chk }));
    await page.click('#modal .btn.primary'); await wait(120);
    ck.shut = await ev(() => !window.__ironlog.ui.modal);
    ok(ck.open && ck.shut && JSON.stringify(ck.chk) === '{"sleep":3,"energy":2,"joints":3}', '15. the check-in from its button: three taps, saved on the session, the sheet closed by the third', ck);
    await H.finish();
    const saved = await ev(() => { const s = window.__ironlog.state.sessions.find(x => x.date === '2026-11-02'); return s && { chk: s.chk, sets: s.ex.reduce((a, b) => a + b.sets.length, 0) }; });
    ok(saved && JSON.stringify(saved.chk) === '{"sleep":3,"energy":2,"joints":3}' && saved.sets === 1, '15. Finish saves the set and the check-in', saved);
    // Stats, read by taps. The 4 full weeks before this one (Oct 5 to Nov 1) planned 3 sessions each; one was missed.
    const want = { done: 11, need: 12 };
    await ev(() => { const L = window.__ironlog; L.ui.tab = 'dash'; L.render(); (document.getElementById('page')||document.documentElement).scrollTo(0, 0); });
    for (const k of ['consistency', 'volume']) { await page.click(`#view > [data-mkey="${k}"] > summary`); await wait(150); }
    // 3.0: the line is "Planned workouts, 4 weeks" with its count at the right, inside Consistency (tests/stats-page.js, "inside, the planned workouts done").
    const adh = await ev(() => { const p = [...document.querySelectorAll('#sec-consistency p.kv')].find(x => /^Planned workouts/.test(x.querySelector('span').textContent.trim())); return p ? `${p.querySelector('span').textContent.replace(/\s+/g, ' ').trim()}: ${p.querySelector('b').textContent.replace(/\s+/g, ' ').trim()}` : ''; });
    ok(adh === `Planned workouts, 4 weeks: ${want.done} of ${want.need}`, '15. adherence as workouts: 11 of the 12 planned in the 4 full weeks before', adh);
    // Since 2.94 the line names the average, the weeks it covers in its i (item 170 b).
    // 3.0 says the weeks in the line itself, and keeps the i for weeks left out of the average (tests/stats-page.js, "the weeks averaged are said"): none here.
    const reg = await ev(() => { const p = document.getElementById('avgLine'); const i = p && p.querySelector('.tipi'); return p ? `${p.textContent.replace(/\s+/g, ' ').trim()}${i ? ` [i: ${i.dataset.tip}]` : ''}` : null; });
    ok(reg === 'Weekly sets, average of the last 4 weeks. The line is where a target starts.' && !!(await ev(() => document.getElementById('chRadar'))), '15. Muscles: the radar, and its bars over the same 4 weeks, every week of the four trained', reg);
    /* Read on down Stats (NEW-138; V, 2026-11-12: the top bar is not to scroll with you and be a blocker): the top bar
       has gone up with the page and takes none of the screen. */
    await page.mouse.move(195, 500); await page.mouse.wheel(0, 900); await wait(800);
    const rd = await ev(() => { const pg = document.getElementById('page') || document.documentElement; return { y: Math.round(pg.scrollTop), bar: Math.round(document.querySelector('header.top').getBoundingClientRect().bottom) }; });
    ok(rd.y > 52 && rd.bar <= 0, '15. down Stats: the top bar gone up with the page, taking none of the screen', rd);
    ok(!H.P.errors.length, '15. no page errors', H.P.errors);
    await H.P.ctx.close();
  }

  // ---- 16. A bad day on the bench and a small win on raises (r72): every step a tap or typing.
  if (run(16)) {
    const T0 = '2026-11-02';
    const H = await phone(T0);
    const { ev, page } = H;
    const days = [{ id: 'Dp', name: 'Push', items: [['bench', 3, 8, 12, 2, 90, 5], ['dbLateral', 3, 10, 15, 2, 60, 5]] }];
    const sessions = [-14, -7].map(k => ({ date: addD(T0, k), day: 'Dp', ex: [['bench', [[185, 10, 2], [185, 10, 2], [185, 10, 2]]], ['dbLateral', [[20, 10, 2], [20, 10, 2], [20, 10, 2]]]] }));
    await seed(H, { unit: 'lb', days, sessions });
    await H.start();
    let d = await H.draft();
    ok(d.ex[0].tgt && d.ex[0].tgt.kind === 'reps' && d.ex[0].tgt.total === 30 && Number((await H.row(0, 0)).w) === 185, '16. the bench asks 185 lb, last time\'s 30 reps to beat', d.ex[0].tgt);
    for (const s of [0, 1]) { await H.type('w', 0, s, 185); await H.type('r', 0, s, 10); await H.effort(0, s, 2); await H.quiet(); await H.tick(0, s); }
    // The third set missed: 0 reps typed and ticked. The fold that follows is read every frame.
    await H.type('w', 0, 2, 185); await H.type('r', 0, 2, 0);
    await ev(() => { window.__tr = []; const t0 = performance.now(); const f = () => { const a = document.getElementById('blk-1'); window.__tr.push({ y: Math.round((document.getElementById('page')||document.documentElement).scrollTop), a: a ? Math.round(a.getBoundingClientRect().top) : null }); if (performance.now() - t0 < 2800) requestAnimationFrame(f); }; requestAnimationFrame(f); });
    await H.tick(0, 2);
    const missToast = await H.toast();
    for (let k = 0; k < 4; k++) { const m = await ev(() => { const m = window.__ironlog.ui.modal; return m ? m.kind : null; }); if (!m) break; await page.click('#modal [data-act="mOk"]'); await wait(120); }
    await wait(2900);
    const g = await ev(() => { const a = document.getElementById('blk-1'); const pe = document.getElementById('page'), sc = pe || document.documentElement; const want = a ? parseFloat(getComputedStyle(a).scrollMarginTop) + (parseFloat(getComputedStyle(sc).scrollPaddingTop) || 0) + (pe ? pe.getBoundingClientRect().top : 0) : null; return { tr: window.__tr, top: a ? Math.round(a.getBoundingClientRect().top) : null, want, folded: !!document.querySelector('#blk-0.folded'), missed: window.__ironlog.state.draft.ex[0].sets[2] }; });
    ok(g.missed && g.missed.done && +g.missed.r === 0, '16. the third bench set is kept as missed, 0 reps ticked', g.missed);
    // What the toast says is what the app then does (NEW-66): a missed set never earns a step, while a step earned before still stands (below).
    ok(missToast.trim() === 'Logged as missed.', '16. the toast as the 0 is ticked says what the tap did, "Logged as missed." (V, 2026-11-14: the reason is the Guide\'s)', missToast);
    const y0 = g.tr[0].y, y1 = g.tr[g.tr.length - 1].y, lowest = Math.min(...g.tr.map(x => x.y));
    let back = 0; for (let i = 1; i < g.tr.length; i++) if (g.tr[i].a != null && g.tr[i - 1].a != null) back = Math.max(back, g.tr[i].a - g.tr[i - 1].a);
    ok(g.folded && lowest >= Math.min(y0, y1) - 2 && back <= 2 && Math.abs(g.top - g.want) <= 2, '16. finishing the bench brings the raises up in one glide to the top of the screen: never a jump to the session\'s title, never back down', { y0, y1, lowest, back, top: g.top, want: g.want });
    // Raises: 20 lb for 11 at 2 in reserve, one rep more than ever at that load and effort.
    await H.type('w', 1, 0, 20); await H.type('r', 1, 0, 11); await H.effort(1, 0, 2); await H.quiet(); await H.tick(1, 0);
    const pr = await ev(() => { const b = document.querySelector('#view [data-act="sDone"][data-b="1"][data-s="0"]'); const row = b && b.closest('.sg'); return { pr: row && row.dataset.pr || null, toast: (document.getElementById('toast') || {}).innerText || '' }; });
    ok(!!pr.pr && /PR/.test(pr.toast), '16. 20 lb x 11 at 2 in reserve after x 10: a PR on the row and in the toast', pr);
    // A slipped digit: 200 typed for the second raise. The row under it keeps 20 until it is fixed (NEW-263, 2.80).
    await H.type('w', 1, 1, 200);
    const slip = await H.row(1, 2);
    ok(Number(slip.w) === 20 && !slip.wTyped, '16. 200 typed for the second raise by a slip: the row under it still shows 20, not 200', slip);
    for (const s of [1, 2]) { await H.type('w', 1, s, 20); await H.type('r', 1, s, 11); await H.effort(1, s, 2); await H.quiet(); await H.tick(1, s); }
    const fin = await H.finish();
    const list = await ev(d => window.__ironlog.IDX().prs.filter(p => p.date === d && p.big).map(p => p.exId), T0);
    ok(/PR/.test(fin.recap.text || '') && list.join() === 'dbLateral', '16. the recap names the raises\' PR, and the counted list holds it and nothing for the bench', { list, recap: (fin.recap.text || '').slice(0, 300) });
    // 2.33 (ST-4): History, opened by its tab, says the session's one PR in gold and marks the raises, not the bench.
    await page.click('#tabs [data-tab="history"]'); await wait(200);
    await page.click('#view .hc [data-act="histToggle"]'); await wait(200);
    // 3.0's card: the workout's cup on its head, and a cup on each lift's line that had a PR.
    const hist = await ev(() => { const it = document.querySelector('#view .hc'); const cup = it.querySelector('.hch .prb'); return { tag: cup ? cup.getAttribute('aria-label') : null, marked: [...it.querySelectorAll('.hcb .hl.hpr .n')].map(b => b.innerText.trim()) }; });
    ok(hist.tag === '1 PR smashed' && hist.marked.length === 1 && /Lateral/.test(hist.marked[0]), '16. History says the session\'s one PR in gold, beside the raises and not the bench (2.33)', hist);
    await page.click('#tabs [data-tab="today"]'); await wait(150);
    // A week on: the bench's bad day repeats its target, 185 lb and 31+, as after any weaker session.
    await H.day(addD(T0, 7));
    await H.start();
    d = await H.draft();
    const r0 = await H.row(0, 0);
    ok(Number(r0.w) === 185 && d.ex[0].tgt && d.ex[0].tgt.kind === 'reps' && d.ex[0].tgt.total === 30, '16. a week on, the bench repeats its target: 185 lb, 30 reps to beat, never fewer for the miss, never more weight', { grey: r0.w, tgt: d.ex[0].tgt });
    ok(!H.P.errors.length, '16. no page errors', H.P.errors);
    await H.P.ctx.close();
  }

  if (run(17)) {
    const T0 = '2026-11-10';
    const H = await phone(T0);
    const { ev, page } = H;
    await seed(H, { unit: 'lb', days: [{ id: 'Dp', name: 'Push', items: [['bench', 3, 6, 10, 2, 150]] }], sessions: [] });
    const name = await ev(() => window.__ironlog.EX('bench').name);
    // Stats, its sections open, then Add an old best: the date, the lift, one set of 315 x 1, Finish.
    await page.click('#tabs [data-tab="dash"]'); await wait(200);
    await ev(() => { for (let k = 0; k < 2; k++) { document.querySelectorAll('#view details').forEach(d => { d.open = true; }); window.__ironlog.render(); } });
    // With nothing logged the Lifts section is folded on a phone, so the button is tapped as tests/r70.js taps it.
    await ev(() => document.querySelector('#view [data-act="oldBestOpen"]').click()); await wait(200);
    await page.fill('#modal input[data-pbind="date"]', '2016-03-01'); await page.dispatchEvent('#modal input[data-pbind="date"]', 'change'); await wait(120);
    await page.click('#modal [data-act="pastGo"]'); await wait(250);
    await page.click('#modal [data-act="pickDo"][data-ex="bench"]'); await wait(250);
    await H.type('w', 0, 0, 315); await H.type('r', 0, 0, 1); await H.quiet(); await H.tick(0, 0);
    let fin = await H.finish();
    ok(fin.recap.kind === 'recap' && await ev(() => window.__ironlog.state.sessions.some(x => x.date === '2016-03-01')), '17. the old best is saved on Mar 1, 2016', fin);
    // Today: the bench is back after 10 years, with no load from 315.
    await page.click('#tabs [data-tab="today"]'); await wait(200);
    await ev(() => { const L = window.__ironlog; L.ui.folds['today:session'] = true; L.render(); });
    const today = await H.text();
    // 3.0: a lift's line of Workout Preview says what it is asked beside its name, "Start light" over "10 years away" (tests/longbreak.js, 7).
    ok(/Barbell Bench Press\s+3 × 6-10, 2 RIR · Best 315×1, Mar 1, 2016\s+Start light\s+10 years away\s/.test(today) && !/about \d+\slb/.test(today), '17. Today says the bench is back after 10 years and asks no load from 315 (2.46: about 215 lb)', today.slice(0, 700));
    // The first session back: 135 x 10 x 3 at 2 in reserve. Nothing since to beat, so no best since you came back.
    await H.start();
    const blank = await H.row(0, 0);
    ok(!blank.wTyped && !(Number(blank.w) > 0), '17. the session\'s first row has no load filled in from 315', blank);
    for (const s of [0, 1, 2]) { await H.type('w', 0, s, 135); await H.type('r', 0, s, 10); await H.effort(0, s, 2); await H.quiet(); await H.tick(0, s); }
    fin = await H.finish();
    ok(fin.recap.kind === 'recap' && !/came back|since your break/i.test(fin.recap.text), '17. the first session back says no best since you came back', fin.recap.text);
    // A week on: the usual step up from 135, nothing from 315.
    await H.day(addD(T0, 7));
    await H.start();
    const r0 = await H.row(0, 0);
    ok(Number(r0.w) === 145, '17. a week on, the bench asks 145 lb, one step up from 135 x 10 x 3 at the top of the range', r0);
    for (const s of [0, 1, 2]) { await H.type('w', 0, s, 145); await H.type('r', 0, s, 10); await H.effort(0, s, 2); await H.quiet(); await H.tick(0, s); }
    fin = await H.finish();
    // 3.0's recap lists each lift with the most it won over its sets (tests/longbreak.js, 6).
    ok(new RegExp(`${name} Best since your break\\s+145×10`).test(fin.recap.text) && !/PR/.test(fin.recap.text.replace('No PRs this time', '')), '17. the recap says 145 x 10 is the best since you came back, and counts no PR under 315 x 1', fin.recap.text);
    // Stats: All-time bests keeps 315 x 1 with its year, and the best since you came back beside it.
    await page.click('#tabs [data-tab="dash"]'); await wait(200);
    await ev(() => { for (let k = 0; k < 2; k++) { document.querySelectorAll('#view details').forEach(d => { d.open = true; }); window.__ironlog.render(); } });
    // 3.0: All-Time Bests is a sheet opened from Records; a lift's row has its heaviest set at the right and its lines under its name.
    if (!(await ev(() => document.getElementById('sec-records').open))) { await page.click('#sec-records > summary'); await wait(200); }
    await page.click('#view [data-act="bestsOpen"]'); await wait(250);
    const row = await ev(() => { const r = document.querySelector('#modal .nav[data-ex="bench"]'); if (!r) return null; const sub = r.querySelector('.a > span'), v = r.querySelector('.v'); const lines = sub ? sub.innerHTML.replace(/<!--[\s\S]*?-->/g, '').split(/<br\s*\/?>/).map(x => x.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean) : []; return [...lines, v ? v.textContent.trim() : '']; });
    ok(row && row.length === 3 && row[2] === '315×1' && /^Heaviest .*315\slb, Mar 1, 2016$/.test(row[0]) && /^Since your break: 145×10\. .*, Nov 17$/.test(row[1]), '17. All-Time Bests: 315 x 1 from 2016 on record, and the best since you came back beside it', row);
    ok(!H.P.errors.length, '17. no page errors', H.P.errors);
    await H.P.ctx.close();
  }

  // ---- 18. A lifter who checks the month from the top bar (V, 2026-11-12): a pull down from the bar at the top of
  // Today brings the month out of the bar, the bar in view above it; a short pull goes back; a day logged, tapped in
  // the month, opens that session in History. Every step a finger on the screen.
  if (run(18)) {
    const T0 = '2026-11-12';
    const H = await phone(T0, { touch: true });
    const { ev, page } = H;
    await seed(H, { unit: 'lb', days: [{ id: 'D1', name: 'Push', items: [['bench', 3, 6, 10, 1, 120, 5]] }], sessions: [{ date: addD(T0, -2), day: 'D1', ex: [['bench', [[135, 8, 1], [135, 8, 1], [135, 8, 1]]]] }] });
    await page.click('#tabs [data-tab="today"]'); await wait(200);
    await ev(() => (document.getElementById('page')||document.documentElement).scrollTo(0, 0)); await wait(100);
    const tp = await touchDriver(page);
    const g = await ev(() => { const h = document.querySelector('header.top').getBoundingClientRect(), b = document.getElementById('wkbar').getBoundingClientRect(); return { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2), barB: Math.round(h.bottom) }; });
    const pull = async n => { await tp('touchStart', g.x, g.y); for (let k = 1; k <= n; k++) { await tp('touchMove', g.x, g.y + k * 15); await wait(16); } await tp('touchEnd', 0, 0); await wait(400); };
    await pull(2);
    ok(!(await ev(() => window.__ironlog.ui.modal)), '18. a short pull on the bar goes back, nothing left open');
    await pull(8);
    const cal = await ev(([x, y]) => {
      const s = document.querySelector('#modal .sheet.fromtop'), e = document.elementFromPoint(x, y), h = document.getElementById('calH');
      return { open: !!s, y: s ? Math.round(s.getBoundingClientRect().top) : null, onBar: !!(e && e.closest('#modal .sheet')), month: h ? h.innerText : '' };
    }, [g.x, g.y]);
    ok(cal.open && Math.abs(cal.y - g.barB) <= 1 && !cal.onBar && /november 2026/i.test(cal.month), '18. a long pull brings this month out of the bar, just under it, the bar not covered', { cal, barB: g.barB });
    const day = await ev(d => { const b = document.querySelector(`#modal .cal-g [data-date="${d}"]`); if (!b) return null; const r = b.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; }, addD(T0, -2));
    if (day) { await page.touchscreen.tap(day.x, day.y); await wait(300); }
    // 3.0: the day opens first, in a sheet with its sets; "Open in History" there goes on to History (tests/week.js, 2).
    const on = await ev(() => { const b = document.querySelector('#modal [data-act="wkOpen"]'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; });
    if (on) { await page.touchscreen.tap(on.x, on.y); await wait(300); }
    const went = await ev(() => { const L = window.__ironlog; const s = L.state.sessions[0]; return { tab: L.ui.tab, open: L.ui.histOpen === (s && s.id), modal: L.ui.modal && L.ui.modal.kind }; });
    ok(!!day && went.tab === 'history' && went.open && !went.modal, '18. Tuesday, logged, tapped in the month: History opens on that session', { day, went });
    ok(!H.P.errors.length, '18. no page errors', H.P.errors);
    await H.P.ctx.close();
  }

  // ---- 19. Dumbbells marked in kg at a gym in pounds (2.66, 390's Release B).
  if (run(19)) {
    const T0 = '2026-11-16';
    const H = await phone(T0);
    await seed(H, { unit: 'lb', days: [{ id: 'P', name: 'Push', items: [['bench', 3, 6, 10, 2, 120], ['dbBench', 3, 8, 12, 2, 90]] }],
      sessions: [14, 7].map(n => ({ day: 'P', date: addD(T0, -n), ex: [['bench', [[185, 8, 2], [185, 8, 2], [185, 8, 2]]], ['dbBench', [[50, 10, 2], [50, 10, 2], [50, 9, 2]]]] })) });
    await H.start();
    const d0 = await H.draft();
    const bb = d0.ex.findIndex(b => b.exId === 'bench'), db = d0.ex.findIndex(b => b.exId === 'dbBench');
    // What each exercise shows of its weights: its badge (the unit) and its load column's heading (what the number is).
    // 3.0: the badge opens Weight and Equipment, where the unit is picked; the sheet stays open for what else is set there.
    // A lift further down shows its name and what it asks until it is opened by a tap: each is opened, then read.
    const heads = async () => { for (let k = 0; k < 4 && await H.page.$('#view .ahn[data-act="bOpen"]'); k++) { await H.page.click('#view .ahn[data-act="bOpen"]'); await wait(200); }
      return H.ev(() => [...document.querySelectorAll('#view section.block')].map(e => `${e.querySelector('.ubadge[data-act="equipOpen"]').textContent.trim()} ${e.querySelector('.sg.head .lh').textContent.trim().toUpperCase()}`)); };
    const h0 = await heads();
    await H.page.click(`#view .ubadge[data-act="equipOpen"][data-b="${db}"]`); await wait(250);
    await H.page.click('#modal [data-act="liftUnit"][data-v="kg"]'); await wait(250);
    const t1 = await H.toast();
    if (await H.ev(() => !!window.__ironlog.ui.modal)) { await H.page.click('#modal [data-act="mClose"]'); await wait(200); }
    const h1 = await heads(); await H.quiet();
    const rows = []; for (const s of [0, 1, 2]) rows.push(await H.row(db, s));
    const hint = await H.ev(b => window.__ironlog.state.draft.ex[b].hint || '', db);
    // 3.0: the heaviest set is a cell of the strip over the sets, "Heaviest, <its day>" over the set (tests/progression.js, P-43).
    const heavy = await H.ev(b => { const c = [...document.querySelectorAll(`#strip-${b} .l`)].find(x => /^Heaviest, /.test(x.textContent.trim())); const v = c && c.parentElement.querySelector('.v'); return v ? `Heaviest ${v.textContent.replace(/\s+/g, ' ').trim()}` : ''; }, db);
    const w = Number(rows[0].w);
    // 50 lb is 22.68 kg: the nearest dumbbell in kg is a whole half kilogram within 4% of it.
    ok(h0[db] === 'lb EACH' && h1[db] === 'kg EACH' && h1[bb] === 'lb TOTAL' && /in kg/.test(t1) && Math.abs(w - 22.68) / 22.68 < 0.04 && Math.abs(w * 2 - Math.round(w * 2)) < 1e-9 && rows.every(r => Number(r.w) === w) && /at \d+(\.\d)?\skg per dumbbell/.test(hint) && !/\slb/.test(hint.replace(/^Last[^.]*\.\s*/, '')) && /^Heaviest 50\slb×10/.test(heavy),
      '19. kg picked in the dumbbells\' sheet: their badge kg, their rows the nearest dumbbell in kg, the target in kg, last time and the heaviest quoted as typed (50 lb), the bench still in lb', { h0, h1, t1, rows, hint, heavy });
    // The sets done as asked: the reps in grey typed, at 2 in reserve, each ticked. The dumbbells come first, while the
    // bench is untouched, so they move up above it.
    const set = async (b, s, r) => { await H.type('r', b, s, r); await H.effort(b, s, 2); await H.quiet(); await H.tick(b, s); };
    await set(db, 0, rows[0].r);
    const db1 = await H.at('dbBench'), bb1 = await H.at('bench');
    ok(db1 === 0 && bb1 === 1, '19. the dumbbells, started ahead of the untouched bench, move up above it', { db1, bb1 });
    for (const [b, s, r] of [[db1, 1, rows[1].r], [db1, 2, rows[2].r], [bb1, 0, 8], [bb1, 1, 8], [bb1, 2, 8]]) await set(b, s, r);
    const fin = await H.finish();
    const saved = await H.ev(() => { const L = window.__ironlog; const s = [...L.state.sessions].sort((a, b) => (a.date < b.date ? 1 : -1))[0]; const x = s.ex.find(b => b.exId === 'dbBench'); return { sid: s.id, w: x.sets.map(t => t.w), units: x.sets.map(t => L.typedLabel(L.EX('dbBench'), t.w)) }; });
    await H.ev(sid => { const L = window.__ironlog; L.ui.tab = 'history'; L.ui.histOpen = sid; L.render(); }, saved.sid); await wait(200);
    const hist = await H.text();
    ok(saved.sid !== 'h1' && saved.w.every(x => Math.abs(x - w) < 1e-9) && new RegExp(`${w} ?kg|kg[^\\n]*${w}`).test(hist) && /185/.test(hist), '19. Finish saves the dumbbells at the kilograms done; History shows them in kg and the bench at 185 lb', { saved, fin, hist: hist.slice(0, 600) });
    await H.day(addD(T0, 7));
    await H.ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); }); await wait(100);
    await H.start();
    const d2 = await H.draft();
    const db2 = d2.ex.findIndex(b => b.exId === 'dbBench'), bb2 = d2.ex.findIndex(b => b.exId === 'bench');
    const h2 = await heads();
    const hint2 = await H.ev(b => window.__ironlog.state.draft.ex[b].hint || '', db2), bhint = await H.ev(b => window.__ironlog.state.draft.ex[b].hint || '', bb2);
    ok(h2[db2] === 'kg EACH' && h2[bb2] === 'lb TOTAL' && new RegExp(`Last \\(Nov 16\\): ${w}×`).test(hint2) && !/\slb/.test(hint2) && /185|lb/.test(bhint), '19. the week after: the dumbbells read last time in kg, nothing in lb; the bench in lb', { h2, hint2, bhint });
    ok(!H.P.errors.length, '19. no page errors', H.P.errors);
    await H.P.ctx.close();
  }

  // ---- 20. Wins and weak spots (2.90, V 2026-12-13): a lifter whose bench and press go up a step a week for ten weeks while
  // the row and the leg press stay flat logs today's session, reads Stats, opens Strength and the row's card, takes the leg press
  // out of the routine and reads Stats again. Every step a tap or typing.
  if (run(20)) {
    const T0 = '2026-11-16';
    const H = await phone(T0);
    const lifts = [['bench', 185, 8, 5], ['ohp', 95, 8, 5], ['bbRow', 135, 8, 0], ['legPress', 270, 10, 0]];
    await seed(H, { unit: 'lb', days: [{ id: 'P', name: 'Full', items: lifts.map(([id, , r]) => [id, 3, r === 10 ? 8 : 6, r === 10 ? 12 : 10, 2, 120]) }],
      sessions: Array.from({ length: 10 }, (_, i) => ({ day: 'P', date: addD(T0, 7 * (i - 10)), ex: lifts.map(([id, w, r, up]) => [id, [0, 1, 2].map(() => [w + up * i, r, 2])]) })) });
    // Today's session as the lifter does it: each set's load and reps typed, its effort, ticked; then Finish, which
    // saves each lift with the sets its plan gave it.
    await H.start();
    const d0 = await H.draft();
    for (const [id, w, r, up] of lifts) { const b = d0.ex.findIndex(x => x.exId === id); for (const s of [0, 1, 2]) { await H.type('w', b, s, w + up * 10); await H.type('r', b, s, r); await H.effort(b, s, 2); await H.quiet(); await H.tick(b, s); } }
    await H.finish();
    // Stats as drawn (3.0): what comes first (Progress, then Where to Focus with the coach's change), and Strength where it
    // is open: its lifts, those said to be up apart from the rest, and By Muscle's muscles by key, the weak spots (a row
    // each) with those named as showing no gain or falling.
    const stats = () => H.ev(() => {
      const L = window.__ironlog, t = e => e.innerText.replace(/\s+/g, ' ').trim();
      const sum = document.getElementById('dashSummary'), hd = sum && sum.querySelector(':scope > b'), sd = sum && sum.querySelector('.chg-s');
      const said = e => { const q = e.cloneNode(true); q.querySelectorAll('.tipi').forEach(x => x.remove()); return q.textContent.replace(/\s+/g, ' ').trim(); };
      const top = [...document.querySelectorAll('#view > section')].slice(0, 2).map(e => e.id || e.className);
      const prog = document.querySelector('#view > section.prog');
      const sec = document.getElementById('sec-exercise');
      const groups = {};
      if (sec && sec.open) {
        const key = n => Object.keys(L.ML).find(k => L.ML[k] === n) || n;
        const lifts = [...sec.querySelectorAll('.sec-b > .nav[data-ex]')];
        groups['moving up'] = lifts.filter(r => r.querySelector('.up3')).map(r => r.querySelector('.a b').textContent.trim());
        groups['other lifts'] = lifts.filter(r => !r.querySelector('.up3')).map(r => r.querySelector('.a b').textContent.trim());
        groups['by muscle'] = [...sec.querySelectorAll('.sec-b > .nav[data-m]')].map(r => r.dataset.m);
        groups.rows = groups['by muscle'].slice();
        for (const p of sec.querySelectorAll('.sec-b > p.kv')) { const label = p.querySelector('span').textContent.trim(), names = p.querySelector('b').textContent.trim().split(/, and |, | and /).map(key); groups[label.toLowerCase()] = names; if (/^(No gain to see yet|Falling, not clearly yet)$/.test(label)) groups['by muscle'].push(...names); }
      }
      const pg = L.ui.pages[L.ui.pages.length - 1], h2 = document.querySelector('#view .ph h2');
      const lifts = {}; if (sec && sec.open) for (const r of sec.querySelectorAll('.sec-b > .nav[data-ex]')) lifts[r.querySelector('.a b').textContent.trim()] = t(r.querySelector('.a > span'));
      return { sum: sum ? t(sum) : '', act: hd && sd ? `${said(hd)}. ${said(sd)}` : '', prog: prog ? t(prog) : '', top, groups, lifts, strength: sec && sec.open ? t(sec.querySelector('.sec-b')) : '', open: !!(sec && sec.open), lift: pg && pg.k === 'lift' && h2 ? h2.textContent.trim() : '', head: [...document.querySelectorAll('#liftNext > span')].map(t).join(' ') };
    });
    const counted = /\b\d+ (lifts? )?(up|stuck|down)\b|\bStuck\b|Progressing|Regressing|Stalled\.|Mixed\.|No Gain|\d+ (muscles|lifts) down/;
    await H.page.click('#tabs [data-tab="dash"]'); await wait(200);
    let s = await stats();
    const co = await H.ev(() => window.__ironlog.coach());
    const oneLift = !!(co.act && co.act.sec === 'exercise');
    // 3.0: Progress and Where to Focus took the three tiles' place (tests/stats-page.js, "then Where to Focus"); a change about one lift gives its place to a muscle, or to saying none is behind.
    ok(/\bprog\b/.test(s.top[0]) && s.top[1] === 'dashSummary' && (oneLift ? s.act !== co.text : s.act === co.text) && !counted.test(`${s.prog} ${s.sum}`),
      '20. two lifts rising and two flat: Stats opens with its three tiles, then the coach\'s one change unless it is about one lift, with no word or count of lifts stuck (V, 2026-12-13)', { s, co: co.text });
    // Strength opened by its title: the bench and the press Moving Up; nothing in it counts the lifts stuck.
    await H.page.click('#sec-exercise > summary'); await wait(200);
    s = await stats();
    const weak1 = await H.ev(() => window.__ironlog.IDX().scores.filter(x => x.word === 'down' || x.word === 'flat').map(x => x.m).sort());
    ok(s.open && JSON.stringify((s.groups['moving up'] || []).slice().sort()) === JSON.stringify(['Barbell Bench Press', 'Standing Overhead Press']) && !counted.test(s.strength) && JSON.stringify((s.groups['by muscle'] || []).slice().sort()) === JSON.stringify(weak1),
      '20. Strength: the bench and the press Moving Up, the weak spots the muscles the rule names, and no lift listed as stuck', { groups: s.groups, weak1 });
    // Muscles opened by its title: the muscles with a target are the list; those with none wait behind Show N More.
    await H.page.click('#sec-volume > summary'); await wait(200);
    const musRows = () => H.ev(() => [...document.querySelectorAll('#sec-volume .mrow')].map(r => r.textContent.replace(/\s+/g, ' ').trim()));
    const mus0 = await musRows();
    const more = await H.ev(() => { const b = document.querySelector('#sec-volume [data-act="dashMore"][data-k="tracked"]'); return b ? b.textContent.trim() : null; });
    const nMore = more ? +((more.match(/^(\d+) More$/) || [])[1] || 0) : 0;
    if (more) { await H.page.click('#sec-volume [data-act="dashMore"][data-k="tracked"]'); await wait(200); }
    const mus1 = await musRows();
    // 3.0: a muscle with no target says "No target" where its bar would be ("tracked" at the row's end before), and the button reads "N More".
    ok(mus0.length > 0 && !mus0.some(t => /No target/.test(t)) && nMore > 0 && mus1.filter(t => /No target/.test(t)).length === nMore && mus1.length === mus0.length + nMore,
      '20. Muscles lists the muscles with a target; those with none wait behind Show N More, and a tap shows them', { mus0, more, mus1 });
    await H.page.click('#sec-volume > summary'); await wait(150);
    // The row tapped in Strength (3.0: every lift logged is a row there, and opens its own page; Any Lift's list is gone):
    // under what it is asked next, its page says no gain, and over how long.
    await H.page.click('#sec-exercise .nav[data-ex="bbRow"]'); await wait(300);
    s = await stats();
    ok(s.lift === 'Barbell Row' && / No gain over 10 weeks\./.test(s.head), '20. the row picked in Any Lift: its card says no gain, and over how long', { lift: s.lift, head: s.head });
    await H.page.click('#view .bk'); await wait(250);
    // The leg press taken out of the routine on Plan: its row opened, then Remove.
    await H.page.click('#tabs [data-tab="program"]'); await wait(200);
    // 3.0's Plan: a tile a day opens the workout, its lifts a row each; an opened lift has Remove.
    const item = '#view .pd .pl[data-act="toggleItem"]';
    if (!(await H.page.$(item))) { await H.page.click('#view .w7 button:not([disabled])'); await wait(400); }
    const lp = await H.ev(q => { const b = [...document.querySelectorAll(q)].find(x => /Leg Press/.test(x.textContent)); return b ? b.dataset.uid : null; }, item);
    await H.page.click(`${item}[data-uid="${lp}"]`); await wait(150);
    await H.page.click('#view [data-act="iDel"]'); await wait(150);
    const gone = await H.ev(() => !window.__ironlog.activeRoutine().days.some(d => d.items.some(i => i.exId === 'legPress')));
    await H.quiet();
    await H.page.click('#tabs [data-tab="dash"]'); await wait(200);
    s = await stats();
    const read = await H.ev(() => window.__ironlog.IDX().exStats.legPress.trend.word);
    // 3.0's Strength lists every lift logged with its first and latest sets (tests/stats-page.js, "and every lift logged is
    // one tap away"), so the leg press keeps a row: it says its sets and no more, it is not among the lifts up, and the
    // quads, which only it trained, are named nowhere under By Muscle.
    ok(gone && read === null && s.lifts['Leg Press'] === '270×10, same as Sep 7' && !Object.entries(s.groups).some(([k, x]) => k !== 'other lifts' && (x.includes('Leg Press') || x.includes('quads'))) && !counted.test(s.strength) && !counted.test(s.sum),
      '20. with the leg press taken out of the routine, it is read no more: no word for it, and nowhere in Strength', { gone, read, s });
    ok(!H.P.errors.length, '20. no page errors', H.P.errors);
    await H.P.ctx.close();
  }

  // ---- 21. A lifter who picks Sunset Coast and trains (2.77.1, V 2026-11-21): every step a tap or typing. The
  // style changes colours and art only: the same workout is saved as in Standard, and Standard comes back as it was.
  if (run(21)) {
    const T0 = '2026-11-23'; // a Monday
    const H = await phone(T0);
    const { ev, page } = H;
    await seed(H, { unit: 'lb', days: [{ id: 'A', name: 'Push', items: [['bench', 2, 6, 10, 1, 90, 5]] }], sessions: [{ day: 'A', date: '2026-11-16', ex: [['bench', [[185, 8, 1], [185, 8, 1]]]] }] });
    // 3.0: Settings is seven pages, and "Style" is a row of choices on Look.
    await page.click('#tabs [data-tab="settings"]'); await wait(150);
    await page.click('#view [data-act="setOpen"][data-g="look"]'); await wait(150);
    await page.click('#set-style [data-act="setTo"][data-s="style"][data-v="sunset"]'); await wait(150);
    const v = n => ev(n => getComputedStyle(document.documentElement).getPropertyValue(n).trim().toLowerCase(), n);
    ok((await ev(() => document.documentElement.dataset.style)) === 'sunset' && (await v('--bg')) === '#0b0614', '21. Style, Sunset Coast: the page turns to the night palette');
    await page.click('#tabs [data-tab="today"]'); await wait(150);
    const today = await ev(() => { const h = document.querySelector('#view .hero'); const b = h.querySelector('[data-act="startSession"]:not([data-light="1"])'); const cs = getComputedStyle(b); const d = document.querySelector('.wkbar .w.on .dn'); const a = h.querySelector('.sunart'); return { art: !!a && getComputedStyle(a).display !== 'none', btn: cs.backgroundImage, ink: cs.color }; });
    // Painted, not only placed: a patch at the top of the sun drawn with the art and with it hidden must differ.
    const patch = await ev(() => { const b = document.querySelector('#view .hero .sunart .sun').getBoundingClientRect(); return { x: b.left + b.width / 2 - 8, y: b.top + 4, width: 16, height: 8 }; });
    const withArt = await page.screenshot({ clip: patch });
    await ev(() => { document.querySelector('#view .hero .sunart').style.visibility = 'hidden'; }); const without = await page.screenshot({ clip: patch });
    await ev(() => { document.querySelector('#view .hero .sunart').style.visibility = ''; });
    ok(today.art && !withArt.equals(without) && /linear-gradient/.test(today.btn) && today.ink === 'rgb(22, 3, 26)', '21. Today: the sun and palms painted on the card, Start in the sunset gradient with dark text', today);
    await H.start();
    await H.type('w', 0, 0, 190); await H.type('r', 0, 0, 8); await H.tick(0, 0);
    const rest = await ev(() => { const t = document.getElementById('timer'); const cs = getComputedStyle(t); return { shown: !t.hidden, bg: cs.backgroundImage, ink: cs.color, done: t.classList.contains('done') }; });
    ok(rest.shown && !rest.done && /linear-gradient/.test(rest.bg) && rest.ink === 'rgb(255, 243, 251)', '21. the rest timer is the dusk strip, its text light', rest);
    await ev(t => window.__setClock(t), T0 + 'T09:05:00'); await wait(1300);
    const over = await ev(() => { const t = document.getElementById('timer'); const cs = getComputedStyle(t); return { done: t.classList.contains('done'), shown: !t.hidden, bg: cs.backgroundColor, img: cs.backgroundImage, ink: cs.color }; });
    ok(over.shown && over.done && over.bg === 'rgb(255, 46, 136)' && over.img === 'none' && over.ink === 'rgb(22, 3, 26)', '21. when rest ends it stays up and turns full neon pink, its text dark', over);
    await H.type('w', 0, 1, 190); await H.type('r', 0, 1, 7); await H.tick(0, 1);
    await H.finish();
    const saved = await ev(() => { const S = window.__ironlog.state.sessions; const x = S[S.length - 1]; return x && x.date === '2026-11-23' ? x.ex[0].sets.map(s => [Math.round(s.w / 0.45359237), s.r]) : null; });
    ok(JSON.stringify(saved) === JSON.stringify([[190, 8], [190, 7]]), '21. Finish saves the sets as typed, as in Standard', saved);
    const wk = await ev(() => { const d = document.querySelector('.wkbar .w.today.on .dn'); return d ? { bg: getComputedStyle(d).backgroundImage, ink: getComputedStyle(d).color } : null; });
    ok(wk && /linear-gradient/.test(wk.bg) && wk.ink === 'rgb(22, 3, 26)', '21. today, trained, in the week bar in the sunset gradient with dark text', wk);
    // At 320 px nothing scrolls sideways on any tab, the titles' gradient included.
    await page.setViewportSize({ width: 320, height: 700 }); await wait(150);
    const wide = [];
    for (const t of ['today', 'program', 'dash', 'history', 'settings']) { await page.click(`#tabs [data-tab="${t}"]`); await wait(200); const w = await ev(() => (document.getElementById('page')||document.documentElement).scrollWidth); if (w > 320) wide.push(t + '=' + w); }
    ok(!wide.length, '21. at 320 px no tab scrolls sideways', wide);
    await page.setViewportSize({ width: 390, height: 844 }); await wait(100);
    await page.reload(); await page.waitForFunction(() => window.__ironlog && window.__ironlog.state); await wait(200);
    ok((await ev(() => document.documentElement.dataset.style)) === 'sunset', '21. Sunset Coast is still chosen after a reload');
    await page.click('#tabs [data-tab="settings"]'); await wait(150);
    if (!(await page.$('#set-style'))) { await page.click('#view [data-act="setOpen"][data-g="look"]'); await wait(150); }
    await page.click('#set-style [data-act="setTo"][data-s="style"]:has-text("Standard")'); await wait(150);
    const back = await ev(() => ({ style: document.documentElement.dataset.style || null, stored: 'style' in window.__ironlog.state.settings, accent: document.documentElement.dataset.accent, chips: document.querySelectorAll('#set-accent [data-act="setTo"][data-s="accent"]').length }));
    ok(!back.style && !back.stored && back.accent === 'ember' && back.chips === 7 && (await v('--bg')) === '#08090b' && (await v('--volt')) === '#ff6a2b', '21. Standard again: nothing stored, Ember and its swatches back as before', back);
    ok(!H.P.errors.length, '21. no page errors', H.P.errors);
    await H.P.ctx.close();
  }

  // ---- 22. A split squat on a plate-loaded machine and on a pin machine (2.80, 2026-11-29).
  if (run(22)) {
    const T0 = '2026-11-30'; // a Monday
    const H = await phone(T0);
    const { ev, page } = H;
    // His own machine lift, made in Plan as a machine (the app reads a machine as a stack until told otherwise), and two
    // Mondays on the Atlantis plate machine typed as the plates' total: 70 lb, 35 a side, 12 and 12 at 1 in reserve.
    await ev(() => { const S = window.__ironlog.state; S.exercises.push({ id: 'c_ssq', name: 'Split Squat Machine', primary: 'quads', secondary: ['glutes'], equip: 'machine', bw: false, rare: false, perSide: false, note: '', custom: true, archived: false, inc: null, plates: null }); });
    await seed(H, { unit: 'lb', days: [{ id: 'L', name: 'Legs', items: [['c_ssq', 2, 8, 12, 1, 90]] }], sessions: [{ day: 'L', date: addD(T0, -14), ex: [['c_ssq', [[70, 11, 1], [70, 11, 1]]]] }, { day: 'L', date: addD(T0, -7), ex: [['c_ssq', [[70, 12, 1], [70, 12, 1]]]] }] });
    await ev(() => { const e = window.__ironlog.state.exercises.find(x => x.id === 'c_ssq'); e.machines = { 0: 'Atlantis PW335' }; window.__ironlog.saveNow(); });
    const card = () => ev(() => { const h = document.querySelector('#blk-0 .sg.head .lh'); const t = document.querySelector('#blk-0 .mctag'); return { head: h ? h.innerText.trim().toUpperCase() : null, machine: t ? t.textContent.trim() : null }; });
    // 3.0: the lift's badge opens Weight and Equipment, where what loads it is picked; the sheet stays open, so what it
    // said is read and each sheet still open is closed.
    const shut = async () => { await ev(() => { const L = window.__ironlog; for (let i = 0; i < 3 && L.ui.modal; i++) L.ACT.mClose(); }); await wait(120); };
    const kind = async v => { await page.click('#view .ubadge[data-act="equipOpen"][data-b="0"]'); await wait(200); await page.click(`#modal [data-act="liftKind"][data-v="${v}"]`); await wait(250); const t = await H.toast(); await shut(); return t; };
    const typed = () => ev(() => window.__ironlog.state.sessions.filter(x => x.ex.some(b => b.exId === 'c_ssq')).map(x => x.date + ':' + x.ex[0].sets.map(s => Math.round(s.w / 0.45359237) + 'x' + s.r).join(',')));
    await H.start();
    const before = { card: await card(), row: await H.row(0, 0) };
    // Every set at the top of the range, and a stack steps 10 lb (docs/EVIDENCE.md, Load steps by equipment): 12 at 70 with
    // one left is about 7 at 80, over two thirds of the range's bottom, so 80 is next.
    ok(before.card.head === 'STACK' && Number(before.row.w) === 80 && before.card.machine === 'Atlantis PW335', '22. on Atlantis, as a stack: the column says Stack, and 12 and 12 at 70 bring 80, the next pin, about 7 reps', before);
    const log0 = await typed();
    const said = await kind('plates');
    const after = { card: await card(), row: await H.row(0, 0), toast: said };
    // Plates step by a pair of the smallest plates a gym keeps, 2.5 lb a side (the same entry).
    ok(after.card.head === 'TOTAL' && Number(after.row.w) === 75 && /on plates/.test(after.toast), '22. Plates tapped in the lift\'s lb sheet: the column says Total and the next load is 75, a 2.5 lb plate a side', after);
    ok(JSON.stringify(await typed()) === JSON.stringify(log0), '22. nothing logged changes: both Mondays still 70 x 12 as typed', await typed());
    for (const s of [0, 1]) { await H.type('w', 0, s, 75); await H.type('r', 0, s, 10); await H.effort(0, s, 1); await H.quiet(); await H.tick(0, s); }
    await H.finish();
    // The next Monday, at the other gym: a pin-loaded split squat, added in the Machine sheet by name.
    await H.day(addD(T0, 7));
    await H.start();
    // 3.0: the menu's "Weight and Equipment" holds the row that opens the machines' sheet.
    await page.click('#view [data-act="bMenu"][data-b="0"]'); await wait(100);
    await page.click('#modal [data-op="equipOpen"]'); await wait(120);
    await page.click('#modal [data-act="machineOpen"]'); await wait(150);
    await page.click('#modal [data-act="machineNaming"][data-k="new"]'); await wait(150);
    await page.fill('#mcName', 'Hammer pin'); await page.click('#modal [data-act="machineNameSave"]'); await wait(200);
    await shut();
    const pin = await card();
    // Plates were said of the Atlantis alone: a machine added has none of its own, so it reads the lift's own setting.
    ok(pin.head === 'STACK' && pin.machine === 'Hammer pin', '22. Hammer pin added: plates were said of the Atlantis alone, so the pin machine reads as a stack with nothing tapped', pin);
    for (const s of [0, 1]) { await H.type('w', 0, s, 50); await H.type('r', 0, s, 12); await H.effort(0, s, 1); await H.quiet(); await H.tick(0, s); }
    await H.finish();
    // The Monday after, back at the Atlantis: picked by its name in the Machine sheet, plates again, from its own 75 x 10.
    await H.day(addD(T0, 14));
    await H.start();
    const onPin = await card();
    await page.click('#view [data-act="bMenu"][data-b="0"]'); await wait(100);
    await page.click('#modal [data-op="equipOpen"]'); await wait(120);
    await page.click('#modal [data-act="machineOpen"]'); await wait(150);
    const k0 = await ev(() => [...document.querySelectorAll('#modal [data-act="machinePick"]')].find(b => /Atlantis/.test(b.closest('.mcrow') ? b.closest('.mcrow').innerText : b.innerText))?.dataset.k);
    await page.click(`#modal [data-act="machinePick"][data-k="${k0}"]`); await wait(250);
    await shut();
    const back = { card: await card(), row: await H.row(0, 0) };
    ok(onPin.head === 'STACK' && onPin.machine === 'Hammer pin' && back.card.head === 'TOTAL' && back.card.machine === 'Atlantis PW335' && Number(back.row.w) === 75,
      '22. the week after: on Hammer pin, a stack, as last done; Atlantis picked by name is on plates again with nothing tapped, asking 75 from its own 75 x 10 (10 reps, short of the top, the load repeats)', { onPin, back });
    ok(JSON.stringify(await typed()) === JSON.stringify([addD(T0, -14) + ':70x11,70x11', addD(T0, -7) + ':70x12,70x12', T0 + ':75x10,75x10', addD(T0, 7) + ':50x12,50x12']), '22. History keeps every session as typed', await typed());
    ok(!H.P.errors.length, '22. no page errors', H.P.errors);
    await H.P.ctx.close();
  }

  // ---- 23. Breaks taken as a lifter takes them (2.83, NEW-283; V 2026-12-07: never "counted against me", and "easily
  // optionality to carry over or skip a day"; and a lifter wants a deload asked about every 4 to 6 weeks and a
  // choice when back from an injury). Mon Legs, Wed Push, Fri Pull on 5 lb steps, six straight weeks logged. Each number
  // below is worked out here from the rules, not read from the app: a deload is half the sets at about 90% in whole steps under
  // (225 lb is 200, 185 is 165, 135 is 120); a deload sets no target; three sets at the top of 5 to 8 step up 5 lb.
  if (run(23)) {
    const T0 = '2026-11-16'; // a Monday, after six weeks from Oct 5
    const H = await phone(T0);
    const { ev, page } = H;
    const D = [{ id: 'L', name: 'Legs', items: [['backSquat', 3, 5, 8, 2, 120, 5]] }, { id: 'r1', name: 'Rest', rest: true, items: [] }, { id: 'P', name: 'Push', items: [['bench', 3, 8, 12, 2, 120, 5]] }, { id: 'r2', name: 'Rest', rest: true, items: [] }, { id: 'U', name: 'Pull', items: [['bbRow', 3, 8, 12, 2, 90, 5]] }, { id: 'r3', name: 'Rest', rest: true, items: [] }, { id: 'r4', name: 'Rest', rest: true, items: [] }];
    const three = (w, r) => [[w, r, 2], [w, r, 2], [w, r, 2]];
    const sessions = [];
    for (let k = 6; k >= 1; k--) { const m = addD(T0, -7 * k); sessions.push({ date: m, day: 'L', ex: [['backSquat', three(225, 6)]] }, { date: addD(m, 2), day: 'P', ex: [['bench', three(185, 10)]] }, { date: addD(m, 4), day: 'U', ex: [['bbRow', three(135, 10)]] }); }
    await seed(H, { unit: 'lb', name: 'Three Days', steps: { backSquat: 5, bench: 5, bbRow: 5 }, days: D, sessions });
    // Today's card as 3.0 draws it: the date and what the day is over the title ("Mon Nov 16 · Deload"), its one message
    // (#notice), its start (large and orange, or small beside the next workout on a rest day), the week ring.
    const hero = () => ev(() => { const h = document.querySelector('#view .hero'); const q = s => h && h.querySelector(s); const t = s => { const e = q(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; }; const st = q('[data-act="startSession"]'); return { eye: q('.eyebrow') ? q('.eyebrow').textContent.replace(/\s+/g, ' ').trim() : '', ban: t('#notice'), start: st ? st.textContent.trim() : '', primary: !!(st && st.classList.contains('primary')), inNext: !!(st && st.closest('.nxt')), sub: t('.hero-t p.small'), next: t('.nxt .a'), ring: !!q('.ring'), title: q('h2') ? q('h2').textContent.trim() : '' }; });
    // Which day of a break today is: Take a Break, opened from the card, lists what is on ("Deload Nov 16 to Nov 22 · day 1 of 7").
    const onNow = async () => { await page.click('#view .hero [data-act="brkOpen"]:not(#notice [data-act="brkOpen"])'); await wait(150); const rows = await ev(() => { const lab = [...document.querySelectorAll('#modal .brk-lab')].find(p => p.textContent.trim() === 'On and Planned'), ul = lab && lab.nextElementSibling; return ul ? [...ul.querySelectorAll('li .t')].map(e => e.innerText.replace(/\s+/g, ' ').trim()) : []; }); await ev(() => window.__ironlog.ACT.mClose()); await wait(120); return rows.join(' | '); };
    // Every set of the workout done as typed (reps per lift, a load only where given), then Finish.
    const doAll = async reps => { const d = await H.draft(); for (let b = 0; b < d.ex.length; b++) for (let s = 0; s < d.ex[b].sets.length; s++) { await H.type('r', b, s, reps[s] != null ? reps[s] : reps[reps.length - 1]); await H.tick(b, s); } return H.finish(); };
    // Monday after six straight weeks at the same loads: the offer of a lighter week, its Plan, 1 Week, Start.
    let c = await hero();
    // 3.0: the offer is the card's one message, "A deload?" with "Plan" ("deload" is the one word for a lighter week now).
    ok(/^A deload\? 6 full weeks without one\. Take one if you feel run down\. Plan$/.test(c.ban) && c.title === 'Legs', '23. after six straight weeks with no lift up, Today offers a lighter week', c);
    await page.click('#view .hero #notice [data-act="brkOpen"]'); await wait(150);
    // How long is the field "For", 1 Week as the sheet opens.
    await page.selectOption('#modal select[data-bind="brkFor"]', '7'); await wait(80);
    const go = await ev(() => document.querySelector('#modal [data-act="brkGo"]').textContent.trim());
    await page.click('#modal [data-act="brkGo"]'); await wait(150); await H.quiet();
    c = await hero(); c.on = await onNow();
    // 3.0's card on a deload day says "Deload" after the date and keeps "Start Workout" (tests/breaks.js, 2); the day of it is in Take a Break's list.
    ok(go === 'Start 7-Day Deload' && c.eye === 'Mon Nov 16 · Deload · Day 1 of 7' && c.on === 'Deload Nov 16 to Nov 22 · day 1 of 7' && !c.ban && c.start === 'Start Workout' && c.primary, '23. Plan, 1 Week: Start 7-Day Deload; the card says Deload, Day 1 of 7, the ask gone, and starts a deload', { go, c });
    await H.start();
    let d = await H.draft(); let r = await H.row(0, 0);
    ok(d.deload && d.ex[0].sets.length === 2 && Number(r.w) === 200, '23. the deload Monday: the squat 2 sets of 3 at 200 (90% of 225 in whole steps)', { deload: d.deload, sets: d.ex[0].sets.length, w: r.w });
    await doAll([6]);
    await H.day(addD(T0, 2)); c = await hero(); c.on = await onNow(); await H.start(); d = await H.draft(); r = await H.row(0, 0);
    ok(c.eye === 'Wed Nov 18 · Deload · Day 3 of 7' && c.on === 'Deload Nov 16 to Nov 22 · day 3 of 7' && d.deload && d.ex[0].sets.length === 2 && Number(r.w) === 165, '23. Wednesday, day 3 of 7: the bench 2 sets at 165', { c, sets: d.ex[0].sets.length, w: r.w });
    await doAll([10]);
    await H.day(addD(T0, 4)); await H.start(); d = await H.draft(); r = await H.row(0, 0);
    ok(d.deload && Number(r.w) === 120, '23. Friday: the row at 120', { w: r.w });
    await doAll([10]);
    // The Monday after: the deload over by itself, nothing asked; the squat reads its target from before it.
    const M2 = addD(T0, 7);
    await H.day(M2); c = await hero();
    ok(c.eye === 'Mon Nov 23 · Today' && !c.ban && c.start === 'Start Workout' && c.primary, '23. the next Monday the deload is over by itself: no pill, no ask, the usual Start Session', c);
    // A holiday ahead planned on the calendar: Rest, its first day, its last day.
    await page.click('#view .hero [data-act="brkOpen"]'); await wait(150);
    await page.click('#modal [data-act="brkKind"][data-k="rest"]'); await wait(80);
    // 3.0: the two-week calendar comes with "Pick the Days" in the field "For".
    await page.selectOption('#modal select[data-bind="brkFor"]', '0'); await wait(100);
    await page.click(`#modal [data-act="brkDay"][data-d="${addD(M2, 7)}"]`); await wait(80);
    await page.click(`#modal [data-act="brkDay"][data-d="${addD(M2, 13)}"]`); await wait(80);
    const go2 = await ev(() => document.querySelector('#modal [data-act="brkGo"]').textContent.trim());
    await page.click('#modal [data-act="brkGo"]'); await wait(150);
    const toast = await H.toast(); await H.quiet();
    ok(go2 === 'Plan 7 Days of Rest' && toast.split('\n')[0] === 'Rest, Nov 30 to Dec 6' && /Undo/.test(toast), '23. Rest, Nov 30, Dec 6: Plan 7-Day Rest, said once set, with Undo', { go2, toast });
    await H.start(); d = await H.draft(); r = await H.row(0, 0);
    ok(!d.deload && d.ex[0].sets.length === 3 && Number(r.w) === 225 && d.ex[0].tgt && d.ex[0].tgt.kind === 'reps' && d.ex[0].tgt.total === 18, '23. the squat back at 225 with 18 reps to beat, from before the deload', { sets: d.ex[0].sets.length, w: r.w, tgt: d.ex[0].tgt });
    await doAll([8]);
    // Wednesday missed; Thursday the Push carried over, done that day; Friday the Pull as planned.
    await H.day(addD(M2, 3)); c = await hero();
    ok(/^Moved from Wednesday /.test(c.ban) && c.title === 'Push', '23. Thursday, Wednesday missed: the card offers the Push, carried over from Wed', c);
    await H.start(); r = await H.row(0, 0);
    ok(Number(r.w) === 185, '23. the bench at 185, as before the deload', r);
    await doAll([10, 10, 11]);
    await H.day(addD(M2, 4)); c = await hero();
    ok(!c.ban && c.title === 'Pull', '23. Friday: the Pull, nothing carried over once the Push was done', c);
    await H.start(); await doAll([10]);
    // The holiday: rest days, no ring, the start quiet.
    const M3 = addD(M2, 7);
    await H.day(M3); c = await hero(); c.on = await onNow();
    // 3.0's card on a rest day: "Resting" after the date, "Rest" as its title, and the next workout at its foot with a small "Start Now" (tests/breaks.js, 3).
    ok(c.eye === 'Mon Nov 30 · Resting' && c.title === 'Rest' && c.on === 'Rest Nov 30 to Dec 6 · day 1 of 7' && c.start === 'Start Now' && c.inNext && !c.primary && !c.ring, '23. the rest week: Rest, Day 1 of 7, Train Anyway in place of the orange start, no week ring', c);
    // Back: the streak and adherence pass over the rest week, worked out here: eight weeks met (six, the deload, the
    // carried-over week), the rest week neither; adherence over the 3 full weeks of the last 4 that asked anything, 9 of 9.
    const M4 = addD(M3, 7);
    await H.day(M4);
    await ev(() => { const L = window.__ironlog; L.ui.tab = 'dash'; L.render(); (document.getElementById('page') || document.documentElement).scrollTo(0, 0); });
    await page.click('#view > [data-mkey="consistency"] > summary'); await wait(150);
    const cons = await ev(() => { const sec = document.querySelector('#view > [data-mkey="consistency"]'); const sum = sec.querySelector('summary').innerText.replace(/\s+/g, ' ').trim(); const kv = w => { const p = [...sec.querySelectorAll('p.kv, button.kv')].find(x => w.test(x.querySelector('span').textContent.trim())); if (!p) return ''; const q = p.cloneNode(true); q.querySelectorAll('.tipi').forEach(x => x.remove()); return `${q.querySelector('span').textContent.replace(/\s+/g, ' ').trim()}: ${q.querySelector('b').textContent.replace(/\s+/g, ' ').trim()}`; }; return { sum, streak: kv(/^Streak/), adh: kv(/^Planned workouts/), all: sec.innerText.replace(/\s+/g, ' ').slice(0, 600) }; });
    // 3.0: the fold says this week and the streak; inside, "Streak" and "Planned workouts, 3 weeks" are a line each (tests/stats-page.js, 1 and 7).
    ok(cons.streak === 'Streak: 8 weeks, your best' && / · 8-week streak$/.test(cons.sum) && cons.adh === 'Planned workouts, 3 weeks: 9 of 9', '23. back from the holiday: an 8-week streak, adherence 9 of 9 over the 3 weeks that asked', cons);
    await ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); }); await wait(100);
    // A sore knee: Injury, the knee on the body, 1 Week, Flag Knee. The squat stays at last time's 225 (230 otherwise).
    await page.click('#view .hero [data-act="brkOpen"]'); await wait(150);
    await page.click('#modal [data-act="brkKind"][data-k="injury"]'); await wait(80);
    // 3.0: the five joints are a row over the sheet, and how long is the field "How Long".
    await page.click('#modal .seg.five [data-act="brkArea"][data-m="j_knee"]'); await wait(80);
    await page.selectOption('#modal select[data-bind="brkInjFor"]', '7'); await wait(80);
    const go3 = await ev(() => document.querySelector('#modal [data-act="brkGo"]').textContent.trim());
    await page.click('#modal [data-act="brkGo"]'); await wait(150); await H.quiet();
    await H.start(); d = await H.draft(); r = await H.row(0, 0);
    ok(go3 === 'Protect My Knee' && d.ex[0].inj === 'j_knee' && Number(r.w) === 225 && d.ex[0].sets.length === 3, '23. Flag Knee: the squat held at last time\'s 225, all 3 sets, where 8, 8, 8 would have stepped it to 230', { go3, inj: d.ex[0].inj, w: r.w });
    await doAll([8]);
    // A week on: asked how it is; cleared with Ease Back In, the squat comes lighter once.
    const M5 = addD(M4, 7);
    await H.day(M5); c = await hero();
    // 3.0 asks in a section of Today of its own, "Injuries", under the card, with "It's Better" (tests/breaks.js, 8).
    c.ask = await ev(() => { const b = document.querySelector('#view [data-act="injClear"]'), s = b && b.closest('section, details, .card'); return s ? s.innerText.replace(/\s+/g, ' ').trim() : ''; });
    ok(/^Injuries Knee, ready to come back\? /.test(c.ask) && /It's Better/.test(c.ask), '23. a week on, the card asks: Knee, Ready to come back?', c);
    await page.click('#view [data-act="injClear"]'); await wait(150);
    const back = await ev(() => document.querySelector('#modal h3').textContent.trim());
    await page.click('#modal [data-act="injBackGo"][data-how="ease"]'); await wait(150); await H.quiet();
    await H.start(); d = await H.draft(); r = await H.row(0, 0);
    ok(back === 'Knee Better' && d.ex[0].light && d.ex[0].sets.length === 2 && Number(r.w) === 200, '23. Knee cleared., Ease Back In: the squat 2 sets at 200, once', { back, light: d.ex[0].light, sets: d.ex[0].sets.length, w: r.w });
    await doAll([8]);
    await H.day(addD(M5, 7)); await H.start(); d = await H.draft(); r = await H.row(0, 0);
    ok(!d.ex[0].light && d.ex[0].sets.length === 3 && Number(r.w) === 230, '23. the Monday after: the squat at 230, 3 sets, the step its 8, 8, 8 earned', { sets: d.ex[0].sets.length, w: r.w });
    ok(!H.P.errors.length, '23. no page errors', H.P.errors);
    await H.P.ctx.close();
  }

  return finish();
})().catch(e => { console.error(e); process.exit(1); });
