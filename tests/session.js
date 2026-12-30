// The session screen, checked against its written rules (CA-1; the spec "The session screen", L-1 to L-46, in the
// project's claude/ironlog-spec-session.md, built from the code: workout.ts, worksets.ts, worktaps.ts, workfields.ts,
// workfinish.ts, timer.ts, actsstart.ts, actspick.ts and session.ts, V's rulings deciding, and where neither does, what a lifter
// expects). A feature suite: each section is one rule, a lifter's log seeded, the workout started from Today's card
// and driven by taps and typing as a lifter drives it, and what the screen shows and the log then holds compared with
// what the rule gives, with the rule's numbers and the app's own words. A failure names its rule. Each rule was changed
// in a copy of the page to show its check fails there (PENDING, CA-1). The targets themselves are tests/progression.js's
// (P-1 to P-37); saving and sync tests/storage-sync.js's. SESSION_ONLY=L-1,L-5 runs some rules.
const { open, settled, placeOf, asDrawn } = require('./h');
const { spawn } = require('child_process');
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 1200) : ''); } else console.log('ok  ', m); return !!c; };
const FILE = process.argv[2] || 'index.html';
const ONLY = process.env.SESSION_ONLY ? process.env.SESSION_ONLY.split(',') : null;
const run = id => ONLY.includes(id);
// A moved check named by its rule.
const okAs = rule => (c, m, x) => ok(c, `${rule}: ${m}`, x);
const wait = ms => new Promise(r => setTimeout(r, ms));
const DAY = '2026-11-11';
const LB = 0.45359237;

// The rules' numbers, from the spec (each the code's, named where it lives).
const BAR_STEP_LB = 10; // L-8, the bench's load step in lb (formulas.ts, the barbell's step)
const DROP_START = 0.75; // L-11, formulas.ts DROP_START
const ADD_S = 15; // L-16, timer.ts ADD_S
const REST_BENCH = 120, REST_RAISE = 60; // L-15, the plan's rest seconds, seeded below

// What the screen holds, read as a lifter reads it.
const TOAST = () => { const el = document.getElementById('toast'); return el && !el.hidden ? el.innerText.replace(/\s+/g, ' ').replace(/ Undo$/, '').trim() : ''; };
const TOAST_LOG = () => {
  window.__toasts = [];
  const hook = () => {
    const el = document.getElementById('toast');
    if (!el) { setTimeout(hook, 20); return; }
    const note = () => {
      if (el.hidden) return;
      const t = el.innerText.replace(/\s+/g, ' ').replace(/ Undo$/, '').trim(), last = window.__toasts[window.__toasts.length - 1];
      if (t && t !== last) window.__toasts.push(t);
    };
    // A message the app showed as it started, before this watch began, is taken as it stands: the standalone build
    // and WebKit start the app before the first look for the box, and the message then never changes for the watch
    // to see (NEW-143, L-19's removal message).
    note();
    new MutationObserver(note).observe(el, { childList: true, subtree: true, attributes: true, characterData: true });
  };
  hook();
};
/* The strip over a lift's sets, read as one line (3.0; it says what 2.98's line under the lift's name said: the target,
   why, last time and the heaviest set): each cell as "label: number", the target's first with its i left out, then
   each line under them. "Target, 185 lb: 24+ total reps · Last, Nov 7: 23 reps · Heaviest, Nov 7: 185×8". `__target(b)`
   is the first cell alone, `__why(b)` what its i says. */
const STRIP_READ = () => {
  const t = x => (x || '').replace(/\s+/g, ' ').trim();
  const cell = c => { const l = c.querySelector('.l'), v = c.querySelector('.v'); return `${t([...l.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join(''))}: ${t(v.innerText)}`; };
  window.__target = b => { const c = document.querySelector(`#strip-${b} > div`); return c && !c.classList.contains('sp2') ? cell(c) : ''; };
  window.__why = b => { const i = document.querySelector(`#strip-${b} > div .l .tipi`); return i ? t(i.dataset.tip) : ''; };
  window.__strip = b => { const e = document.getElementById(`strip-${b}`); return e ? [[...e.querySelectorAll(':scope > div:not(.sp2), :scope > .sp2 > div')].map(cell).join(' · '), ...[...e.querySelectorAll(':scope > p.x')].map(p => t(p.innerText))].filter(Boolean).join(' ') : ''; };
};
// One exercise's rows: each row's load and reps as the fields show them (typed, or grey as "~n"), and whether ticked,
// a warm-up or a drop set.
const ROWS = b => [...document.querySelectorAll(`#view .sg`)].filter(r => r.querySelector(`[data-act="sDone"][data-b="${b}"]`)).map(r => {
  const w = r.querySelector('input[data-f="w"]'), rr = r.querySelector('input[data-f="r"]');
  const v = f => (!f ? null : f.value !== '' ? f.value : f.placeholder ? '~' + f.placeholder : '');
  return { w: v(w), r: v(rr), done: r.classList.contains('done'), warm: r.classList.contains('warm'), drop: r.classList.contains('drop') };
});

/* A lifter in lb on one day of a routine ("Push": bench 3 x 6 to 10, rest 120 s; lateral raise 2 x 10 to 15, rest
   60 s; o.items replaces them), with last week's session (bench 185 x 8, 8, 7; raises 20 x 12, 12) unless o.fresh.
   o.settings sets settings; o.seed (S, L) changes anything else first. */
async function lifter(o = {}) {
  const items = o.items || [['bench', 3, 6, 10, REST_BENCH], ['dbLateral', 2, 10, 15, REST_RAISE]];
  // o.movable: a clock the check moves (window.__setClock), from 10:00 on the day, as a lifter's day goes on. A page
  // loaded again, an app closed and opened on a later day, is given its time by an init script the check adds before
  // the reload (L-19's reopen), run after this one: a value handed to the script, not storage (in this harness an init
  // script that read localStorage as a page reloaded sometimes gave that page an empty storage) and not the tab's name
  // (WebKit gave the reloaded page none, so it opened on the first day: GitHub's WebKit run of 2.59, NEW-143).
  const P = await open(FILE, { browser: o.browser, w: o.w || 390, h: 844, rir: o.newInstall ? 'shipped' : 'on', clock: (o.day || DAY) + 'T10:00:00', setup: async ctx => { await ctx.addInitScript(TOAST_LOG); await ctx.addInitScript(STRIP_READ); } });
  P.ev = (f, a) => P.page.evaluate(f, a);
  await P.ev(([items, o, LB]) => {
    const L = window.__ironlog; const S = L.state;
    S.settings.onboarded = true; S.settings.unit = 'lb'; S.settings.lastExport = '2026-11-11';
    // The lifter of these checks rates his sets (RIR on), as every phone did before a new install began with it off (L-53,
    // V 2026-12-03); o.newInstall keeps a new install's settings as shipped.
    if (!o.newInstall) S.settings.rirMode = 'on';
    Object.assign(S.settings, o.settings || {});
    const its = (list, p) => list.map(([exId, sets, repMin, repMax, rest], k) => ({ uid: p + k, exId, sets, repMin, repMax, rir: 2, rest, ss: null }));
    // o.more: further days of the routine, as [name, items].
    S.routines = [{ id: 'R1', name: 'Mine', schedule: 'cycle', days: [{ id: 'A', name: 'Push', rest: false, items: its(items, 'i') }, ...(o.more || []).map(([name, list], k) => ({ id: 'D' + k, name, rest: false, items: its(list, 'd' + k + '-') }))] }];
    S.activeRoutineId = 'R1';
    S.sessions = o.fresh ? [] : [{ id: 'last', date: '2026-11-07', dayIdx: 0, dayId: 'A', dayName: 'Push', routineId: 'R1', notes: '', ex: [
      { exId: 'bench', rr: [6, 10], ps: 3, sets: [[185, 8], [185, 8], [185, 7]].map(([w, r]) => ({ w: w * LB, r, rir: 2, done: true })) },
      { exId: 'dbLateral', rr: [10, 15], ps: 2, sets: [[20, 12], [20, 12]].map(([w, r]) => ({ w: w * LB, r, rir: 2, done: true })) }] }];
    // eslint-disable-next-line no-new-func
    if (o.seed) new Function('return ' + o.seed)()(S, L);
    // Read as the app reads a log it opens: cleaned, and each machine session that names no machine named as it reads
    // (a build before 2.70 names none, and one run to show a check fails there reads the log as it did).
    L.state = L.normalize(S);
    localStorage.setItem(L.KEY + '.installLater', '1'); localStorage.setItem(L.KEY + '.tipWake', '1');
    L.invalidate(); L.saveNow(); L.ui.tab = 'today'; L.render();
  }, [items, { settings: o.settings, fresh: !!o.fresh, newInstall: !!o.newInstall, seed: o.seed ? String(o.seed) : '', more: o.more || [] }, LB]);
  await wait(100);
  P.rows = b => P.ev(ROWS, b);
  P.toast = () => P.ev(TOAST);
  P.toasts = () => P.ev(() => window.__toasts.slice());
  P.draft = () => P.ev(() => window.__ironlog.state.draft);
  P.stored = () => P.ev(() => JSON.parse(__stored()));
  P.modal = () => P.ev(() => { const m = window.__ironlog.ui.modal; const el = document.querySelector('#modal .sheet'); return m ? { kind: m.kind, title: m.title || '', text: el ? el.innerText.replace(/\s+/g, ' ') : '', buttons: el ? [...el.querySelectorAll('button')].map(b => b.innerText.trim()) : [] } : null; });
  P.tap = async (sel, ms = 200) => { await P.page.click(sel); await wait(ms); };
  P.close = () => P.browser.close();
  return P;
}
// The day started from Today's card, as a lifter starts it.
async function start(P) { await P.page.click('#tabs [data-tab="today"]'); await wait(120); await P.tap('#view .hero [data-act="startSession"]:not([data-light])', 300); }
/* A lift not yet begun is one line with its next set until it is opened or begun (3.0; tests/lift-order.js holds which
   lifts are open by themselves, tests/taps.js what it costs). A rule about a later lift's rows or what its card says
   opens it first, by a tap on its line, as a lifter opens it: the lift opened is then the one the lifter is on. */
const openLift = (P, b) => P.tap(`#view .block.ah [data-act="bOpen"][data-b="${b}"]`, 200);
// Lift b opened by its name where it is still ahead; an open one is left as it is.
const openIf = async (P, b) => { if (await P.page.$(`#view .block.ah [data-act="bOpen"][data-b="${b}"]`)) await openLift(P, b); };
// Every lift of a long workout opened at once (L.ACT.bOpen is what the tap on its name calls), for a check that reads every card.
const openEvery = async P => { await P.ev(() => { const L = window.__ironlog; for (let i = 0; i < L.state.draft.ex.length; i++) if (document.querySelector(`#blk-${i}.ah`)) L.ACT.bOpen({ dataset: { b: String(i) } }); }); await settled(P.page); await wait(300); };
// Every lift opened that way, one after another: one opened by its name stays open as the next is (tests/lift-order.js, part 1).
const openAll = async P => { for (let k = 0; k < 12 && (await P.page.$('#view .block.ah [data-act="bOpen"]')); k++) await P.tap('#view .block.ah [data-act="bOpen"]', 200); };
const tick = (b, s) => `#view [data-act="sDone"][data-b="${b}"][data-s="${s}"]`;
// A choice in the workout's Workout sheet (2.81, L-51): the sheet opened from its button, then the choice tapped.
const wkOp = async (P, op, ms = 300) => { await P.tap('#view [data-act="wkMenu"]', 250); await P.tap(`#modal [data-op="${op}"]`, ms); };
const field = (f, b, s) => `#view input[data-f="${f}"][data-b="${b}"][data-s="${s}"]`;
/* A machine added in the open Machine sheet (2.70, NEW-168): Add a machine, its name typed (none given, none typed),
   then Add. */
async function addMachine(P, name = '') {
  await P.tap('#modal [data-act="machineNaming"][data-k="new"]', 250);
  if (name) await P.page.fill('#mcName', name);
  await P.tap('#modal [data-act="machineNameSave"]', 300);
}
// A row's button by its action, for exercise b's row s (or the exercise's own when s is null).
const btn = (act, b, s) => `#view [data-act="${act}"][data-b="${b}"]${s == null ? '' : `[data-s="${s}"]`}`;
/* A lift's weights switched as a lifter does it: its badge opens "Weight and Equipment" (3.0: one sheet for the unit,
   the equipment, the load step and the heaviest load), the unit is picked there (L-38), and the sheet, which stays
   open for the next thing, is closed. */
const shut = async X => { if (await X.ev(() => !!window.__ironlog.ui.modal)) { await X.ev(() => window.__ironlog.ACT.mClose()); await wait(200); } };
/* A lift's machines or equipment are a row of "Weight and Equipment" in 3.0 (its ⋯ menu, "Weight and Equipment", then
   the row named Machine or Equipment), where 2.98's ⋯ menu had the row itself. The sheet of them closes back to
   "Weight and Equipment" once one is picked, so `shutAll` closes every sheet still open, as a lifter closes them. */
const shutAll = async X => { for (let k = 0; k < 4; k++) await shut(X); };
/* A workout brought back from "Recently Deleted": a row of History that opens a sheet of them in 3.0 (a section of
   History in 2.98). The sheet stays after a restore, so it is closed. */
const restoreSession = async (X, id) => {
  await X.ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.ui.pages = []; L.ui.tab = 'history'; L.render(); }); await wait(150);
  await X.tap('#view [data-act="trashOpen"]', 250); await X.tap(`#modal [data-act="restore"][data-id="${id}"][data-k="session"]`, 300); await shutAll(X);
};
// The rows of a lift's "Weight and Equipment" by name, as its ⋯ menu opens it: "Machine" or "Equipment" first, then "Unit" and the rest.
const equipRows = async (X, b) => { await X.tap(`#view [data-act="bMenu"][data-b="${b}"]`, 200); await X.tap('#modal [data-act="bMenuDo"][data-op="equipOpen"]', 250); const t = await X.ev(() => [...document.querySelectorAll('#modal .sheet .nav .a b, #modal .sheet .gl')].map(x => x.textContent.trim())); await shutAll(X); return t; };
const toUnit = async (X, b, to) => { await X.tap(`#view [data-act="equipOpen"][data-b="${b}"]`, 250); await X.tap(`#modal [data-act="liftUnit"][data-v="${to}"]`, 300); await X.tap('#modal [data-act="mClose"]', 200); };
/* Settings in 3.0 is a search and seven pages (tests/settings-page.js). "Undo the Last Change" is a row of "Your Data":
   `toUndo` opens that page when the row is not in sight, Settings being the tab shown. A switch is tapped where it
   stands: `setSwitch` opens Settings, the page (`g`: you, gym, workout, look, data, help, more) and taps it. */
const toUndo = async X => {
  await X.ev(() => { const L = window.__ironlog; if (!document.querySelector('#view [data-act="undo"]') && !document.querySelector('#setTab')) { L.ui.pages = []; L.ui.setQ = ''; L.render(); } });
  if (!(await X.page.$('#view [data-act="undo"]'))) await X.tap('#setTab [data-act="setOpen"][data-g="data"]', 250);
};
// A page opened over a tab is left by its "Back", where one is showing: it stays over the tab until then (3.0).
const pageBack = async X => { if (await X.page.$('#view [data-act="pageUp"]')) await X.tap('#view [data-act="pageUp"]', 150); };
const setSwitch = async (X, g, k) => {
  await X.ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.ui.pages = []; L.ui.setQ = ''; L.ui.tab = 'settings'; L.render(); }); await wait(120);
  await X.tap(`#setTab [data-act="setOpen"][data-g="${g}"]`, 200); await X.tap(`#setPage .swt[data-s="${k}"]`, 250);
};
/* One of a lift's load fields set as a lifter sets it (3.0): its ⋯ menu, "Weight and Equipment", the field typed and
   left, the sheet closed. `k` is inc (Load Step) or max (Heaviest Available). */
const loadSet = async (X, b, k, v) => {
  await X.tap(`#view [data-act="bMenu"][data-b="${b}"]`); await X.tap('#modal [data-act="bMenuDo"][data-op="equipOpen"]', 250);
  await X.page.fill(`#modal input[data-lf="${k}"]`, String(v)); await X.page.dispatchEvent(`#modal input[data-lf="${k}"]`, 'change'); await wait(250);
  await shut(X);
};
/* The confirm sheet's buttons, as the lifter taps them. Where 2.98's Finish asked its questions one by one, 3.0's
   "Complete Workout" opens one sheet with sets left to settle (tests/complete.js holds the sheet itself): its
   "Save N Sets" is the yes those questions took, so a rule that goes on to what is saved answers either the same way. */
const mOk = P => P.tap('#modal [data-act="mOk"], #modal [data-act="finSave"]', 250);
const asks = m => !!m && (m.kind === 'confirm' || m.kind === 'finish');
const mAlt = P => P.tap('#modal [data-act="mAlt"]', 250);

const main = async () => {
  /* ---------- L-1: Today's Start starts the day: its exercises, the plan's sets, the targets in grey ---------- */
  if (run('L-1')) {
    const P = await lifter();
    await start(P);
    const d = await P.draft();
    ok(d && d.ex.map(b => b.exId).join() === 'bench,dbLateral', 'L-1: the day\'s exercises, in the plan\'s order', d && d.ex.map(b => b.exId));
    await openLift(P, 1);
    const b0 = await P.rows(0), b1 = await P.rows(1);
    ok(b0.length === 3 && b1.length === 2, 'L-1: each with the plan\'s sets (3 and 2)', [b0.length, b1.length]);
    ok(b0.every(r => r.w === '~185') && b0.map(r => r.r).join() === '~8,~8,~7' && b1.every(r => r.w === '~20' && r.r === '~12'), 'L-1: every row shows the target in grey: last time\'s load and reps to beat (P-8)', { b0, b1 });
    ok(b0.concat(b1).every(r => !r.done), 'L-1: nothing is ticked yet');
    await P.close();
  }

  /* ---------- L-2: one workout in progress at a time ---------- */
  if (run('L-2')) {
    const P = await lifter();
    await start(P);
    const id = (await P.draft()).id;
    await P.tap('#tabs [data-tab="history"]', 150); await P.tap('#tabs [data-tab="today"]', 200);
    ok(await P.ev(id => !!document.querySelector('#view [data-act="sDone"]') && window.__ironlog.state.draft.id === id, id), 'L-2: while it is in progress, Today shows the workout itself', await P.ev(() => document.getElementById('view').innerText.slice(0, 120)));
    await P.ev(() => window.__ironlog.ACT.startSession({ dataset: { day: '0', light: '0' } })); await wait(250);
    ok((await P.draft()).id === id && (await P.toasts()).includes('Your workout is open. Complete or discard it first.'), 'L-2: starting another opens the one in progress and says "Your workout is open. Complete or discard it first." (3.0; "Your workout is open. Finish or Discard it first." in 2.78.2)', await P.toasts());
    await P.close();
  }

  /* ---------- L-3: the workout survives the app closing, everything typed with it ---------- */
  if (run('L-3')) {
    const P = await lifter();
    await start(P);
    await P.page.fill(field('w', 0, 0), '190'); await P.page.fill(field('r', 0, 0), '9'); await P.tap(tick(0, 0));
    await P.page.fill(field('r', 0, 1), '7'); await wait(600);
    await P.page.reload(); await P.page.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.chart); await wait(300);
    if (!(await P.ev(() => !!document.querySelector('#view [data-act="sDone"]')))) await start(P);
    const r = await P.rows(0);
    ok(r[0].w === '190' && r[0].r === '9' && r[0].done && r[1].r === '7' && !r[1].done, 'L-3: reopened, the ticked set and the reps typed on the next are there as they were', r);
    await P.close();
  }

  /* ---------- L-4: backing out keeps the workout, and Today resumes it ---------- */
  if (run('L-4')) {
    const P = await lifter();
    await start(P);
    await P.tap(tick(0, 0));
    await P.tap('#view [data-act="wkMenu"]', 250);
    const away = await P.ev(() => { const b = document.querySelector('#modal [data-op="wkAway"]'); return b ? b.textContent.trim() : null; });
    await P.ev(() => window.__ironlog.ACT.mClose()); await wait(150);
    ok(away === 'Save for Later', 'L-4: the button to step away from the workout reads "Save for Later" (V, 2026-11-13: it read "Save and leave")', away);
    await wkOp(P, 'wkAway', 300);
    ok((await P.toasts()).includes('Saved. Resume it from Today.') && (await P.ev(() => window.__ironlog.ui.tab)) === 'today', 'L-4: backing out says "Saved. Resume it from Today." and goes to Today', await P.toasts());
    await P.tap('#view .hero [data-act="startSession"], #view .hero [data-act="wkResume"]', 300);
    const r = await P.rows(0);
    ok(r.length === 3 && r[0].done, 'L-4: Resume opens it with its ticked set', r);
    await P.close();
  }

  /* ---------- L-5: a tick takes the grey numbers as the set's own ---------- */
  if (run('L-5')) {
    const P = await lifter();
    await start(P);
    await P.tap(tick(0, 0));
    const s = (await P.draft()).ex[0].sets[0];
    ok(s.done && Math.abs(s.w - 185 * LB) < 0.01 && s.r === 8, 'L-5: ticking a grey row saves its grey load and reps as the set\'s own (185 x 8)', s);
    ok((await P.rows(0))[0].w === '185' && (await P.rows(0))[0].r === '8', 'L-5: the row then shows them as numbers, not grey', (await P.rows(0))[0]);
    const st = await P.stored();
    ok(st.draft.ex[0].sets[0].done === true, 'L-5: and the tick is saved on the phone (S-1)');
    await P.close();
  }

  /* ---------- L-6: a set needs reps, and a loaded lift a load ---------- */
  if (run('L-6')) {
    const P = await lifter({ fresh: true });
    await start(P);
    const r = await P.rows(0);
    await P.tap(tick(0, 0));
    ok(!(await P.draft()).ex[0].sets[0].done && (await P.toasts()).includes('Add the weight first'), 'L-6: a loaded lift with no load anywhere is not ticked: "Add the weight first"', { r, t: await P.toasts() });
    ok(await P.ev(() => { const a = document.activeElement; return !!a && a.dataset.f === 'w' && a.dataset.b === '0' && a.dataset.s === '0'; }), 'L-6: and its load field is focused, to type the weight there');
    // The weight typed and the field left (Next or a tap elsewhere): the tick waiting is made, with the grey reps.
    await P.page.fill(field('w', 0, 0), '135'); await P.page.dispatchEvent(field('w', 0, 0), 'change'); await wait(300);
    const s0 = (await P.draft()).ex[0].sets[0];
    ok(s0.done && Math.abs(s0.w - 135 * LB) < 0.01 && s0.r === 6, 'L-6: typing the weight there ticks the set, with the grey reps (6, the bottom of a first range)', s0);
    await P.close();
  }

  /* ---------- L-7: unticking puts the grey numbers back ---------- */
  if (run('L-7')) {
    const P = await lifter();
    await start(P);
    await P.tap(tick(0, 0)); await P.tap(tick(0, 0));
    const s = (await P.draft()).ex[0].sets[0], r = (await P.rows(0))[0];
    ok(!s.done && s.w == null && s.r == null && r.w === '~185' && r.r === '~8', 'L-7: unticked, a set that took the grey numbers shows them in grey again, nothing typed left', { s, r });
    await P.page.fill(field('w', 0, 1), '190'); await P.tap(tick(0, 1)); await P.tap(tick(0, 1));
    const s1 = (await P.draft()).ex[0].sets[1];
    ok(!s1.done && Math.abs(s1.w - 190 * LB) < 0.01, 'L-7: a load the lifter typed stays when the set is unticked', s1);
    await P.close();
  }

  /* ---------- L-8: minus and plus step the load along the lift's loads, and reps by one; they never tick ---------- */
  if (run('L-8')) {
    const P = await lifter();
    await start(P);
    await P.tap(`${btn('sStep', 0, 0)}[data-sf="w"][data-d="1"]`);
    let r = (await P.rows(0))[0];
    ok(r.w === String(185 + BAR_STEP_LB) && !r.done, `L-8: plus on the load: one step of the bar's ${BAR_STEP_LB} lb (195), not ticked`, r);
    await P.tap(`${btn('sStep', 0, 0)}[data-sf="w"][data-d="-1"]`); await P.tap(`${btn('sStep', 0, 0)}[data-sf="w"][data-d="-1"]`);
    r = (await P.rows(0))[0];
    ok(r.w === String(185 - BAR_STEP_LB), 'L-8: minus twice from there: 175', r);
    // 8 reps were done at 185: at 175 the row shows what that load allows (rowask.ts).
    const at175 = +String(r.r).replace('~', '');
    ok(/^~/.test(r.r) && at175 > 8 && at175 <= 12, 'L-8: at a step lighter than last time\'s, more reps in grey than the 8 done there', r);
    await P.tap(`${btn('sStep', 0, 0)}[data-sf="r"][data-d="1"]`);
    r = (await P.rows(0))[0];
    ok(r.r === String(at175 + 1) && !r.done, 'L-8: plus on the reps: one more than the grey ones, not ticked', r);
    /* Each pill says how much one tap adds or takes off, the buttons plain minus and plus (V, 2026-11-30: "− 10 +
       meaning add or subtract 10 lbs"): on the load the lift's own step, the one its ⋯ menu's Load Step shows and sets;
       on reps one. It never follows a number typed. */
    // Each pill as read: its minus, what one tap moves with its unit, its plus (a greyed one in brackets).
    const pills = () => P.ev(() => [...document.querySelectorAll('#blk-0 .stepr-c')].map(c => { const [mi, pl] = [...c.querySelectorAll('.stepr-b')].map(x => (x.disabled ? '(' : '') + x.textContent.trim() + (x.disabled ? ')' : '')); return `${mi} ${c.querySelector('.stepr-v').textContent.trim()} ${pl}`; }).join(' | '));
    const p0 = await pills();
    ok(p0 === asDrawn('− 10 lb + | − 1 rep +'), 'L-8: each pill says what one tap adds or takes off: 10 lb on the bench\'s bar, 1 rep', p0);
    await P.page.fill(field('w', 0, 0), '182'); await P.ev(() => document.activeElement.blur()); await wait(150);
    const p1 = await pills();
    await P.page.fill(field('w', 0, 0), '175'); await P.ev(() => document.activeElement.blur()); await wait(150);
    ok(p1 === p0, 'L-8: a load typed in the set changes nothing on the pills', p1);
    // The lift's own Load step, set in its ⋯ menu, is what the pill says and what a tap does.
    await loadSet(P, 0, 'inc', '2.5');
    const p2 = await pills();
    await P.tap(`${btn('sStep', 0, 0)}[data-sf="w"][data-d="1"]`);
    r = (await P.rows(0))[0];
    ok(p2 === asDrawn('− 2.5 lb + | − 1 rep +') && r.w === '177.5', 'L-8: Load Step set to 2.5 lb: the pill says 2.5 lb, and plus goes from 175 to 177.5', { p2, r });
    // At the heaviest load the gym has, plus has nothing to add.
    await loadSet(P, 0, 'max', '180');
    await P.tap(`${btn('sStep', 0, 0)}[data-sf="w"][data-d="1"]`);
    const p3 = await pills(); r = (await P.rows(0))[0];
    ok(r.w === '180' && p3 === asDrawn('− 2.5 lb (+) | − 1 rep +'), 'L-8: at the heaviest available, 180, plus is greyed', { p3, r });
    await P.close();
    // A lift with no load yet: minus is greyed, and plus gives its first load.
    const Q = await lifter({ fresh: true });
    await start(Q);
    const p4 = await Q.ev(() => { const c = document.querySelector('#blk-0 .stepr-c'); return `${c.querySelector('.stepr-v').textContent.trim()} ` + [...document.querySelectorAll('#blk-0 .stepr-b')].map(x => x.disabled).join(); });
    ok(p4 === asDrawn('5 lb true,false,false,false'), 'L-8: with no load yet, the pill says the step and minus is greyed', p4);
    /* The lift's unit changed up top (its lb badge) changes the pill with it, each a light load's step (2.98), and the load typed is kept as typed: 195 lb
       reads 88.5 kg, the pill 5 kg, plus goes to the next load a kg bar makes (90) and then 5 kg at a time, and back in
       lb it reads 195 again. */
    const toU = async u => { await Q.tap('#view [data-act="equipOpen"][data-b="0"]', 250); await Q.tap(`#modal [data-act="liftUnit"][data-v="${u}"]`, 300); if (await Q.modal()) await Q.ev(() => window.__ironlog.ACT.mClose()); await wait(150); };
    const said = () => Q.ev(() => [...document.querySelectorAll('#blk-0 .stepr-v')].map(x => x.textContent.trim()).join(' | ') + ' at ' + (document.querySelector('[data-f="w"][data-b="0"][data-s="0"]').value || '-'));
    await toU('kg'); const u1 = await said(); await toU('lb'); const u2 = await said();
    await Q.page.fill(field('w', 0, 0), '195'); await Q.ev(() => document.activeElement.blur()); await wait(150);
    await toU('kg'); const u3 = await said();
    await Q.tap(`${btn('sStep', 0, 0)}[data-sf="w"][data-d="1"]`); const u4 = await said();
    await Q.tap(`${btn('sStep', 0, 0)}[data-sf="w"][data-d="1"]`); const u5 = await said();
    await toU('lb'); const u6 = await said();
    ok(u1 === asDrawn('2.5 kg | 1 rep at -') && u2 === asDrawn('5 lb | 1 rep at -') && u3 === asDrawn('5 kg | 1 rep at 88.5') && u4 === asDrawn('5 kg | 1 rep at 90') && u5 === asDrawn('5 kg | 1 rep at 95') && /^10\slb \| 1 rep at 209\.4/.test(u6),
      'L-8: the lift switched to kg up top with no load yet, the pill says 2.5 kg; back in lb, 5 lb; 195 lb typed reads 88.5 kg, plus goes to 90 and 95, and 95 kg reads in lb', { u1, u2, u3, u4, u5, u6 });
    /* Every lift of the library, in lb and in kg, with and without Your gym's plates, on its own kind of loading, the
       other (Stack or Plates) where it has one, and a Load Step of its own: plus adds the step the lift goes up by from there,
       and minus goes to the load it comes back from (V, 2026-12-27: one step a lift). */
    const sweep = await Q.ev(() => {
      const L = window.__ironlog, S = L.state, LB = 0.45359237;
      const plan = { sets: 3, repMin: 8, repMax: 12, rir: 2, rest: 90 };
      const setups = [['lb', null], ['kg', null], ['lb', { u: 'lb', plates: [45, 35, 25, 10, 5, 2.5] }], ['kg', { u: 'kg', plates: [25, 20, 15, 10, 5, 2.5, 1.25] }]];
      const bad = []; let n = 0;
      for (const [u, gym] of setups) {
        S.settings.unit = u; if (gym) S.settings.gym = gym; else delete S.settings.gym; L.invalidate();
        for (const e0 of S.exercises)
          for (const variant of ['own', 'other', 'inc']) {
            const ex = { ...L.EX(e0.id) };
            if (ex.bw || ex.timed || ex.assist) continue;
            if (variant === 'other') { if (!L.kindable(ex)) continue; Object.assign(ex, L.kindFields(ex, L.kindOf(ex) === 'stack' ? 'plates' : 'stack')); }
            if (variant === 'inc') { ex.inc = u === 'kg' ? 1 : 2.5 * LB; ex.incU = u; }
            const day = L.today(), g = L.tapLoad(ex, plan, u === 'kg' ? 40 : 100 * LB, 1, day);
            if (g == null) continue;
            n++;
            const step = L.usualStep(ex, plan, g), up = L.tapLoad(ex, plan, g, 1, day), dn = L.tapLoad(ex, plan, g, -1, day), back = dn == null ? null : L.tapLoad(ex, plan, dn, 1, day);
            const near = (a, b) => Math.abs(a - b) < 0.01;
            if ((up != null && !near(up - g, step)) || (dn != null && !(dn < g)) || (back != null && !near(back, g)))
              bad.push(`${u}${gym ? ' gym' : ''} ${e0.id}/${variant}: ${L.toD(step)} from ${L.toD(g)}, plus ${up == null ? '-' : L.toD(up)}, minus ${dn == null ? '-' : L.toD(dn)}`);
          }
      }
      return { n, bad: bad.slice(0, 8), count: bad.length };
    });
    ok(sweep.n > 1000 && sweep.count === 0, `L-8: on every lift of the library under four gym set-ups (${sweep.n} cases), plus adds the lift's step at that load, and plus from where minus goes comes back`, sweep);
    await Q.close();
  }

  /* ---------- L-9: + Set and − Set ---------- */
  if (run('L-9')) {
    // Auto-mark off here, so leaving a field ticks nothing (L-10 checks auto-mark).
    const P = await lifter({ settings: { autoDone: false } });
    await start(P);
    await P.tap(tick(0, 0));
    await P.tap(btn('sAdd', 0));
    let r = await P.rows(0);
    ok(r.length === 4 && r[3].w === '~185' && !r[3].done, '+ Set adds a row with the last working set\'s load in grey (L-9)', r);
    await P.tap(btn('sDel', 0));
    r = await P.rows(0);
    ok(r.length === 3 && !(await P.modal()) && !(await P.toasts()).some(t => /removed/.test(t)), 'L-9: − Set takes an empty last row off at once, with nothing to say', { n: r.length, t: await P.toasts() });
    // − Set takes the last row with nothing typed, wherever it is, so typed numbers are kept; with every row holding
    // something, the last one not ticked goes at once, with Undo and no question (3.0; 2.98 asked first).
    await P.page.fill(field('r', 0, 2), '6'); await wait(500);
    await P.tap(btn('sDel', 0));
    r = await P.rows(0);
    ok(r.length === 2 && r[1].r === '6' && !(await P.modal()), 'L-9: with a blank row above a typed one, − Set takes the blank one and keeps the typed reps', r);
    await P.tap(btn('sAdd', 0)); await P.page.fill(field('r', 0, 2), '5'); await wait(500);
    await P.tap(btn('sDel', 0));
    ok((await P.rows(0)).length === 2 && (await P.toasts()).includes('Set removed'), 'L-9: then takes it off: "Set removed", with Undo', await P.toasts());
    await P.tap('#toast button', 250);
    r = await P.rows(0);
    ok(r.length === 3 && r[2].r === '5', 'L-9: Undo puts it back with its reps', r);
    // Set 3 off again, then set 2 ticked (185×6): with every row ticked, the last one goes.
    await P.tap(btn('sDel', 0));
    await P.tap(tick(0, 1)); await P.tap(btn('sDel', 0));
    ok((await P.toasts()).includes('Logged set removed'), 'L-9: and says "Logged set removed"', await P.toasts());
    // The last set (2.93, item 130): − Set on an exercise's one set removes the exercise. Its set logged, it asks first,
    // as removing the exercise does, and Undo brings it back with the set.
    const nEx = (await P.draft()).ex.length, id0 = (await P.draft()).ex[0].exId;
    // Every set done, the exercise is drawn folded: opened again first.
    if (await P.page.$('#view [data-act="bOpen"][data-b="0"]')) await P.tap('#view [data-act="bOpen"][data-b="0"]', 250);
    await P.tap(btn('sDel', 0), 250);
    const m4 = await P.modal();
    ok(m4 && m4.title === 'Remove Barbell Bench Press?' && m4.text.includes('Barbell Bench Press? 1 logged set goes with it.'), 'L-9: − Set on an exercise\'s one set, logged, asks first about the exercise: "Remove Barbell Bench Press?", "1 logged set goes with it."', m4);
    if (m4) await mOk(P);
    const d4 = await P.draft();
    ok(d4.ex.length === nEx - 1 && !d4.ex.some(b => b.exId === id0) && (await P.toasts()).includes('Exercise removed'), 'L-9: then the exercise goes, "Exercise removed", with Undo', { n: d4.ex.length, t: await P.toasts() });
    await P.tap('#toast button', 250);
    const d5 = await P.draft();
    ok(d5.ex.length === nEx && d5.ex[0].exId === id0 && d5.ex[0].sets.length === 1 && d5.ex[0].sets[0].done, 'L-9: Undo brings the exercise back with its logged set', d5.ex.map(b => [b.exId, b.sets.length]));
    // An exercise whose sets are all blank: − Set takes them one by one, quietly, and on the last removes the exercise at
    // once, with no question, and Undo.
    const id1 = d5.ex[1].exId;
    for (let k = (await P.rows(1)).length; k > 1; k--) await P.tap(btn('sDel', 1));
    const one = (await P.rows(1)).length;
    await P.tap(btn('sDel', 1), 250);
    const d6 = await P.draft();
    ok(one === 1 && !(await P.modal()) && !d6.ex.some(b => b.exId === id1) && (await P.toasts()).includes('Exercise removed'), 'L-9: − Set on an exercise\'s one blank set removes the exercise at once, no question, "Exercise removed" with Undo', { one, ex: d6.ex.map(b => b.exId), t: await P.toasts() });
    await P.tap('#toast button', 250);
    const d7 = await P.draft();
    ok(d7.ex.some(b => b.exId === id1 && b.sets.length === 1), 'L-9: Undo brings it back with its one set', d7.ex.map(b => [b.exId, b.sets.length]));
    await P.close();
  }

  /* ---------- L-10: auto-mark: a row with its load and reps is ticked when the reps field is left ---------- */
  if (run('L-10')) {
    const P = await lifter();
    ok(await P.ev(() => window.__ironlog.state.settings.autoDone === true), 'L-10: auto-mark is on for a new phone');
    await start(P);
    await P.page.fill(field('r', 0, 0), '9'); await P.page.dispatchEvent(field('r', 0, 0), 'change'); await wait(300);
    let s0 = (await P.draft()).ex[0].sets[0];
    ok(s0.done && s0.r === 9 && Math.abs(s0.w - 185 * LB) < 0.01, 'L-10: reps typed and the field left: the set is ticked, with the grey load', s0);
    await P.close();
    const Q = await lifter({ settings: { autoDone: false } });
    await start(Q);
    await Q.page.fill(field('r', 0, 0), '9'); await Q.page.dispatchEvent(field('r', 0, 0), 'change'); await wait(300);
    s0 = (await Q.draft()).ex[0].sets[0];
    ok(!s0.done && s0.r === 9, 'L-10: with auto-mark off, the reps are kept and nothing is ticked', s0);
    await Q.close();
    /* Reps put in by minus and plus are the set's reps as if typed: the field left as it is, or the same number typed
       again (which fires no change), ticks the set, as leaving a field with its grey reps does. Before, only a new
       number ticked it, so after plus the set stayed unticked however the lifter left the field. */
    for (const how of ['left', 'retyped', 'next']) {
      const X = await lifter();
      await start(X);
      await X.tap('#view [data-act="sStep"][data-b="0"][data-sf="r"][data-d="1"]', 250);
      await X.page.click(field('r', 0, 0)); await wait(120);
      if (how === 'retyped') { await X.page.keyboard.press('Control+A'); await X.page.keyboard.type('9'); }
      if (how === 'next') await X.page.keyboard.press('Enter');
      else await X.ev(() => { const a = document.activeElement; if (a && a.blur) a.blur(); });
      await wait(300);
      const x0 = (await X.draft()).ex[0].sets[0];
      ok(x0.done && x0.r === 9 && Math.abs(x0.w - 185 * LB) < 0.01, `L-10: reps set to 9 by plus, then the field ${how === 'left' ? 'left as it is' : how === 'retyped' ? 'given 9 again and left' : 'left by Next'}: the set is ticked at 9`, x0);
      await X.close();
    }
  }

  /* ---------- L-11: a row's mark: working, warm-up, drop set; a warm-up counts for nothing and starts no rest ---------- */
  if (run('L-11')) {
    const P = await lifter({ settings: { autoDone: false } });
    await start(P);
    const kind = async () => (await P.draft()).ex[0].sets[0];
    await P.tap(btn('sWarm', 0, 0)); let k = await kind();
    ok(k.warm && !k.drop, 'L-11: one tap on the mark makes the row a warm-up', k);
    await P.tap(btn('sWarm', 0, 0)); k = await kind();
    ok(!k.warm && k.drop, 'L-11: a second makes it a drop set', k);
    await P.tap(btn('sWarm', 0, 0)); k = await kind();
    ok(!k.warm && !k.drop, 'L-11: a third makes it a working set again', k);
    await P.tap(btn('sWarm', 0, 0));
    await P.page.fill(field('w', 0, 0), '95'); await P.page.fill(field('r', 0, 0), '10'); await P.tap(tick(0, 0));
    const t = await P.ev(() => ({ end: window.__ironlog.timer.end, now: Date.now(), done: window.__ironlog.state.draft.ex[0].sets[0].done }));
    ok(t.done && !(t.end > t.now), 'L-11: a warm-up ticked starts no rest', t);
    await P.tap(tick(0, 1)); await P.tap(tick(0, 2));
    await P.tap('#view [data-act="finish"]', 300);
    while (await P.modal()) { const m = await P.modal(); if (asks(m)) await mOk(P); else { await P.ev(() => window.__ironlog.ACT.mClose()); await wait(150); } }
    const saved = (await P.ev(() => window.__ironlog.state.sessions.find(x => x.date === '2026-11-11')));
    ok(saved && saved.ex[0].sets.filter(x => x.warm).length === 1 && saved.ex[0].sets.filter(x => !x.warm).length === 2, 'L-11: the warm-up is saved, marked, beside the working sets', saved && saved.ex[0].sets.map(x => [Math.round(x.w / LB), x.r, !!x.warm]));
    await P.close();
  }

  /* ---------- L-12: a drop set goes under the last working set ticked, a whole step at about 75% of it, with no rest before it ---------- */
  if (run('L-12')) {
    const P = await lifter({ settings: { autoDone: false } });
    await start(P);
    await P.tap(tick(0, 0));
    await P.ev(() => { window.__ironlog.timer.end = 0; });
    await P.tap(btn('dropAdd', 0));
    const sets = (await P.draft()).ex[0].sets;
    const drop = sets[1];
    // Whole bar steps down from the working load, to the first at or under 75% of it (185, 175 ... 135).
    const want = 185 - Math.ceil((185 - 185 * DROP_START) / BAR_STEP_LB) * BAR_STEP_LB;
    ok(drop && drop.drop && !drop.done && (await P.toasts()).includes('Drop set added'), 'L-12: "Drop set added", under the set just ticked', sets.map(x => [x.drop, x.done]));
    const shown = (await P.rows(0))[1];
    ok(shown.w === String(want) || shown.w === '~' + want, `L-12: whole bar steps down from 185 to the first at or under ${DROP_START * 100}% of it: ${want}`, shown);
    // The set before a drop set waiting starts no rest; the drop set ticked does.
    await P.tap(tick(0, 0)); await P.tap(tick(0, 0));
    ok(!((await P.ev(() => window.__ironlog.timer.end)) > (await P.ev(() => Date.now()))), 'L-12: ticking the set a drop set waits under starts no rest');
    await P.page.fill(field('r', 0, 1), '8'); await P.tap(tick(0, 1));
    const left = await P.ev(() => Math.round((window.__ironlog.timer.end - Date.now()) / 1000));
    ok(left > REST_BENCH - 5 && left <= REST_BENCH, 'L-12: the drop set ticked starts the rest', left);
    await P.close();
  }

  /* ---------- L-13: Same as Last Time (3.0; "Copy Last" on each lift in 2.98) ---------- */
  /* One row of the Workout menu for the whole workout: every set left shows last time's load and reps for its place
     in gray, ready for a tick, and nothing is typed or ticked (tests/workout-menu.js holds the row and its Undo). */
  if (run('L-13')) {
    const P = await lifter({ settings: { autoDone: false } });
    await start(P);
    await wkOp(P, 'wkSame');
    const sets = (await P.draft()).ex[0].sets, shown = await P.rows(0);
    ok(shown.map(x => x.r).join() === '~8,~8,~7' && shown.every(x => x.w === '~185') && sets.every(x => !x.done) && (await P.toasts()).includes('Filled in from Nov 7'), 'L-13: each set not ticked shows last time\'s load and reps for its place, and nothing is ticked', { shown, t: await P.toasts() });
    await P.tap('#view [data-act="wkMenu"]', 250);
    ok(!(await P.ev(() => !!document.querySelector('#modal [data-op="wkSame"]'))), 'L-13: with every set filled, the row is no longer offered');
    await P.close();
    /* The same for one exercise alone, in its own menu ("⋯"), as 2.98's button on each did: the others keep today's ask. */
    const Q = await lifter({ settings: { autoDone: false } });
    await start(Q);
    const row = async () => { await Q.tap('#view [data-act="bMenu"][data-b="0"]', 250); return Q.ev(() => document.querySelector('#modal [data-op="finSame"]')?.textContent ?? null); };
    const name = await row();
    await Q.tap('#modal [data-op="finSame"]', 250);
    const one = await Q.draft(), first = await Q.rows(0);
    ok(name === 'Same as Last Time' && first.map(x => `${x.w}${x.r}`).join() === '~185~8,~185~8,~185~7' && one.ex[0].same && !one.ex[1].same && !one.ex[0].sets.some(x => x.done) && await row() === null, 'L-13: an exercise\'s own menu fills in that exercise alone, and then no longer offers it', { name, first, same: one.ex.map(b => !!b.same) });
    await Q.close();
  }

  /* ---------- L-14: the rest timer ---------- */
  if (run('L-14')) {
    const P = await lifter({ settings: { autoDone: false } });
    ok(await P.ev(() => window.__ironlog.state.settings.timerMode === 'auto'), 'L-14: the rest starts by itself on a new phone (Auto)');
    await start(P);
    await P.tap(tick(0, 0));
    const left = () => P.ev(() => Math.round((window.__ironlog.timer.end - Date.now()) / 1000));
    let l = await left();
    ok(l > REST_BENCH - 5 && l <= REST_BENCH, `L-14: a working set ticked starts the exercise's rest (${REST_BENCH} s)`, l);
    ok(await P.ev(() => !document.getElementById('timer').hidden), 'L-14: and shows the timer');
    await P.tap('[data-act="tSub"]', 150); l = await left();
    ok(l > REST_BENCH - ADD_S - 5 && l <= REST_BENCH - ADD_S, `L-14: −15 takes ${ADD_S} s off`, l);
    await P.tap('[data-act="tAdd"]', 150); l = await left();
    ok(l > REST_BENCH - 5 && l <= REST_BENCH, `L-14: +15 puts ${ADD_S} s on`, l);
    // Closing the app keeps the rest running: it ends when it would have (the page's clock starts again at the suite's
    // time on a reload, so the end is compared, not the seconds left).
    const end0 = await P.ev(() => window.__ironlog.timer.end);
    await P.page.reload(); await P.page.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.chart); await wait(300);
    const re = await P.ev(() => ({ end: window.__ironlog.timer.end, shown: !document.getElementById('timer').hidden }));
    ok(re.end === end0 && re.shown, 'L-14: reopened, the rest carries on to the same end, on screen', { end0, re });
    await P.tap('[data-act="tStop"]', 150);
    ok(await P.ev(() => document.getElementById('timer').hidden && !window.__ironlog.timer.iv), 'L-14: ✕ stops it and takes it off the screen');
    // The other exercise rests its own time; a superset rests only after the round's last exercise.
    await P.tap(tick(1, 0)); l = await left();
    ok(l > REST_RAISE - 5 && l <= REST_RAISE, `L-14: the raises rest their own ${REST_RAISE} s`, l);
    await P.close();
    /* The set to do next is never left under the rest timer (UAT-14): a tick that starts the rest brings the next set
       clear of the timer when it would sit under it, and moves nothing when it is clear. Seven sets of the first of
       three lifts, so on a 393 px phone the last ones start under the timer. */
    const T = await lifter({ settings: { autoDone: false }, w: 393, items: [['bench', 7, 6, 10, REST_BENCH], ['dbLateral', 3, 10, 15, REST_RAISE], ['triPushdown', 3, 10, 15, REST_RAISE]] });
    await start(T);
    const at = () => T.ev(() => { const t = document.getElementById('timer').getBoundingClientRect(); const rows = [...document.querySelectorAll('#view .sg')].filter(r => r.querySelector('[data-act="sDone"][data-b="0"]')).map(r => Math.round(r.getBoundingClientRect().bottom)); return { top: Math.round(t.top), rows, y: Math.round((document.getElementById('page')||document.documentElement).scrollTop) }; });
    const toTop = () => T.ev(() => { document.getElementById('page').scrollTop = 0; });
    await T.tap(tick(0, 0), 900); const a1 = await at();
    ok(a1.y === 0 && a1.rows[1] <= a1.top, 'L-14: after the first tick the next set is clear of the rest timer, and the page stays where it was', a1);
    // The first set that sits under the timer with the page at its top, reached by the tick of the one before it.
    const under = a1.rows.findIndex(b => b > a1.top);
    for (let k = 1; k < under - 1; k++) await T.tap(tick(0, k), 100);
    await toTop(); await wait(900); await T.tap(tick(0, under - 1), 900); const a2 = await at();
    ok(under > 1 && a2.y > 0 && a2.rows[under] <= a2.top - 8, 'L-14: a later one, which would sit under the timer, is brought clear of it', { under, a1, a2 });
    // A lifter who scrolls or touches the page right after the tick is doing something: it stays where they have it, never moved under the finger.
    const again = async (from, then) => { await T.tap(tick(0, under - 1), 900); await T.ev(y => { document.getElementById('page').scrollTop = y; }, from); await wait(100);
      await T.tap(tick(0, under - 1), 60); await then(); const ys = []; for (let k = 0; k < 9; k++) { await wait(100); ys.push((await at()).y); } return ys; };
    const scrolled = await again(10, toTop), touched = await again(0, () => T.page.mouse.click(2, 300)), left0 = await again(0, async () => {});
    ok(scrolled.every(y => y === 0) && touched.every(y => y === 0) && left0[8] > 0, 'L-14: scrolled or touched just after the tick, the page stays there and is not pulled to the next set; left alone, it is', { under, scrolled, touched, left0 });
    await T.close();
    /* A rest belongs to the set it follows: that set taken back ends it, whether the checkmark or its reps cleared took it
       back, and after the app is opened again; another set taken back leaves it, as does a rest started by hand, and a
       load cleared to be typed again. "Type Sets" starts the rest its last set would by the checkmark. */
    const R = await lifter({ settings: { autoDone: false } });
    await start(R);
    const on = () => R.ev(() => !document.getElementById('timer').hidden && window.__ironlog.timer.end > Date.now());
    await R.tap(tick(0, 0)); const r1 = await on(); await R.tap(tick(0, 0)); const r2 = await on();
    ok(r1 && !r2, 'L-14: a set ticked by mistake and unticked takes the rest it started with it', { r1, r2 });
    await R.tap(tick(0, 0)); await R.tap(tick(0, 1)); await R.tap(tick(0, 0));
    ok(await on(), 'L-14: an earlier set unticked leaves the rest of the one after it running');
    await R.page.reload(); await R.page.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.chart); await wait(300);
    const r3 = await on(); await R.tap(tick(0, 1));
    ok(r3 && !(await on()), 'L-14: the same once the app is opened again: its set unticked, the rest ends', r3);
    await R.tap(tick(0, 0)); await R.page.fill(field('r', 0, 0), ''); await R.ev(() => document.activeElement.blur()); await wait(120);
    ok(!(await on()) && !(await R.draft()).ex[0].sets[0].done, 'L-14: its reps cleared, the set is not done and its rest ends');
    await R.tap(tick(0, 0)); const e1 = await R.ev(() => window.__ironlog.timer.end);
    await R.page.fill(field('w', 0, 0), ''); await R.ev(() => document.activeElement.blur()); await wait(120); await R.page.fill(field('w', 0, 0), '185'); await R.ev(() => document.activeElement.blur()); await wait(120);
    ok((await on()) && (await R.ev(() => window.__ironlog.timer.end)) === e1 && (await R.draft()).ex[0].sets[0].done, 'L-14: its load cleared and typed again, the same rest goes on');
    await R.tap(tick(0, 0)); await R.tap(tick(0, 0)); await R.tap('#view [data-act="tStart"][data-b="0"]', 150); await R.tap(tick(0, 0));
    ok(await on(), 'L-14: a rest started by hand is not taken away with a set');
    await R.tap('[data-act="tStop"]', 150);
    await R.tap('#view [data-act="bMenu"][data-b="1"]', 150); await R.tap('#modal [data-act="bMenuDo"][data-op="bQuick"]', 200);
    await R.page.fill('#qTxt', '20x12, 11'); await R.tap('#modal [data-act="qFill"]', 400);
    const q = await R.ev(() => ({ n: window.__ironlog.state.draft.ex.flatMap(b => b.sets).filter(x => x.done && x.w).length, left: Math.round((window.__ironlog.timer.end - Date.now()) / 1000) }));
    ok((await on()) && q.left > REST_RAISE - 5 && q.left <= REST_RAISE, `L-14: "Type Sets" starts the rest its last set would by the checkmark (${REST_RAISE} s)`, q);
    await R.close();
    const M = await lifter({ settings: { autoDone: false, timerMode: 'manual' } });
    await start(M); await M.tap(tick(0, 0));
    ok(!((await M.ev(() => window.__ironlog.timer.end)) > (await M.ev(() => Date.now()))), 'L-14: with the timer set to start by hand, a tick starts nothing');
    await M.close();
  }

  /* ---------- L-15: a superset: the pair is done in turn, and the rest comes after the round ---------- */
  if (run('L-15')) {
    const P = await lifter({ settings: { autoDone: false } });
    await start(P);
    // Superset, from the exercise's ⋯ menu.
    await P.tap(btn('bMenu', 0), 250); await P.tap('#modal [data-act="bMenuDo"][data-op="bSs"]', 300);
    const d = await P.draft();
    ok(d.ex[0].plan.ss && d.ex[0].plan.ss === d.ex[1].plan.ss, 'L-15: the exercise and the next are one superset', d.ex.map(b => b.plan.ss));
    ok((await P.toasts()).includes('Superset made. You can keep it in your plan when you tap Complete Workout.'), 'L-15: "Superset made. You can keep it in your plan when you tap Complete Workout."', await P.toasts());
    await P.ev(() => { window.__ironlog.timer.end = 0; });
    await P.tap(tick(0, 0));
    ok(!((await P.ev(() => window.__ironlog.timer.end)) > (await P.ev(() => Date.now()))), 'L-15: the first exercise\'s set starts no rest while its partner has a set to do');
    await P.tap(tick(1, 0));
    const l = await P.ev(() => Math.round((window.__ironlog.timer.end - Date.now()) / 1000));
    ok(l > 0, 'L-15: the partner\'s set, the round\'s last, starts the rest', l);
    // The second round the other way about: the partner first (NEW-574). No rest between the two, and a full one after.
    const on = () => P.ev(() => Math.max(0, Math.round((window.__ironlog.timer.end - Date.now()) / 1000)));
    await P.ev(() => { window.__ironlog.timer.end = 0; });
    await P.tap(tick(1, 1));
    ok((await on()) === 0, 'L-15: the partner done first, no rest starts while the first exercise has its set of the round to do', await on());
    await P.tap(tick(0, 1));
    ok((await on()) > 0, 'L-15: and the round done, the rest starts', await on());
    await P.close();
  }

  /* ---------- L-16: removing an exercise ---------- */
  if (run('L-16')) {
    const P = await lifter({ settings: { autoDone: false } });
    await start(P);
    const id = (await P.draft()).ex[1].exId;
    await P.tap(tick(1, 0));
    // Ticked ahead of the untouched first exercise, the second moves up above it.
    const at = await placeOf(P.page, id);
    ok(at === 0, 'L-16: the second exercise, ticked first, moves up above the untouched first', at);
    // Remove, from the exercise's ⋯ menu: one with a set logged asks first.
    await P.tap(btn('bMenu', at), 250); await P.tap('#modal [data-act="bMenuDo"][data-op="bDel"]', 250);
    const m = await P.modal();
    ok(m && m.kind === 'confirm', 'L-16: removing an exercise with a set logged asks first', m);
    if (asks(m)) await mOk(P);
    const d = await P.draft();
    ok(d.ex.length === 1 && (await P.toasts()).includes('Exercise removed'), 'L-16: then it goes, saying "Exercise removed", with Undo', { n: d.ex.length, t: await P.toasts() });
    await P.tap('#toast button', 250);
    const d2 = await P.draft();
    ok(d2.ex.length === 2 && d2.ex[at].exId === id && d2.ex[at].sets[0].done, 'L-16: Undo brings it back with its ticked set', d2.ex.map(b => b.exId));
    await P.close();
  }

  /* ---------- L-17: Discard ---------- */
  if (run('L-17')) {
    const P = await lifter({ settings: { autoDone: false } });
    await start(P);
    await P.tap('#view [data-act="discard"]', 250);
    ok(!(await P.draft()) && (await P.toasts()).includes('Workout discarded'), 'L-17: a workout with nothing entered is discarded at once: "Workout discarded"', await P.toasts());
    await start(P); await P.tap(tick(0, 0));
    await P.tap('#view [data-act="discard"]', 250);
    const m = await P.modal();
    ok(m && m.title === 'Discard This Workout?' && m.text.includes('1 set goes with it. It stays in Recently Deleted for 30 days.'), 'L-17: one with a set logged asks first: "Discard This Workout?", saying what goes with it and where it stays', m);
    // "Keep Going" is the way back (3.0: the question's two buttons say what each does; there is no Cancel).
    await P.tap('#modal [data-act="mAlt"]', 200);
    ok(!!(await P.draft()), 'L-17: Cancel keeps it');
    await P.tap('#view [data-act="discard"]', 250); await mOk(P);
    ok(!(await P.draft()) && (await P.ev(() => window.__ironlog.state.sessions.length)) === 1, 'L-17: Discard drops it, and saves nothing');
    /* UAT-2 (V, 2026-11-14 23:56: "undo after discard makes sense"): a confirmed Discard says so with Undo, which brings
       the workout back as it was, its set ticked, and saves it. */
    const said = await P.ev(() => { const t = document.getElementById('toast'); return t && !t.hidden ? { text: t.innerText.replace(/\s+/g, ' ').trim(), undo: !!t.querySelector('[data-act="undo"]') } : null; });
    ok(said && /^Workout discarded/.test(said.text) && said.undo, 'L-17: a confirmed Discard says "Workout discarded" with Undo', said);
    if (said && said.undo) await P.tap('#toast [data-act="undo"]', 300);
    const back = await P.draft(), kept = await P.stored();
    ok(back && back.ex[0].sets.filter(x => x.done).length === 1 && kept.draft && kept.draft.id === back.id && kept.draft.ex[0].sets.filter(x => x.done).length === 1, 'L-17: Undo brings the workout back with its ticked set, saved on the phone', back && back.ex[0].sets.map(x => x.done));
    await P.close();
    /* A guard: a workout set aside for an edit comes back when the edit is discarded, so that Discard keeps no Undo step
       (one taken before it would bring the edit back over the workout and let the set-aside copy go). */
    const Q = await lifter({ settings: { autoDone: false } });
    await start(Q); await Q.tap(tick(0, 0));
    await Q.ev(() => { const L = window.__ironlog; L.ui.tab = 'history'; L.render(); }); await wait(150);
    await Q.tap('#view [data-act="histToggle"][data-id="last"]', 150); await Q.tap('#view [data-act="histEdit"][data-id="last"]', 300);
    if ((await Q.modal()) && (await Q.modal()).kind === 'confirm') await mOk(Q);
    const ed = await Q.draft();
    await Q.tap(tick(0, 2), 200);
    await Q.tap('#view [data-act="discard"]', 250); if (await Q.modal()) await mOk(Q);
    const w = await Q.draft(), t = await Q.ev(() => { const el = document.getElementById('toast'); return el && !el.hidden ? !!el.querySelector('[data-act="undo"]') : false; });
    ok(ed && ed.editingId === 'last' && w && !w.editingId && w.ex[0].sets.filter(x => x.done).length === 1 && !t, 'L-17: (guard) an edit discarded with a workout set aside brings the workout back, its set ticked, and offers no Undo', { editing: ed && ed.editingId, back: w && w.ex[0].sets.map(x => x.done), undo: t });
    await Q.close();
    /* The review of 2.68 to 2.70, REV20-1: an edit discarded keeps no Undo step. Its saved session is untouched, and a
       step would bring the old edit back after a newer edit of the session is saved, and write over it. Bench saved
       185 x 8, 8, 7: edited to 9 reps and discarded, then edited to 10 reps on set 2 and saved: the 10 stays. */
    const E = await lifter({ settings: { autoDone: false } });
    // History with the session opened (a second visit finds it open still), then Edit.
    const editLast = async () => { await E.ev(() => { const L = window.__ironlog; L.ui.tab = 'history'; L.ui.histOpen = 'last'; L.render(); }); await wait(150); await E.tap('#view [data-act="histEdit"][data-id="last"]', 300); };
    const repsTo = async (s, r) => { await E.page.click(field('r', 0, s)); await E.page.fill(field('r', 0, s), String(r)); await E.ev(() => { const a = document.activeElement; if (a && a.blur) a.blur(); }); await wait(100); };
    await editLast(); await repsTo(0, 9);
    await E.tap('#view [data-act="discard"]', 250); if (await E.modal()) await mOk(E);
    const t1 = await E.ev(() => { const el = document.getElementById('toast'); return el && !el.hidden ? { text: el.innerText.replace(/\s+/g, ' ').trim(), undo: !!el.querySelector('[data-act="undo"]') } : null; });
    await editLast(); await repsTo(1, 10);
    await E.tap('#view [data-act="finish"]', 300); for (let k = 0; k < 4; k++) { const m = await E.modal(); if (!m) break; if (asks(m)) await mOk(E); else await E.ev(() => window.__ironlog.ACT.mClose()); }
    const next = await E.ev(() => (window.__ironlog.undoNext ? window.__ironlog.undoNext() : null));
    await E.ev(() => window.__ironlog.ACT.undo()); await wait(200);
    if (await E.draft()) { await E.tap('#view [data-act="finish"]', 300); for (let k = 0; k < 4; k++) { const m = await E.modal(); if (!m) break; if (asks(m)) await mOk(E); else await E.ev(() => window.__ironlog.ACT.mClose()); } }
    const bench = await E.ev(() => window.__ironlog.state.sessions.find(x => x.id === 'last').ex[0].sets.map(x => x.r).join(','));
    ok(t1 && /^Edits discarded/.test(t1.text) && !t1.undo && next !== 'Edits discarded' && bench === '8,10,7', 'L-17: an edit discarded says "Edits discarded" with no Undo, and a newer edit saved after it stays (REV20-1)', { t1, next, bench });
    await E.close();
    /* REV20-3: a workout discarded with Undo, then another started and a set ticked: Undo cannot bring the first back
       while the second is open, says so, and keeps its step; with the second finished, it brings the first back. */
    const F = await lifter({ settings: { autoDone: false } });
    await start(F); await F.tap(tick(0, 0)); await F.tap(tick(0, 1));
    const first = (await F.draft()).id;
    await F.tap('#view [data-act="discard"]', 250); await mOk(F);
    await start(F); await F.tap(tick(0, 0));
    const second = (await F.draft()).id;
    await F.ev(() => window.__ironlog.ACT.undo()); await wait(200);
    const said3 = await F.ev(() => { const el = document.getElementById('toast'); return el && !el.hidden ? el.innerText.replace(/\s+/g, ' ').trim() : ''; });
    const open3 = await F.draft(), kept3 = await F.ev(() => (window.__ironlog.undoNext ? window.__ironlog.undoNext() : null));
    ok(open3 && open3.id === second && open3.ex[0].sets.filter(x => x.done).length === 1 && !/^Undone/.test(said3) && /open/i.test(said3) && kept3 === 'Workout discarded', 'L-17: with another workout open, Undo of a discarded one says it cannot come back yet, the open one untouched, the step kept (REV20-3)', { said3, open: open3 && open3.id === second, kept3 });
    await F.tap('#view [data-act="finish"]', 300); for (let k = 0; k < 4; k++) { const m = await F.modal(); if (!m) break; if (asks(m)) await mOk(F); else await F.ev(() => window.__ironlog.ACT.mClose()); }
    await F.ev(() => window.__ironlog.ACT.undo()); await wait(200);
    const back3 = await F.draft();
    ok(back3 && back3.id === first && back3.ex[0].sets.filter(x => x.done).length === 2 && (await F.ev(id => window.__ironlog.state.sessions.some(x => x.id === id), second)), 'L-17: with that workout finished, Undo brings the discarded one back, its two sets ticked, and the finished one stays saved', { back: back3 && back3.id === first });
    await F.close();
  }

  /* ---------- L-18: Finish ---------- */
  if (run('L-18')) {
    const P = await lifter({ settings: { autoDone: false } });
    await start(P);
    /* 3.0: "Complete Workout" with a set left opens one sheet, every lift with its sets, done in white and left in
       gray, where 2.98 said a message or asked a question (tests/complete.js holds the sheet's own rules). */
    const finRows = () => P.ev(() => [...document.querySelectorAll('#modal .rv li')].map(li => li.innerText.replace(/\s+/g, ' ').trim()));
    const canSave = () => P.ev(() => { const b = document.querySelector('#modal [data-act="finSave"]'); return !!b && !b.disabled; });
    await P.tap('#view [data-act="finish"]', 250);
    let m = await P.modal();
    ok(m && m.kind === 'finish' && m.text.includes('0 of 5 sets done') && !(await canSave()) && !!(await P.draft()), 'L-18: Complete Workout with nothing ticked: its sheet says "0 of 5 sets done" with nothing to save, and the workout stays', m);
    await shut(P);
    await P.tap(tick(0, 0)); await P.tap(tick(0, 1));
    await P.tap('#view [data-act="finish"]', 250);
    m = await P.modal();
    ok(m && m.kind === 'finish' && m.text.includes('2 of 5 sets done') && m.buttons.includes('Save 2 Sets') && m.buttons.includes('Mark All Done') && (await canSave()), 'L-18: with sets left it asks: "2 of 5 sets done", Save 2 Sets, Mark All Done or back to the workout', m);
    // Back to the workout by the sheet's ✕, which is what "Keep Going" was.
    await P.tap('#modal .sheet-h button', 250);
    ok(!!(await P.draft()), 'L-18: Keep Going keeps the workout open');
    // A set with reps typed and no tick is asked about rather than lost.
    await P.page.fill(field('r', 0, 2), '7'); await wait(500);
    // Sets left and a set with reps and no tick are one sheet, not two questions in turn: the lift with the typed one
    // says so, "Save 3 Sets" marks it done and saves, "Save Only What's Done" leaves it out, ✕ keeps going (UAT-18).
    await P.tap('#view [data-act="finish"]', 250); m = await P.modal();
    const fr = await finRows();
    ok(m && m.kind === 'finish' && m.text.includes('2 of 5 sets done') && /^Barbell Bench Press\b.*\b1 set filled in but not marked done/i.test(fr[0] || '') && fr.length === 2 && !/filled in/.test(fr[1]) && m.buttons.includes('Save 3 Sets') && m.buttons.includes("Save Only What's Done"),
      'L-18: sets left and a set with reps and no tick are one sheet: "2 of 5 sets done", the lift with the typed one named, Save 3 Sets or Save Only What\'s Done', { m, fr });
    await mOk(P);
    m = await P.modal();
    ok(m && m.kind === 'recap', 'L-18: Mark it done and save saves at once, with no second question', m && { kind: m.kind, title: m.title, text: m.text.slice(0, 120) });
    while (await P.modal()) { const mm = await P.modal(); if (asks(mm)) await mOk(P); else { await P.ev(() => window.__ironlog.ACT.mClose()); await wait(150); } }
    const saved = await P.ev(() => window.__ironlog.state.sessions.find(x => x.date === '2026-11-11'));
    ok(!(await P.draft()) && saved && saved.ex.length === 1 && saved.ex[0].exId === 'bench' && saved.ex[0].sets.length === 3 && saved.ex[0].sets.every(x => x.done !== false), 'L-18: the saved session holds the sets ticked (the typed one, ticked on that answer), and leaves out an exercise with none', saved && saved.ex.map(b => [b.exId, b.sets.length]));
    ok(saved && saved.dayId === 'A' && saved.routineId === 'R1' && saved.ex[0].ps === 3, 'L-18: saved with its day, its routine and the sets its plan gave it (3)', saved && { dayId: saved.dayId, routineId: saved.routineId, ps: saved.ex[0].ps });
    await P.close();
  }

  /* ---------- L-19: editing a saved session ---------- */
  if (run('L-19')) {
    const P = await lifter({ settings: { autoDone: false } });
    await start(P); await P.tap(tick(0, 0));
    await P.tap('#tabs [data-tab="history"]', 200);
    await P.tap('#view [data-act="histToggle"][data-id="last"]', 150); await P.tap('#view [data-act="histEdit"][data-id="last"]', 300);
    const t = await P.toasts();
    const line = await P.ev(() => (document.getElementById('parkedLine') || {}).textContent || '');
    ok(line === 'Your workout in progress is set aside. It comes back when you save or discard this one.' && !t.some(x => /set aside/.test(x)), 'L-19: editing a saved session sets the workout in progress aside, and says so once, under the edit\'s title, never again in a message over it (REV16-C5)', { line, t });
    const d = await P.draft();
    ok(d && d.editingId === 'last' && d.ex[0].sets.every(x => x.done), 'L-19: the saved session opens with its sets ticked', d && { id: d.editingId });
    // A set unticked and ticked again in the edit, with 8 reps typed: a tick that would start a rest in a workout.
    await P.ev(() => { window.__ironlog.timer.end = 0; });
    await P.tap(tick(0, 2)); await P.page.fill(field('r', 0, 2), '8'); await P.tap(tick(0, 2));
    ok(!((await P.ev(() => window.__ironlog.timer.end)) > (await P.ev(() => Date.now()))) && (await P.draft()).ex[0].sets[2].done, 'L-19: a set ticked in an edit starts no rest');
    await P.tap('#view [data-act="finish"]', 300);
    while (await P.modal()) { const mm = await P.modal(); if (asks(mm)) await mOk(P); else { await P.ev(() => window.__ironlog.ACT.mClose()); await wait(150); } }
    const last = await P.ev(() => window.__ironlog.state.sessions.find(x => x.id === 'last'));
    ok(last && last.ex[0].sets[2].r === 8 && last.date === '2026-11-07', 'L-19: Finish saves the edit into that session, on its own date', last && last.ex[0].sets.map(x => x.r));
    ok((await P.toasts()).some(x => x === 'Workout updated. Your workout is back. Resume it on Today.'), 'L-19: "Workout updated." and the workout set aside is back', await P.toasts());
    const back = await P.draft();
    ok(back && !back.editingId && back.ex[0].sets[0].done, 'L-19: the workout in progress is back as it was', back && back.ex[0].sets.map(x => x.done));
    await P.close();
  }
  if (run('L-19')) {
    /* The 30 days stand still while the edit the workout set aside waits for is open (V, 2026-11-13: "the draft workout
       is paused"). REV16-C1: the app left 32 days with the edit open, the copy was removed at the next open, its sets in
       no session, and no screen the lifter saw had given a date. Saved then, the edit brings the workout back. */
    const P = await lifter({ settings: { autoDone: false }, movable: true });
    await start(P); await P.tap(tick(0, 0));
    await P.tap('#tabs [data-tab="history"]', 200);
    await P.tap('#view [data-act="histToggle"][data-id="last"]', 150); await P.tap('#view [data-act="histEdit"][data-id="last"]', 300);
    const lineOf = () => P.ev(() => { const e = document.getElementById('parkedLine'); return e ? e.textContent.replace(/\s+/g, ' ').trim() : null; });
    await P.ctx.addInitScript(t => { if (window.__setClock) window.__setClock(t); }, '2026-12-13T09:00:00');
    await P.page.reload(); await P.page.waitForFunction(() => window.__ironlog && window.__ironlog.state && document.querySelector('#tabs [data-tab="today"]')); await wait(400);
    const now = await P.ev(() => new Date().toISOString().slice(0, 10));
    if (now !== '2026-12-13') ok(false, 'L-19: (setup) the page reopened on 2026-12-13', now);
    const kept = { held: await P.ev(() => localStorage.getItem(window.__ironlog.KEY + '.parked') != null), line: await lineOf(), said: await P.toasts() };
    ok(kept.held && kept.line === 'Your workout in progress is set aside. It comes back when you save or discard this one.' && !kept.said.some(x => /removed/.test(x)), 'L-19: opened 32 days later with the edit still open, the workout set aside is kept, its line giving no date: nothing is removed while the edit is open (REV16-C1)', kept);
    await P.tap('#view [data-act="finish"]', 300);
    while (await P.modal()) { const mm = await P.modal(); if (asks(mm)) await mOk(P); else { await P.ev(() => window.__ironlog.ACT.mClose()); await wait(150); } }
    const back = await P.draft();
    ok(back && !back.editingId && back.ex[0].sets[0].done && (await P.toasts()).some(x => /Your workout is back/.test(x)), 'L-19: and the edit saved then brings it back as it was (REV16-C1)', back && back.ex[0].sets.map(x => x.done));
    await P.close();
  }
  if (run('L-19')) {
    /* NEW-96 (V, 2026-11-09 08:11: "is it possible to delete it after 30 days?"): a workout set aside and never
       brought back is kept 30 days from the day it was set aside, Today's card saying until when, then removed when
       the app next opens, said as it goes. Here the app closes while the edit is open and before the edit is saved
       (the log on the phone then holds no workout), so Today offers the workout set aside. */
    const P = await lifter({ settings: { autoDone: false }, movable: true });
    await start(P); await P.tap(tick(0, 0));
    await P.tap('#tabs [data-tab="history"]', 200);
    await P.tap('#view [data-act="histToggle"][data-id="last"]', 150); await P.tap('#view [data-act="histEdit"][data-id="last"]', 300);
    // Reopened: the page loaded again at that time, then Today's tab tapped, as a lifter opens the app to it.
    const reopen = async t => {
      await P.ctx.addInitScript(t => { if (window.__setClock) window.__setClock(t); }, t);
      await P.page.reload(); await P.page.waitForFunction(() => window.__ironlog && window.__ironlog.state && document.querySelector('#tabs [data-tab="today"]'));
      await wait(300); await P.tap('#tabs [data-tab="today"]', 300);
      const now = await P.ev(() => new Date().toISOString().slice(0, 10));
      if (now !== t.slice(0, 10)) ok(false, 'L-19: (setup) the page reopened on ' + t.slice(0, 10), now);
    };
    await P.ev(() => { const L = window.__ironlog; L.state.draft = null; L.saveNow(); });
    await reopen('2026-12-11T09:00:00');
    const card = await P.ev(() => { const c = document.getElementById('parkedCard'); return c ? c.innerText.replace(/\s+/g, ' ') : null; });
    ok(card && /Set aside while you fixed an earlier one\. Kept until Dec 11\./.test(card), 'L-19: Today\'s card says until when the workout set aside on Nov 11 is kept: "Kept until Dec 11." (NEW-96)', card);
    await reopen('2026-12-12T09:00:00');
    const gone = await P.ev(() => ({ card: !!document.getElementById('parkedCard'), held: localStorage.getItem(window.__ironlog.KEY + '.parked') }));
    const said = await P.toasts();
    ok(!gone.card && gone.held == null && said.includes('The workout you set aside is gone. It was kept until Dec 11.'), 'L-19: opened the day after, it is removed and the app says so: "The workout you set aside is gone. It was kept until Dec 11." (NEW-96)', { gone, said });
    // A copy set aside by a build before 2.57 carries no date: its 30 days count from the day this build first opens
    // with it, so it is never removed sooner than its card could say.
    // As 2.56 wrote it: the account and the workout, no date.
    await P.ev(() => { localStorage.setItem(window.__ironlog.KEY + '.parked', JSON.stringify({ uid: '', draft: { id: 'old1', date: '2026-11-01', ex: [{ exId: 'bench', sets: [{ w: 80, r: 8, done: true }] }] } })); });
    await reopen('2026-12-20T09:00:00');
    const old = await P.ev(() => { const c = document.getElementById('parkedCard'); const r = JSON.parse(localStorage.getItem(window.__ironlog.KEY + '.parked') || 'null'); return { card: c ? c.innerText.replace(/\s+/g, ' ') : null, at: r && r.at }; });
    ok(old.card && /Kept until Jan 19, 2027\./.test(old.card) && typeof old.at === 'number', 'L-19: a copy from before 2.57, first opened Dec 20, is kept until Jan 19, 2027 (NEW-96)', old);
    await P.close();
  }

  if (run('L-19')) {
    /* The workout set aside comes back reading the log as the edit saved it, as a change to a lift reaches a workout
       open (NEW-152): last week's bench made 185 x 10, 10, 10 in the edit, the bench, not started, asks what a workout
       started now asks, a step up (185 + 10 = 195 lb), with last time as saved; the raises, started, keep what they
       started with. Before, it came back asking for 24+ reps at 185 lb beside the old last time. */
    const P = await lifter({ settings: { autoDone: false } });
    await start(P);
    const rid = (await P.draft()).ex[1].exId;
    await P.tap(tick(1, 0));
    // Ticked ahead of the untouched bench, the raises move up above it; each lift is then read by name.
    const ri = await placeOf(P.page, rid);
    ok(ri === 0, 'L-19: the raises, ticked ahead of the untouched bench, move up above it', ri);
    // Its target, the load it asked and its rows, compared by value (the copy set aside is read back with its keys in another order).
    const raises = () => P.ev(id => { const b = window.__ironlog.state.draft.ex.find(x => x.exId === id); const t = b.tgt || {}; return JSON.stringify({ tgt: Object.keys(t).sort().map(k => [k, t[k]]), sw: b.sw, sets: b.sets.map(x => [x.w, x.r, !!x.done]) }); }, rid);
    const raisesBefore = await raises();
    await P.tap('#tabs [data-tab="history"]', 200);
    await P.tap('#view [data-act="histToggle"][data-id="last"]', 150); await P.tap('#view [data-act="histEdit"][data-id="last"]', 300);
    const bi = await P.ev(() => window.__ironlog.state.draft.ex.findIndex(b => b.exId === 'bench'));
    for (const s of [0, 1, 2]) { await P.page.click(field('r', bi, s)); await P.page.fill(field('r', bi, s), ''); await P.page.keyboard.type('10'); await P.ev(() => { const a = document.activeElement; if (a && a.blur) a.blur(); }); await wait(80); }
    await P.tap('#view [data-act="finish"]', 300);
    while (await P.modal()) { const mm = await P.modal(); if (asks(mm)) await mOk(P); else { await P.ev(() => window.__ironlog.ACT.mClose()); await wait(150); } }
    const saved = await P.ev(() => window.__ironlog.state.sessions.find(x => x.id === 'last').ex.find(b => b.exId === 'bench').sets.map(x => x.r));
    if (saved.join() !== '10,10,10') ok(false, 'L-19: (setup) the edit saved the bench as 10, 10, 10', saved);
    await P.tap('#tabs [data-tab="today"]', 300);
    // The bench, not started, is a lift ahead: opened, to read every row of it.
    await openLift(P, await P.ev(() => window.__ironlog.state.draft.ex.findIndex(b => b.exId === 'bench')));
    const bench = await P.ev(() => { const e = document.getElementById('blk-' + window.__ironlog.state.draft.ex.findIndex(b => b.exId === 'bench')); return { grey: [...e.querySelectorAll('input[data-f="w"]')].map(i => i.value || i.placeholder), text: e.innerText.replace(/\s+/g, ' ') }; });
    const up = String(185 + BAR_STEP_LB);
    ok(bench.grey.length === 3 && bench.grey.every(v => v === up) && bench.text.includes(`${up} lb`) && /185×10 – ✓ 2 185×10 – ✓ 3 185×10/.test(bench.text) && !/185×7/.test(bench.text), `L-19: the workout set aside comes back with the bench, not started, at ${up} lb, read from last week as the edit saved it (NEW-152)`, bench);
    ok((await raises()) === raisesBefore, 'L-19: the raises, started before, keep what they started with (NEW-152)', { before: raisesBefore, after: await raises() });
    await P.close();
  }

  /* ---------- L-20: Short on time: blank rows go from the end, typed and ticked sets stay, with Undo ---------- */
  if (run('L-20')) {
    // A longer day (about half an hour left), so 15 minutes asks for a trim.
    const P = await lifter({ settings: { autoDone: false }, items: [['bench', 6, 6, 10, 180], ['dbLateral', 4, 10, 15, 90], ['cableFly', 4, 10, 15, 90]] });
    await start(P);
    // A set ticked at the top, and reps typed on the last row, where a trim from the end would reach first.
    await P.tap(tick(0, 0)); await P.page.fill(field('r', 0, 5), '8'); await wait(500);
    const before = (await P.draft()).ex.map(b => b.sets.length);
    await wkOp(P, 'shortOpen', 250);
    await P.tap('#modal [data-act="shortPick"][data-v="15"]', 200);
    const canTrim = await P.ev(() => !!document.querySelector('#modal [data-act="shortApply"]'));
    ok(canTrim, 'L-20: 15 minutes is less than the session needs, so it offers "Trim the Session"');
    if (canTrim) await P.tap('#modal [data-act="shortApply"]', 300);
    const d = await P.draft(), t = await P.toasts();
    const b0 = d.ex.find(b => b.exId === 'bench');
    ok(t.some(x => /^Trimmed to ~\d+\smin$/.test(x)), 'L-20: it says what the session now takes: "Trimmed to ~N min"', t);
    ok(b0 && b0.sets[0].done && b0.sets[b0.sets.length - 1].r === 8, 'L-20: the ticked set and the typed one stay, though the typed one is last', b0 && b0.sets.map(x => [x.done, x.r]));
    ok(d.ex.reduce((n, b) => n + b.sets.length, 0) < before.reduce((a, c) => a + c, 0), 'L-20: blank rows go', { before, after: d.ex.map(b => b.sets.length) });
    await P.tap('#toast button', 250);
    ok(JSON.stringify((await P.draft()).ex.map(b => b.sets.length)) === JSON.stringify(before), 'L-20: Undo puts the session back as it was', (await P.draft()).ex.map(b => b.sets.length));
    await P.close();
  }

  /* ---------- L-21: 0 reps is a missed set, asked about first when its load is well under the session's ---------- */
  if (run('L-21')) {
    const P = await lifter({ settings: { autoDone: false } });
    await start(P);
    await P.page.fill(field('r', 0, 0), '0'); await P.tap(tick(0, 0));
    const s0 = (await P.draft()).ex[0].sets[0];
    ok(s0.done && s0.r === 0 && (await P.toasts()).includes('Logged as missed.') && !(await P.toasts()).some(t => /counts toward|step up/.test(t)), 'L-21: a set ticked with 0 reps is logged as missed, and says so in three words: "Logged as missed." (V, 2026-11-14)', { s0, t: await P.toasts() });
    await P.page.fill(field('w', 0, 1), '95'); await P.page.fill(field('r', 0, 1), '0'); await P.tap(tick(0, 1));
    const m = await P.modal();
    ok(m && m.kind === 'confirm' && /0 reps\? That's much lighter than your other sets today\./.test(m.text) && !(await P.draft()).ex[0].sets[1].done, 'L-21: 0 at a load well under the session\'s working load asks first, and nothing is ticked yet', m);
    await P.close();
  }

  /* ---------- L-22: moving an exercise up or down ---------- */
  if (run('L-22')) {
    const P = await lifter({ settings: { autoDone: false } });
    await start(P);
    await P.tap(btn('bMenu', 1), 250); await P.tap('#modal [data-act="bMenuDo"][data-op="bUp"]', 300);
    const d = await P.draft();
    ok(d.ex.map(b => b.exId).join() === 'dbLateral,bench', 'L-22: "Move up" puts the raises first', d.ex.map(b => b.exId));
    await P.tap(btn('bMenu', 0), 250); await P.tap('#modal [data-act="bMenuDo"][data-op="bDown"]', 300);
    ok((await P.draft()).ex.map(b => b.exId).join() === 'bench,dbLateral', 'L-22: "Move down" puts them back', (await P.draft()).ex.map(b => b.exId));
    await P.close();
  }

  /* ---------- the Swap sections' helpers ---------- */
  // The exercise's menu, then one of its items, as a lifter taps them.
  // A done exercise is folded: its heading opens it first, as a lifter opens it.
  const menuOp = async (P, b, op) => { if (await P.page.$(btn('bOpen', b))) await P.tap(btn('bOpen', b), 250); await P.tap(btn('bMenu', b), 250); await P.tap(`#modal [data-act="bMenuDo"][data-op="${op}"]`, 300); };
  // Swap exercise b for the lift named, picked from the list as a lifter finds it: its name typed in Search, every
  // muscle shown when it works another (the list opens on the swapped lift's muscle).
  const swapTo = async (P, b, id, name, all) => {
    await menuOp(P, b, 'bSwap');
    if (all) { await P.page.selectOption('#modal select[data-mbind="m"]', ''); await wait(200); }
    await P.page.fill('#pickQ', name); await wait(300);
    await P.tap(`#pickList [data-act="pickDo"][data-ex="${id}"]`, 350);
  };
  const DB_SEED = S => { S.sessions.push({ id: 'db', date: '2026-11-04', dayIdx: 0, dayName: 'Push', notes: '', ex: [{ exId: 'dbBench', rr: [8, 12], ps: 3, sets: [[70, 10], [70, 10], [70, 9]].map(([w, r]) => ({ w: w * 0.45359237, r, rir: 2, done: true })) }] }); };
  const exIds = P => P.ev(() => window.__ironlog.state.draft.ex.map(b => b.exId));
  const undoToast = async P => { await P.tap('#toast [data-act="undo"], #toast button', 300); };
  // "Undo" in Settings, as a lifter reaches it: the Settings tab, the section that holds it opened.
  const settingsUndo = async P => {
    await P.tap('#tabs [data-tab="settings"]', 200);
    await toUndo(P);
    const label = await P.ev(() => (document.querySelector('#view [data-act="undo"]') || {}).innerText || '');
    await P.tap('#view [data-act="undo"]', 300);
    await P.tap('#tabs [data-tab="today"]', 200);
    return label;
  };

  /* ---------- L-23: a swap with nothing logged: the new lift in its place, with the rows it has now, and Undo ---------- */
  if (run('L-23')) {
    const P = await lifter({ settings: { autoDone: false }, seed: DB_SEED });
    await start(P);
    // − Set first, so the exercise has fewer rows than its plan.
    await P.tap(btn('sDel', 0), 250);
    ok((await P.rows(0)).length === 2, 'L-23: (setup) − Set leaves the bench two rows of its plan\'s three');
    await swapTo(P, 0, 'dbBench', 'DB Bench');
    let d = await P.draft();
    ok(d.ex[0].exId === 'dbBench' && d.ex.length === 2, 'L-23: the lift picked takes the bench\'s place', d.ex.map(b => b.exId));
    ok((await P.rows(0)).length === 2 && d.ex[0].plan.sets === 2, 'L-23: with the rows the bench had now (two), not the plan\'s three', { rows: (await P.rows(0)).length, plan: d.ex[0].plan.sets });
    ok((await P.toasts()).includes('Swapped to DB Bench Press'), 'L-23: it says "Swapped to DB Bench Press", with Undo', await P.toasts());
    await swapTo(P, 0, 'incBench', 'Incline Barbell');
    ok((await P.rows(0)).length === 2 && (await exIds(P))[0] === 'incBench', 'L-23: a second swap keeps the two rows', await P.rows(0));
    // The app closed as a phone closes it: hidden (the app switcher), then gone.
    await P.ev(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); await wait(100);
    await P.page.reload(); await P.page.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.chart); await wait(300);
    if (!(await P.ev(() => !!document.querySelector('#view [data-act="sDone"]')))) await start(P);
    ok((await P.rows(0)).length === 2, 'L-23: and so does closing and reopening the app', await P.rows(0));
    // The message's Undo goes with the reload; the one in Settings takes the newest step back.
    await settingsUndo(P);
    d = await P.draft();
    ok(d.ex[0].exId === 'dbBench' && (await P.rows(0)).length === 2, 'L-23: Undo puts back the exercise the last swap replaced, with its rows', { ex: d.ex.map(b => b.exId), rows: await P.rows(0) });
    await P.close();
  }

  /* ---------- L-24: some sets logged and some left: the logged ones stay, the new lift takes the rest ---------- */
  if (run('L-24')) {
    const P = await lifter({ settings: { autoDone: false }, seed: DB_SEED });
    await start(P);
    await P.tap(tick(0, 0));
    await swapTo(P, 0, 'dbBench', 'DB Bench');
    let d = await P.draft();
    ok(d.ex.map(b => b.exId).join() === 'bench,dbBench,dbLateral', 'L-24: the new lift goes right after the one swapped', d.ex.map(b => b.exId));
    ok(d.ex[0].sets.length === 1 && d.ex[0].sets[0].done && Math.round(d.ex[0].sets[0].w / LB) === 185, 'L-24: the set ticked stays with the bench, as it was done', d.ex[0].sets);
    ok(d.ex[1].sets.length === 2 && d.ex[1].sets.every(x => !x.done), 'L-24: the dumbbell bench takes the two sets left', d.ex[1].sets.length);
    ok((await P.toasts()).includes('DB Bench Press added for your sets left. The ones you did stay on Barbell Bench Press.'), 'L-24: it says "DB Bench Press added for your sets left. The ones you did stay on Barbell Bench Press."', await P.toasts());
    await undoToast(P);
    d = await P.draft();
    ok(d.ex.map(b => b.exId).join() === 'bench,dbLateral' && d.ex[0].sets.length === 3 && d.ex[0].sets[0].done, 'L-24: Undo puts the bench back with its three rows and the set ticked', d.ex.map(b => [b.exId, b.sets.length]));
    // A set typed and not ticked is logged too: it stays (r25: typed sets used to go with the swap).
    const Q = await lifter({ settings: { autoDone: false }, seed: DB_SEED });
    await start(Q);
    await Q.page.fill(field('w', 0, 0), '190'); await Q.page.fill(field('r', 0, 0), '6'); await Q.page.press(field('r', 0, 0), 'Tab'); await wait(300);
    await swapTo(Q, 0, 'dbBench', 'DB Bench');
    const q = await Q.draft();
    ok(q.ex[0].exId === 'bench' && q.ex[0].sets.length === 1 && Math.round(q.ex[0].sets[0].w / LB) === 190 && q.ex[0].sets[0].r === 6 && q.ex[1].exId === 'dbBench' && q.ex[1].sets.length === 2, 'L-24: a set typed and not ticked counts as logged: 190 x 6 stays with the bench, and the dumbbell bench takes the two left', q.ex.map(b => [b.exId, b.sets.map(x => [Math.round((x.w || 0) / LB), x.r])]));
    await Q.close();
    await P.close();
  }

  /* ---------- L-25: every set logged: Move the sets, or add the lift after it ---------- */
  if (run('L-25')) {
    const P = await lifter({ settings: { autoDone: false }, seed: DB_SEED });
    await start(P);
    for (const s of [0, 1, 2]) await P.tap(tick(0, s));
    await swapTo(P, 0, 'dbBench', 'DB Bench');
    const m = await P.modal();
    ok(m && /Every set of Barbell Bench Press is logged/.test(m.text) && /Logged on the wrong exercise\? Move the sets to DB Bench Press\. Or add DB Bench Press after it\./.test(m.text) && m.buttons.includes('Move the Sets') && m.buttons.includes('Add DB Bench Press'), 'L-25: with every set logged it asks: "Every set of Barbell Bench Press is logged", "Move the sets" or "Add DB Bench Press"', m);
    await mOk(P);
    let d = await P.draft();
    ok(d.ex.map(b => b.exId).join() === 'dbBench,dbLateral' && d.ex[0].sets.filter(x => x.done).map(x => x.r).join() === '8,8,7', 'L-25: "Move the sets" puts every set on the dumbbell bench, as logged', d.ex.map(b => [b.exId, b.sets.map(x => x.r)]));
    ok((await P.toasts()).includes('Your sets are on DB Bench Press now'), 'L-25: and says "Your sets are on DB Bench Press now"', await P.toasts());
    await undoToast(P);
    ok((await exIds(P)).join() === 'bench,dbLateral', 'L-25: Undo puts them back on the bench', await exIds(P));
    await swapTo(P, 0, 'dbBench', 'DB Bench');
    await mAlt(P);
    d = await P.draft();
    ok(d.ex.map(b => b.exId).join() === 'bench,dbBench,dbLateral' && d.ex[0].sets.every(x => x.done) && d.ex[1].sets.length === 3 && d.ex[1].sets.every(x => !x.done), 'L-25: "Add DB Bench Press" leaves the bench as logged and adds the dumbbell bench after it, with three sets to do', d.ex.map(b => [b.exId, b.sets.length]));
    ok((await P.toasts()).includes('DB Bench Press added after Barbell Bench Press'), 'L-25: and says "DB Bench Press added after Barbell Bench Press"', await P.toasts());
    await P.close();
  }

  /* ---------- L-26: swapped to the lift just above or below: one exercise, its sets together ---------- */
  if (run('L-26')) {
    const P = await lifter({ settings: { autoDone: false } });
    await start(P);
    await swapTo(P, 0, 'dbLateral', 'Lateral Raise', true);
    let d = await P.draft();
    ok(d.ex.length === 1 && d.ex[0].exId === 'dbLateral' && d.ex[0].sets.length === 5, 'L-26: the bench swapped to the raises just below, with nothing logged: one exercise of five rows (the bench\'s three and the raises\' two)', d.ex.map(b => [b.exId, b.sets.length]));
    ok((await P.toasts()).includes('Swapped to DB Lateral Raise. Its sets are together now.'), 'L-26: it says "Swapped to DB Lateral Raise. Its sets are together now"', await P.toasts());
    await undoToast(P);
    ok(JSON.stringify((await P.draft()).ex.map(b => [b.exId, b.sets.length])) === '[["bench",3],["dbLateral",2]]', 'L-26: Undo puts both back', (await P.draft()).ex.map(b => [b.exId, b.sets.length]));
    // The raises swapped to the bench just above: they join it.
    await swapTo(P, 1, 'bench', 'Barbell Bench', true);
    d = await P.draft();
    ok(d.ex.length === 1 && d.ex[0].exId === 'bench' && d.ex[0].sets.length === 5, 'L-26: the raises swapped to the bench just above, with nothing logged: one exercise of five rows', d.ex.map(b => [b.exId, b.sets.length]));
    ok((await P.toasts()).includes('Swapped to Barbell Bench Press. Its sets are together now.'), 'L-26: it says "Swapped to Barbell Bench Press. Its sets are together now"', await P.toasts());
    await undoToast(P);
    await P.tap(tick(0, 0));
    await swapTo(P, 0, 'dbLateral', 'Lateral Raise', true);
    d = await P.draft();
    ok(JSON.stringify(d.ex.map(b => [b.exId, b.sets.length])) === '[["bench",1],["dbLateral",4]]' && d.ex[0].sets[0].done, 'L-26: with a set ticked, it stays with the bench and the two left join the raises below', d.ex.map(b => [b.exId, b.sets.length]));
    ok((await P.toasts()).includes('Your sets left move to DB Lateral Raise. The ones you did stay on Barbell Bench Press.'), 'L-26: it says "Your sets left move to DB Lateral Raise. The ones you did stay on Barbell Bench Press."', await P.toasts());
    await P.close();
  }

  /* ---------- L-27: the lift swapped in is done for the slot: its range, effort and rest; its own step and targets ---------- */
  if (run('L-27')) {
    // The bench's load step set to 10 lb in its menu, a fly on another day of the routine.
    const P = await lifter({ settings: { autoDone: false }, seed: DB_SEED, more: [['Pull', [['cableFly', 3, 12, 15, 45]]]] });
    // Pull is next in the cycle: Push is picked on Today's Change sheet, as a lifter picks a day.
    await P.page.click('#tabs [data-tab="today"]'); await wait(120);
    await P.tap('#view .hero [data-act="startAltOpen"]', 250); await P.tap('#modal [data-act="dayPick"][data-i="0"]', 250);
    if (await P.modal()) await P.tap('#modal [data-act="mClose"]', 200);
    await start(P);
    ok((await exIds(P)).join() === 'bench,dbLateral', 'L-27: (setup) Push started', await exIds(P));
    await P.ev(LB => { const L = window.__ironlog; L.act(() => { L.state.draft.ex[0].plan.inc = 10 * LB; }); L.render(); }, LB);
    await swapTo(P, 0, 'dbBench', 'DB Bench');
    let p = (await P.draft()).ex[0].plan;
    ok(p.repMin === 6 && p.repMax === 10 && p.rir === 2 && p.rest === REST_BENCH, 'L-27: the dumbbell bench is done for the bench\'s range, effort and rest (6 to 10, 2 in reserve, 120 s)', p);
    const r0 = (await P.rows(0))[0];
    const g = +String(r0.w).replace('~', '');
    ok(/^~\d/.test(r0.w) && g >= 65 && g <= 80, 'L-27: its grey load is its own, from its own 70 lb sets, not the bench\'s 185', r0);
    await undoToast(P);
    await swapTo(P, 0, 'incBench', 'Incline Barbell');
    p = (await P.draft()).ex[0].plan;
    ok(Math.round(p.inc / LB) === 10, 'L-27: on the same equipment it keeps the slot\'s 10 lb step', Math.round(p.inc / LB));
    await undoToast(P);
    await swapTo(P, 0, 'cableFly', 'Cable Fly');
    p = (await P.draft()).ex[0].plan;
    ok(p.repMin === 12 && p.repMax === 15 && p.rest === 45, 'L-27: a lift on another day of the routine is done as planned there (12 to 15, 45 s)', p);
    await undoToast(P);
    await swapTo(P, 0, 'plank', 'Plank', true);
    p = (await P.draft()).ex[0].plan;
    ok(!(p.repMin === 6 && p.repMax === 10) && p.repMin >= 15, 'L-27: a timed hold swapped in for a lift done for reps takes its own range in seconds, never 6 to 10', p);
    await undoToast(P);
    // Last, as a load typed takes the message's Undo away (r64).
    await swapTo(P, 0, 'dbBench', 'DB Bench');
    await P.page.fill(field('w', 0, 0), '70'); await P.tap(`${btn('sStep', 0, 0)}[data-sf="w"][data-d="1"]`, 200);
    ok(+(await P.page.inputValue(field('w', 0, 0))) === 75, 'L-27: on other equipment it takes its own load step: plus moves the dumbbells 5 lb (70 to 75), not the bar slot\'s 10', await P.page.inputValue(field('w', 0, 0)));
    await P.close();
  }

  /* ---------- L-28: a change after a swap is never undone by it; Finish saves the lift swapped in ---------- */
  if (run('L-28')) {
    const P = await lifter({ settings: { autoDone: false }, seed: DB_SEED });
    await start(P);
    await P.tap(tick(0, 0));
    await swapTo(P, 0, 'dbBench', 'DB Bench');
    await P.tap(tick(1, 0));
    ok(await P.ev(() => { const b = document.querySelector('#toast [data-act="undo"]'); return !b || b.hidden || b.offsetParent === null || document.getElementById('toast').hidden; }), 'L-28: a set ticked after the swap takes the swap\'s Undo off the message');
    const label = await settingsUndo(P);
    ok(label === 'Undo the Last Change\nDB Bench Press added for your sets left. The ones you did stay on Barbell Bench Press. Kept 7 days', 'L-28: "Undo" in Settings names the swap', label);
    const d = await P.draft();
    const bench = d.ex.find(b => b.exId === 'bench'), db = d.ex.find(b => b.exId === 'dbBench');
    ok(bench && bench.sets.length === 3 && bench.sets[0].done, 'L-28: it puts the bench back with its rows and the set ticked', bench && bench.sets.map(x => x.done));
    ok(db && db.sets[0].done, 'L-28: and the set ticked on the dumbbell bench since stays (S-7: Undo takes back only what that change did)', db && db.sets);
    await P.tap('#view [data-act="finish"]', 300);
    if ((await P.modal()) && (await P.modal()).buttons.includes('Finish now')) await P.tap('#modal button:has-text("Finish now")', 300);
    const m = await P.modal(); if (asks(m)) await mOk(P);
    await wait(300);
    const s = await P.ev(() => { const L = window.__ironlog; return L.state.sessions.find(x => x.id !== 'last' && x.id !== 'db'); });
    ok(s && s.ex.map(b => b.exId).join() === 'bench,dbBench' && s.ex.every(b => b.sets.length === 1), 'L-28: Finish saves both: the bench\'s set and the dumbbell bench\'s', s && s.ex.map(b => [b.exId, b.sets.length]));
    await P.close();
  }

  /* ---------- L-23, L-24, L-28 and L-29: a swap keeps the rows an exercise has now (moved from tests/r24.js in 2.52, every check kept) ----------
     One change in a session never undoes another: a swap keeps the number of sets the exercise has right now (after
     Short on Time, a lighter day, a deload, + Set or − Set), through a second swap, Undo, a reload and Finish; a date
     change keeps set counts and typed loads; a session left open by r23 carries on. Kept as r24 wrote them, on the
     demo's routine, each check named by its rule. */
  if (run('L-23') || run('L-24') || run('L-28') || run('L-29')) {
    let ok = okAs('L-23');
    const { browser, page, errors } = await open(FILE, { touch: true, w: 390, h: 844, clock: '2026-09-20T10:00:00' });
    const ev = (f, a) => page.evaluate(f, a);
    const fresh = async () => { await ev(() => { const L = window.__ironlog; L.state.draft = null; L.state.settings.onboarded = true; if (!L.state.sessions.length) L.makeDemo(); /* r30: history here, not sample data */ for (const k of ['sessions', 'bodyweights', 'measurements']) for (const x of (L.state[k] || [])) delete x.demo; L.invalidate && L.invalidate(); L.state.deloadWeek = null; delete L.state.breaks; L.ui.tab = 'today'; L.ui.todayDay = 0; L.ui.modal = null; document.getElementById('modal').hidden = true; L.render(); localStorage.setItem('ironlog.v1.tipWake', '1'); (document.getElementById('page')||document.documentElement).scrollTo(0, 0); }); };
    // r35: a lighter day starts from the card's Change sheet; since 2.83 it is a one-day deload in Take a Break (1 Day, Start,
    // then the card's start).
    const start = async (light) => { await fresh(); if (light) { await page.click('.hero [data-act="brkOpen"]'); await page.waitForTimeout(80); await page.selectOption('#modal select[data-bind="brkFor"]', '1'); await page.waitForTimeout(40); await page.click('#modal [data-act="brkGo"]'); await page.waitForTimeout(120); } await page.click('.hero [data-act="startSession"]:not([data-light])'); await page.waitForTimeout(120); };
    const work = (bi) => ev(b => { const x = window.__ironlog.state.draft.ex[b]; return x ? x.sets.filter(s => !s.warm && !s.drop).length : -1; }, bi);
    // Swap block bi through the real picker, to the first exercise it lists that is not already in the session.
    const swap = async (bi) => {
      await ev(b => window.__ironlog.ACT.bSwap({ dataset: { b: String(b) } }), bi);
      await page.waitForTimeout(80);
      const id = await ev(() => { const inS = new Set(window.__ironlog.state.draft.ex.map(b => b.exId)); const el = [...document.querySelectorAll('#pickList [data-act="pickDo"][data-ex]')].find(p => !inS.has(p.dataset.ex)); if (!el) return null; el.click(); return el.dataset.ex; });
      await page.waitForTimeout(150);
      return id;
    };

    // 1. Short on time, then a swap on a trimmed exercise that has not started.
    await start();
    const trim = await ev(() => { const L = window.__ironlog; const d = L.state.draft; const before = d.ex.map(b => ({ id: b.exId, n: b.sets.length }));
      L.ACT.shortOpen(); L.ui.modal.mins = 30; L.ACT.shortApply();
      const after = L.state.draft.ex.map((b, bi) => ({ bi, id: b.exId, n: b.sets.length, cut: !!b.cut }));
      const t = after.find(a => a.n < (before.find(x => x.id === a.id) || {}).n);
      return { t, after }; });
    ok(!!trim.t, 'Short on Time trims at least one exercise to fewer sets (' + JSON.stringify(trim.after) + ')');
    ok(trim.after.every(a => !a.cut), 'and marks none of them: since r54 a lift with fewer sets than usual is read so from the log (' + JSON.stringify(trim.after) + ')');
    const bi = trim.t.bi, nTrim = trim.t.n;
    const planSets = await ev(b => window.__ironlog.state.draft.ex[b].plan.sets, bi);
    ok(planSets > nTrim, `the routine plans more sets than were kept (${planSets} planned, ${nTrim} kept)`);
    const newId = await swap(bi);
    ok(!!newId, 'the picker offers another exercise');
    const s1 = await ev(b => { const x = window.__ironlog.state.draft.ex[b]; return { id: x.exId, n: x.sets.length, cut: !!x.cut, plan: x.plan.sets }; }, bi);
    ok(s1.id === newId && s1.n === nTrim, `after the swap the new exercise keeps the trimmed ${nTrim} sets, not the planned ${planSets} (${JSON.stringify(s1)})`);
    ok(!s1.cut, 'and no mark: the swapped-in exercise is read against its own usual, as every lift is (r54)');
    ok(s1.plan === nTrim, 'its plan says the same number of sets, so targets and grey reps follow it');

    // 2. A second swap in a row keeps it too.
    await swap(bi);
    ok(await work(bi) === nTrim, 'a second swap keeps the trimmed count');

    // 3. Undo puts back the exercise before the last swap, with the same count.
    await ev(() => window.__ironlog.ACT.undo()); await page.waitForTimeout(80);
    ok(await ev((a) => { const x = window.__ironlog.state.draft.ex[a.b]; return x.exId === a.id && x.sets.length === a.n; }, { b: bi, id: newId, n: nTrim }), 'Undo returns the previous exercise with the trimmed count');

    // 4. A reload keeps the count.
    await ev(() => window.__ironlog.saveNow());
    await page.reload(); await page.waitForFunction(() => window.__libs && window.__libs.chart); await page.waitForTimeout(150);
    ok(await ev((a) => { const x = window.__ironlog.state.draft.ex[a.b]; return x && x.sets.length === a.n; }, { b: bi, n: nTrim }), 'after a reload the swapped exercise still has the trimmed count');

    ok = okAs('L-29');
    // 5. Changing the session date re-reads targets but keeps set counts and typed loads.
    await ev((b) => { const L = window.__ironlog; const x = L.state.draft.ex[b]; x.sets[0].w = 77; L.saveNow(); L.render(); }, bi);
    const counts0 = await ev(() => window.__ironlog.state.draft.ex.map(b => b.sets.length));
    await ev(() => { const L0 = window.__ironlog; if (!document.querySelector('input[data-bind="draftDate"]')) L0.ACT.wkMenu(); const el = document.querySelector('input[data-bind="draftDate"]'); el.value = '2026-09-19'; el.dispatchEvent(new Event('change', { bubbles: true })); if (L0.ui.modal && L0.ui.modal.kind === 'wkmenu') L0.ACT.mClose(); });
    await page.waitForTimeout(120);
    const counts1 = await ev(() => window.__ironlog.state.draft.ex.map(b => b.sets.length));
    ok(JSON.stringify(counts0) === JSON.stringify(counts1), `a date change keeps every exercise's set count (${counts0} vs ${counts1})`);
    ok(await ev(b => window.__ironlog.state.draft.ex[b].sets[0].w === 77, bi), 'a date change keeps a load you typed');

    ok = okAs('L-24');
    // 6. Swap after one set is logged on a trimmed exercise: the new one gets only the sets left.
    await start();
    const t6 = await ev(() => { const L = window.__ironlog; const n0 = Object.fromEntries(L.state.draft.ex.map(b => [b.exId, b.sets.length])); L.ACT.shortOpen(); L.ui.modal.mins = 30; L.ACT.shortApply(); const d = L.state.draft; const i = d.ex.findIndex(b => b.sets.length < n0[b.exId] && b.sets.length >= 2); return { i, n: i >= 0 ? d.ex[i].sets.length : 0 }; });
    ok(t6.i >= 0, 'a trimmed exercise with 2 or more sets exists');
    await ev(b => { const L = window.__ironlog; const s = L.state.draft.ex[b].sets[0]; s.w = s.w || 40; s.r = 8; s.done = true; L.saveNow(); L.render(); }, t6.i);
    await swap(t6.i);
    const s6 = await ev(b => { const d = window.__ironlog.state.draft; return { old: d.ex[b].sets.length, oldCut: !!d.ex[b].cut, nw: d.ex[b + 1].sets.length, nwCut: !!d.ex[b + 1].cut }; }, t6.i);
    ok(s6.old === 1 && s6.nw === t6.n - 1, `the logged set stays and the new exercise takes the ${t6.n - 1} left (${JSON.stringify(s6)})`);
    ok(!s6.oldCut && !s6.nwCut, 'and neither half is marked (r54)');

    ok = okAs('L-23');
    // 7. Lighter day: a swap keeps half the sets.
    await start(true);
    const n7 = await work(0);
    await swap(0);
    ok(await work(0) === n7, `a lighter day's swap keeps its ${n7} sets`);

    // 8. + Set and − Set, then a swap: the count you chose stays.
    await start();
    const n8 = await work(1);
    await ev(() => { const L = window.__ironlog; L.ACT.sAdd({ dataset: { b: '1' } }); L.ACT.sAdd({ dataset: { b: '1' } }); });
    await swap(1);
    ok(await work(1) === n8 + 2, `+ Set twice then a swap keeps ${n8 + 2} sets (got ${await work(1)})`);
    const n8b = await work(2);
    // The third lift, not begun, is a lift ahead (3.0): opened by its line first, as a lifter opens it, for its − Set.
    await ev(() => { const a = document.querySelector('#view .block.ah [data-act="bOpen"][data-b="2"]'); if (a) a.click(); }); await page.waitForTimeout(120);
    await ev(() => document.querySelector('[data-act="sDel"][data-b="2"]').click()); await page.waitForTimeout(60);
    await swap(2);
    ok(await work(2) === n8b - 1, `− Set then a swap keeps ${n8b - 1} sets (got ${await work(2)})`);

    // 9. Deload week: a swap keeps the deload count.
    await fresh();
    await ev(() => { const L = window.__ironlog; L.state.breaks = L.withSpan(L.state.breaks || [], { k: 'deload', from: L.weekStart(L.today()), to: L.addDays(L.weekStart(L.today()), 6) }); L.render(); });
    await page.click('.hero [data-act="startSession"]:not([data-light])'); await page.waitForTimeout(120);
    const n9 = await work(0);
    await swap(0);
    ok(await work(0) === n9 && await ev(() => !!window.__ironlog.state.draft.deload), `a deload session's swap keeps its ${n9} sets`);
    await ev(() => { delete window.__ironlog.state.breaks; window.__ironlog.invalidate(); });

    ok = okAs('L-28');
    // 10. Finishing a trimmed, swapped session: nothing is marked, and the lifts trimmed below their usual read so from the log (r54).
    await start();
    const f0 = await ev(() => Object.fromEntries(window.__ironlog.state.draft.ex.map(b => [b.exId, b.sets.length])));
    const f = await ev(() => { const L = window.__ironlog; const n0 = Object.fromEntries(L.state.draft.ex.map(b => [b.exId, b.sets.length])); L.ACT.shortOpen(); L.ui.modal.mins = 30; L.ACT.shortApply(); const d = L.state.draft; return d.ex.findIndex(b => b.sets.length < n0[b.exId] && !b.sets.some(s => s.done)); });
    // The trimmed lifts left in place, with their sets as Short on time left them, all done.
    const kept = await ev(([f, f0]) => { const L = window.__ironlog; const d = L.state.draft; const out = []; d.ex.forEach((b, i) => { if (i === f || b.sets.length >= f0[b.exId]) return; b.sets.forEach(s => { s.w = s.w == null ? L.greyW(b, b.sets.indexOf(s)) || 30 : s.w; s.r = 10; s.done = true; }); out.push(b.exId); }); L.saveNow(); return out; }, [f, f0]);
    const fid = await swap(f);
    await ev(b => { const L = window.__ironlog; const x = L.state.draft.ex[b]; x.sets.forEach(s => { s.w = s.w == null ? 30 : s.w; s.r = 10; s.done = true; }); L.saveNow(); }, f);
    const saved = await ev(async ([id, kept]) => { const L = window.__ironlog; const n0 = L.state.sessions.length; L.state.draft.ex = L.state.draft.ex.filter(b => b.sets.some(s => s.done)); L.ACT.finish(); await new Promise(r => setTimeout(r, 200)); const btn = document.querySelector('#modal [data-act="finishGo"],#modal [data-act="finishConfirm"]'); if (btn) { btn.click(); await new Promise(r => setTimeout(r, 200)); } const s = L.state.sessions[L.state.sessions.length - 1]; const b = s && s.ex.find(x => x.exId === id); const I = L.IDX(); const read = kept.map(k => { const x = (I.byEx[k] || []).find(q => q.sid === s.id); return { id: k, short: x ? x.short || null : 'none' }; }); return { grew: L.state.sessions.length > n0, saved: !!b, marks: s ? s.ex.filter(x => x.cut).length : -1, read }; }, [fid, kept]);
    ok(saved.grew && saved.saved && saved.marks === 0, 'the session is saved, the swapped-in exercise with it, and no exercise carries a trimmed mark (' + JSON.stringify(saved) + ')');
    ok(saved.read.length > 0 && saved.read.every(r => r.short === 'sets'), 'each lift Short on Time left with fewer sets than its usual reads as short of its usual by its sets, so it sets no target (' + JSON.stringify(saved.read) + ')');

    ok = okAs('L-23');
    // 11. A session left open by the live build (r23, no stored suggestion) carries on here.
    const O = await open('baselines/r23.html', { browser, touch: true, clock: '2026-09-20T10:00:00' });
    await O.page.evaluate(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.makeDemo(); /* r30: history here, not sample data */ for (const k of ['sessions', 'bodyweights', 'measurements']) for (const x of (L.state[k] || [])) delete x.demo; L.invalidate && L.invalidate(); L.ui.tab = 'today'; L.ui.todayDay = 0; L.render(); });
    await O.page.click('.hero [data-act="startSession"]:not([data-light])'); await O.page.waitForTimeout(120);
    const old = await O.page.evaluate(() => { const L = window.__ironlog; L.ACT.shortOpen(); L.ui.modal.mins = 30; L.ACT.shortApply(); L.saveNow(); return JSON.parse(__stored()); });
    await O.ctx.close();
    const N = await open(FILE, { browser, touch: true, state: old, stateOnce: false, clock: '2026-09-20T10:00:00' });
    const nb = await N.page.evaluate(() => { const d = window.__ironlog.state.draft; return d ? { n: d.ex.map(b => b.sets.length), sw: d.ex.map(b => b.sw), cut: d.ex.findIndex(b => b.cut) } : null; });
    ok(nb && nb.n.join() === old.draft.ex.map(b => b.sets.length).join() && nb.sw.every(v => v === undefined), 'an r23 session in progress loads with its trimmed counts and no stored suggestion (' + JSON.stringify(nb) + ')');
    await N.page.evaluate((b) => window.__ironlog.ACT.bSwap({ dataset: { b: String(b) } }), nb.cut); await N.page.waitForTimeout(80);
    await N.page.evaluate(() => { const inS = new Set(window.__ironlog.state.draft.ex.map(b => b.exId)); [...document.querySelectorAll('#pickList [data-act="pickDo"][data-ex]')].find(p => !inS.has(p.dataset.ex)).click(); }); await N.page.waitForTimeout(150);
    // r23 filled its rows with the suggested load and stored none, so its rows read as typed: they stay with that exercise, and the mark r23 stored on it is kept as stored (normalize keeps it; nothing reads it since r54).
    ok(await N.page.evaluate((a) => { const x = window.__ironlog.state.draft.ex[a.b]; return x.sets.length === a.n && !!x.cut; }, { b: nb.cut, n: nb.n[nb.cut] }), 'a swap in that session keeps its trimmed count, and the mark r23 stored stays as stored');
    ok(!N.errors.length, 'no page errors loading an r23 session (' + N.errors.join(' | ') + ')');
    await N.ctx.close();

    ok(!errors.length, 'no page errors (' + errors.join(' | ') + ')');
    await browser.close();
  }

  /* ---------- L-30: the check-in: three questions, a tap each, kept with the session ---------- */
  if (run('L-30')) {
    const P = await lifter({ settings: { autoDone: false } });
    await start(P);
    await wkOp(P, 'chkOpen', 250);
    // 3.0: the sheet is "How Do You Feel?", each question a row of three answers (tests/workout-menu.js, part 2).
    const qs = await P.ev(() => [document.getElementById('chkH').innerText.trim(), ...[...document.querySelectorAll('#modal .stk')].map(r => [r.innerText.split('\n')[0].trim(), ...[...r.querySelectorAll('[data-act="chk"]')].map(b => b.innerText.trim())].join(' '))]);
    ok(JSON.stringify(qs) === JSON.stringify(['How Do You Feel?', 'Sleep Low OK Good', 'Soreness Sore OK Fresh', 'Energy Low OK Good']), 'L-30: "How Do You Feel?" asks three questions, worst answer first: sleep, soreness and energy', qs);
    const pressed = () => P.ev(() => [...document.querySelectorAll('#modal [data-act="chk"][aria-pressed="true"]')].map(b => b.dataset.k + b.dataset.v).join());
    await P.tap('#modal [data-act="chk"][data-k="sleep"][data-v="1"]', 150);
    ok((await pressed()) === 'sleep1', 'L-30: a tap answers', await pressed());
    await P.tap('#modal [data-act="chk"][data-k="sleep"][data-v="1"]', 150);
    ok((await pressed()) === '' && !(await P.draft()).chk, 'L-30: the same tap again clears it', await P.draft().then(d => d.chk));
    await P.tap('#modal [data-act="chk"][data-k="sleep"][data-v="1"]', 150); await P.tap('#modal [data-act="chk"][data-k="energy"][data-v="2"]', 150);
    ok(!!(await P.modal()), 'L-30: two answers keep the sheet open');
    await P.tap('#modal [data-act="chk"][data-k="joints"][data-v="3"]', 250);
    // The sheet stays until "Done" (3.0: any question can be left out, so no answer closes it).
    await P.tap('#modal .btn.primary', 250);
    await P.tap('#view [data-act="wkMenu"]', 250);
    const label = await P.ev(() => document.querySelector('#modal [data-op="chkOpen"]').innerText.replace(/\s+/g, ' ').trim());
    await P.ev(() => window.__ironlog.ACT.mClose()); await wait(150);
    ok(label === 'How Do You Feel? sleep low, soreness fresh, energy OK', 'L-30: the button then reads the answers', label);
    await P.page.reload(); await P.page.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.chart); await wait(300);
    ok(JSON.stringify((await P.draft()).chk) === JSON.stringify({ sleep: 1, energy: 2, joints: 3 }), 'L-30: the answers are kept with the workout', (await P.draft()).chk);
    await P.close();
  }

  /* ---------- L-31: what a low check-in offers ---------- */
  if (run('L-31')) {
    const P = await lifter({ settings: { autoDone: false } });
    await start(P);
    const card = () => P.ev(() => { const c = document.getElementById('readyCard'); return c ? { text: c.innerText.replace(/\s+/g, ' ').trim(), acts: [...c.querySelectorAll('button[data-act]')].map(b => b.dataset.act + ':' + b.innerText.trim()).filter(x => !/^tip/.test(x)) } : null; });
    ok(!(await card()), 'L-31: no answers, nothing offered');
    await wkOp(P, 'chkOpen', 250); await P.tap('#modal [data-act="chk"][data-k="sleep"][data-v="1"]', 150); await P.tap('#modal [data-act="chk"][data-k="energy"][data-v="3"]', 150);
    let c = await card();
    ok(c && c.text === 'Keep your weights. If it feels heavy, stop a rep earlier.', 'L-31: one low answer (sleep poor): "Keep your weights. If it feels heavy, stop a rep earlier."', c);
    await P.tap('#modal [data-act="chk"][data-k="energy"][data-v="1"]', 150);
    c = await card();
    ok(c && /^Sounds like a rough day\./.test(c.text) && c.acts.includes('makeLight:Make It Lighter') && c.acts.includes('shortOpen:Short on Time'), 'L-31: two low answers: "Sounds like a rough day.", with "Make It Lighter" and "Short on Time"', c);
    await P.close();
  }

  /* ---------- L-32: Make it lighter: only the exercises not started, half their sets at lighter loads, with Undo ---------- */
  if (run('L-32')) {
    const P = await lifter({ settings: { autoDone: false } });
    await start(P);
    // The answers, then "Done": the sheet stays until then (3.0).
    const lowCheckin = async () => { await wkOp(P, 'chkOpen', 250); await P.tap('#modal [data-act="chk"][data-k="sleep"][data-v="1"]', 150); await P.tap('#modal [data-act="chk"][data-k="energy"][data-v="1"]', 150); await P.tap('#modal [data-act="chk"][data-k="joints"][data-v="3"]', 250); await P.tap('#modal .btn.primary', 250); };
    await P.tap(tick(0, 0));
    await lowCheckin();
    // The raises, a lift ahead, opened to read every row of them; opening one starts nothing on it.
    await openLift(P, 1);
    const raises0 = await P.rows(1), bench0 = await P.rows(0);
    await P.tap('#readyCard [data-act="makeLight"]', 300);
    const b0 = await P.rows(0), b1 = await P.rows(1), d = await P.draft();
    ok(JSON.stringify(b0) === JSON.stringify(bench0), 'L-32: the bench, started, stays exactly as it was', { before: bench0, after: b0 });
    ok(b1.length === 1, 'L-32: the raises, not started, keep half their sets, rounded up (2 to 1)', b1);
    // 90% of 20 lb is 18, and 20 is nearer it than 15 is (P-26): one set at 20, for the bottom of the range.
    ok(b1[0].w === '~20' && b1[0].r === '~10', 'L-32: at the load nearest 90% (20 lb stays, as 15 is a quarter off) for the bottom of the range (10), nothing to beat', b1);
    ok((await P.toasts()).includes('Made 1 exercise lighter'), 'L-32: it says "Made 1 exercise lighter", what the tap did; the card says how (V, 2026-11-14: no over-explaining)', await P.toasts());
    ok(d.notes === 'Went lighter after the check-in: half the sets at about 90% of the weight on exercises not started yet.' && !d.light, 'L-32: the session\'s note says so; the session itself is not marked lighter', { notes: d.notes, light: d.light });
    const card = await P.ev(() => { const c = document.getElementById('readyCard'); return c ? c.innerText.replace(/\s+/g, ' ').trim() : ''; });
    ok(card === 'Exercises you haven\'t started are lighter now: half the sets at about 90% of the weight.' && !(await P.ev(() => !!document.querySelector('[data-act="makeLight"]'))), 'L-32: the card then says what was done instead of offering it again', card);
    await undoToast(P);
    ok(JSON.stringify(await P.rows(1)) === JSON.stringify(raises0) && !(await P.draft()).notes, 'L-32: Undo puts the raises back as they were, and the note with them', { before: raises0, after: await P.rows(1) });
    // A note typed first is kept as typed.
    await P.ev(() => { const L = window.__ironlog; L.act(() => { L.state.draft.notes = 'Left shoulder tight'; }, { inProgress: true }); L.render(); });
    await P.tap('#readyCard [data-act="makeLight"]', 300);
    ok((await P.draft()).notes === 'Left shoulder tight', 'L-32: a note you typed stays as typed', (await P.draft()).notes);
    await P.close();
  }

  /* ---------- L-33: made lighter, a lift sets no target; done at full effort, it does ---------- */
  if (run('L-33')) {
    const P = await lifter({ settings: { autoDone: false } });
    await start(P);
    await P.page.fill(field('r', 0, 0), '9'); await P.tap(tick(0, 0)); await P.tap(tick(0, 1)); await P.tap(tick(0, 2));
    // The raises, a lift ahead until opened or begun, read with every row.
    if (await P.page.$('#view .block.ah [data-act="bOpen"][data-b="1"]')) await openLift(P, 1);
    const raises0 = await P.rows(1);
    await wkOp(P, 'chkOpen', 250); for (const k of ['sleep', 'energy', 'joints']) await P.tap(`#modal [data-act="chk"][data-k="${k}"][data-v="1"]`, 150);
    await P.tap('#modal .btn.primary', 250);
    await P.tap('#readyCard [data-act="makeLight"]', 300);
    await P.tap(tick(1, 0));
    await P.tap('#view [data-act="finish"]', 400);
    const m = await P.modal(); if (asks(m)) await mOk(P);
    await wait(300);
    await P.ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); });
    await P.page.click('#tabs [data-tab="history"]'); await wait(250);
    // The session opened by its row, as a lifter opens it.
    const sid = await P.ev(() => window.__ironlog.state.sessions.find(s => s.id !== 'last').id);
    await P.tap(`#view [data-act="histToggle"][data-id="${sid}"]`, 250);
    const hist = await P.ev(() => document.getElementById('view').innerText);
    ok(/Felt: sleep low, soreness sore, energy low/.test(hist), 'L-30: History shows the saved session\'s check-in', hist.slice(0, 400));
    // The next week's session: the bench's target comes from today's 185 x 9, 8, 7; the raises' from the last full one.
    await P.ev(() => { const L = window.__ironlog; L.state.sessions.forEach(s => { if (s.id !== 'last') s.date = '2026-11-10'; }); L.invalidate(); L.saveNow(); });
    await start(P);
    const b = await P.rows(0);
    await openLift(P, 1);
    const r = await P.rows(1);
    ok(b.map(x => x.r).join() === '~9,~8,~7', 'L-33: the bench, done at full effort, sets next time\'s target: 185 x 9, 8, 7 to beat', b);
    ok(JSON.stringify(r) === JSON.stringify(raises0), 'L-33: the raises, made lighter, set none: next time asks what it asked before (20 x 12, 12)', { before: raises0, after: r });
    await P.close();
  }

  /* ---------- L-34: a lighter day from Today (a one-day deload in Take a Break since 2.83, V's call) ---------- */
  if (run('L-34')) {
    const P = await lifter({ settings: { autoDone: false } });
    await P.page.click('#tabs [data-tab="today"]'); await wait(120);
    await P.tap('#view .hero [data-act="brkOpen"]', 250);
    // "For": 1 Day (3.0: the lengths are a list under "For", where 2.98 had three buttons).
    await P.page.selectOption('#modal select[data-bind="brkFor"]', '1'); await wait(100);
    const label = await P.ev(() => (document.querySelector('#modal [data-act="brkGo"]') || {}).innerText || '');
    await P.tap('#modal [data-act="brkGo"]', 250);
    await P.tap('#view .hero [data-act="startSession"]', 300);
    const d = await P.draft(), b0 = await P.rows(0), b1 = await P.rows(1);
    // 3.0: a deload workout keeps its day's name and carries a "Deload" tag beside it (tests/complete.js, part 7).
    const head = await P.ev(() => { const h = document.querySelector('#view .ph h2'); return h ? { name: [...h.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim(), tag: (h.querySelector('.tag') || {}).textContent || '' } : null; });
    ok(d && d.deload && d.dayName === 'Push' && head && head.name === 'Push' && head.tag === 'Deload' && /^Start 1-Day Deload$/.test(label.trim()), 'L-34: "' + label.replace(/\s+/g, ' ').trim() + '" in Take a Break, then the card\'s start, starts the day as a deload: "Push" with its "Deload" tag', d && { deload: d.deload, name: d.dayName, head });
    ok(b0.length === 2 && b1.length === 1, 'L-34: every lift with half its sets, rounded up (3 to 2, 2 to 1)', [b0.length, b1.length]);
    ok(b0.every(x => x.w === '~165' && x.r === '~6') && b1[0].w === '~20' && b1[0].r === '~10', 'L-34: at the loads nearest 90% (185 to 165, 20 stays) for the bottom of the range, nothing to beat', { b0, b1 });
    await wkOp(P, 'chkOpen', 250); for (const k of ['sleep', 'energy']) await P.tap(`#modal [data-act="chk"][data-k="${k}"][data-v="1"]`, 150);
    ok(!(await P.ev(() => !!document.getElementById('readyCard'))), 'L-34: a low check-in offers nothing more on a deload day');
    await P.close();
  }

  /* ---------- L-35: the workout's clock starts at its first set ticked or cardio logged, not when it is opened ---------- */
  if (run('L-35')) {
    // The time on the page's clock a stored start reads as, "10:31".
    const hm = t => P => P.ev(t => { if (!t) return null; const d = new Date(t); return d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'); }, t);
    const meta = P => P.ev(() => { const m = document.querySelector('#view .ph .meta'); return m ? m.innerText.replace(/\s+/g, ' ').trim() : null; });
    const at = (P, time) => P.ev(t => { window.__setClock(t); }, DAY + 'T' + time + ':00');
    // A routine day set up ahead: opened at 10:00 and left, resumed at the gym at 10:30, its first set ticked at 10:31.
    const P = await lifter({ settings: { autoDone: false }, movable: true });
    await start(P);
    const m0 = await meta(P);
    ok(/^Not started · ~\d+\smin left$/.test(m0) && !(await P.draft()).begunAt, 'L-35: opened, the workout reads "Not started", its clock not running', { meta: m0, begunAt: (await P.draft()).begunAt });
    await wkOp(P, 'wkAway', 300);
    await at(P, '10:30');
    await P.tap('#view [data-act="wkResume"]', 300);
    const m1 = await meta(P);
    ok(/^Not started/.test(m1), 'L-35: resumed half an hour later, still "Not started" until a set is ticked', m1);
    await at(P, '10:31');
    await P.tap(tick(0, 0));
    const m2 = await meta(P);
    ok(/^Started 10:31 AM · ~\d+\smin left$/.test(m2), 'L-35: the first set ticked starts it: "Started 10:31 AM"', m2);
    await at(P, '11:16');
    for (const [b, s] of [[0, 1], [0, 2], [1, 0], [1, 1]]) await P.tap(tick(b, s));
    await P.tap('#view [data-act="finish"]', 400);
    const fm = await P.modal(); if (asks(fm)) await mOk(P);
    await wait(300);
    const s = await P.ev(() => window.__ironlog.state.sessions.find(x => x.id !== 'last') || null);
    ok(s && s.durMin === 45, 'L-35: saved with the minutes from its first set to Finish (45), not from when it was opened (76)', s && s.durMin);
    ok(s && (await hm(s.t)(P)) === '10:31', 'L-35: and saved as begun at 10:31, its first set', s && (await hm(s.t)(P)));
    await P.close();

    // A blank session set up ahead: not started either.
    const Q = await lifter({ movable: true });
    await Q.page.click('#tabs [data-tab="today"]'); await wait(120);
    await Q.tap('#view .hero [data-act="startAltOpen"]', 250);
    await Q.tap('#modal [data-go="startFree"]', 300);
    if (await Q.ev(() => !!window.__ironlog.ui.modal)) await Q.ev(() => window.__ironlog.ACT.mClose());
    await wait(150);
    const q0 = await meta(Q), qd = await Q.draft();
    ok(qd && qd.free && /Not started/.test(q0) && !qd.begunAt, 'L-35: a blank session opened reads "Not started" too', { meta: q0, free: qd && qd.free, begunAt: qd && qd.begunAt });
    await Q.close();

    // Cardio before lifting: a row added starts nothing; its minutes logged at 10:20 start the clock there.
    const C = await lifter({ movable: true });
    await start(C);
    // 3.0: "+ Cardio" stands on the workout itself, under the lifts; before a set is done it adds cardio before lifting.
    await C.tap('#view [data-act="cDraftAdd"][data-when="pre"]', 250);
    ok(!(await C.draft()).begunAt, 'L-35: "+ Before lifting" alone starts nothing', (await C.draft()).begunAt);
    await at(C, '10:20');
    await C.page.fill('#view input[data-cf="min"][data-c="0"]', '10'); await wait(600);
    const cd = await C.ev(() => JSON.parse(__stored()).draft);
    ok(cd && cd.cardio[0].min === 10 && (await hm(cd.begunAt)(C)) === '10:20', 'L-35: its minutes logged start the clock then (10:20), and it is saved', cd && { min: cd.cardio[0] && cd.cardio[0].min, started: await hm(cd.begunAt)(C) });
    await C.close();

    // The review of 2.52 (REV13-2): a lifter who types reps and does not tick, Finish marking the rows done. The first
    // reps entered begin the workout, so it is timed from them, not left untimed.
    const E = await lifter({ settings: { autoDone: false }, movable: true });
    await start(E);
    await at(E, '10:05');
    await E.page.fill(field('r', 0, 0), '8'); await wait(500);
    const e1 = await meta(E);
    ok(/^Started 10:05 AM/.test(e1), 'L-35: reps entered on a set, not ticked, start it too: "Started 10:05 AM" (REV13-2)', e1);
    await at(E, '10:50');
    for (const [b, k, r] of [[0, 1, '8'], [0, 2, '7'], [1, 0, '12'], [1, 1, '12']]) await E.page.fill(field('r', b, k), r);
    await wait(500);
    await E.tap('#view [data-act="finish"]', 300);
    let em = await E.modal();
    ok(em && em.kind === 'finish' && em.text.includes('0 of 5 sets done') && em.text.includes('3 sets filled in but not marked done') && em.text.includes('2 sets filled in but not marked done') && em.buttons.includes('Save 5 Sets'), 'L-35: (setup) Complete Workout asks about the rows with reps and no tick', em && em.text);
    await mOk(E);
    while (await E.modal()) { const mm = await E.modal(); if (asks(mm)) await mOk(E); else { await E.ev(() => window.__ironlog.ACT.mClose()); await wait(150); } }
    const es = await E.ev(() => window.__ironlog.state.sessions.find(x => x.id !== 'last') || null);
    ok(es && es.durMin === 45 && (await hm(es.t)(E)) === '10:05', 'L-35: saved with 45 minutes, from the first reps entered (10:05) to Finish (10:50) (REV13-2: untimed)', es && { durMin: es.durMin, began: await hm(es.t)(E) });
    await E.close();

    // REV13-4: a set ticked by mistake while setting up, and unticked: nothing has begun, so it is not started again.
    const U = await lifter({ settings: { autoDone: false }, movable: true });
    await start(U);
    await at(U, '10:01');
    await U.tap(tick(0, 0)); await U.tap(tick(0, 0));
    const u1 = await meta(U);
    ok(/^Not started/.test(u1) && !(await U.draft()).begunAt, 'L-35: a tick taken back, with nothing else entered, leaves it "Not started" (REV13-4)', u1);
    await at(U, '10:31');
    await U.tap(tick(0, 0));
    await at(U, '11:16');
    for (const [b, k] of [[0, 1], [0, 2], [1, 0], [1, 1]]) await U.tap(tick(b, k));
    await U.tap('#view [data-act="finish"]', 400);
    const um = await U.modal(); if (asks(um)) await mOk(U);
    await wait(300);
    const us = await U.ev(() => window.__ironlog.state.sessions.find(x => x.id !== 'last') || null);
    ok(us && us.durMin === 45 && (await hm(us.t)(U)) === '10:31', 'L-35: and timed from the set that began it (10:31 to 11:16, 45 minutes), not the tick taken back (REV13-4: 75)', us && { durMin: us.durMin, began: await hm(us.t)(U) });
    await U.close();

    // REV13-3: opened before midnight, first set after it: a workout of the day it began (NEW-132's rule, below),
    // timed from its first set.
    const N = await lifter({ settings: { autoDone: false }, movable: true, day: '2026-11-10' });
    await N.ev(() => window.__setClock('2026-11-10T23:50:00'));
    await start(N);
    await N.ev(() => window.__setClock('2026-11-11T00:05:00'));
    await N.tap(tick(0, 0));
    await N.ev(() => window.__setClock('2026-11-11T00:50:00'));
    for (const [b, k] of [[0, 1], [0, 2], [1, 0], [1, 1]]) await N.tap(tick(b, k));
    await N.tap('#view [data-act="finish"]', 400);
    const nm = await N.modal(); if (asks(nm)) await mOk(N);
    await wait(300);
    const ns = await N.ev(() => window.__ironlog.state.sessions.find(x => x.id !== 'last') || null);
    ok(ns && ns.date === '2026-11-11' && ns.durMin === 45, 'L-35: opened at 23:50, first set at 0:05, Finish at 0:50: saved on the day it began, with 45 minutes (REV13-3: untimed)', ns && { date: ns.date, durMin: ns.durMin });
    await N.close();

    // NEW-132: set up the evening before (21:00, Save and leave), lifted the next morning. Its first set makes it that
    // day's workout: the date field moves to it, and it is saved there, timed from its first set.
    const V = await lifter({ settings: { autoDone: false }, movable: true, day: '2026-11-10' });
    await V.ev(() => window.__setClock('2026-11-10T21:00:00'));
    await start(V);
    await wkOp(V, 'wkAway', 300);
    await V.ev(() => { window.__setClock('2026-11-11T10:30:00'); const L = window.__ironlog; L.render(); });
    await V.tap('#view [data-act="wkResume"]', 300);
    const vd0 = (await V.draft()).date;
    await V.ev(() => window.__setClock('2026-11-11T10:31:00'));
    await V.tap(tick(0, 0));
    const vd1 = (await V.draft()).date;
    ok(vd0 === '2026-11-10' && vd1 === '2026-11-11', 'L-35: set up the evening before, its first set the next morning moves it to that day (NEW-132)', { before: vd0, after: vd1 });
    await V.ev(() => window.__setClock('2026-11-11T11:16:00'));
    for (const [b, k] of [[0, 1], [0, 2], [1, 0], [1, 1]]) await V.tap(tick(b, k));
    await V.tap('#view [data-act="finish"]', 400);
    const vm = await V.modal(); if (asks(vm)) await mOk(V);
    await wait(300);
    const vs = await V.ev(() => window.__ironlog.state.sessions.find(x => x.id !== 'last') || null);
    ok(vs && vs.date === '2026-11-11' && vs.durMin === 45, 'L-35: and it is saved on that day with 45 minutes, its first set to Finish (NEW-132: saved under the evening before, untimed)', vs && { date: vs.date, durMin: vs.durMin });
    await V.close();

    // A date set by hand stays: opened today, its date set to yesterday to log it there, then a set ticked.
    const H = await lifter({ settings: { autoDone: false }, movable: true });
    await start(H);
    await H.tap('#view [data-act="wkMenu"]', 250);
    await H.page.fill('#modal input[data-bind="draftDate"]', '2026-11-10'); await H.page.dispatchEvent('#modal input[data-bind="draftDate"]', 'change'); await wait(300);
    await H.ev(() => { const L = window.__ironlog; if (L.ui.modal && L.ui.modal.kind === 'wkmenu') L.ACT.mClose(); }); await wait(150);
    await at(H, '10:31');
    await H.tap(tick(0, 0));
    const hd = await H.ev(() => window.__ironlog.state.draft.date);
    ok(hd === '2026-11-10', 'L-35: a date set by hand stays when the first set is ticked (NEW-132)', hd);
    await H.close();
  }

  /* ---------- L-36: a ticked set keeps what the app asked of it (391) ---------- */
  if (run('L-36')) {
    /* V, 2026-11-05 and 2026-11-12: kept beside what was done, for an engine that later learns how a lifter answers
       what is asked, and shown only when asked for (a setting, off). Asked of each working set: the exercise's
       suggested load and the row's grey reps. A load typed over it is kept as typed, beside what was asked. */
    const P = await lifter({ settings: { autoDone: false } });
    await start(P);
    const sw = (await P.draft()).ex[0].sw;
    await P.tap(tick(0, 0));
    await P.page.fill(field('w', 0, 1), '190'); await P.page.fill(field('r', 0, 1), '8'); await P.tap(tick(0, 1));
    await P.tap(tick(0, 2));
    const d = await P.draft();
    const sg = d.ex[0].sets.map(x => x.sg || null);
    ok(sw != null && Math.abs(sw - 185 * LB) < 1e-6 && JSON.stringify(sg) === JSON.stringify([[sw, 8], [sw, 8], [sw, 7]]), 'L-36: each set ticked keeps what was asked of it: the suggested 185 and the grey reps 8, 8 and 7', { sw, sg });
    ok(Math.abs(d.ex[0].sets[1].w - 190 * LB) < 1e-6, 'L-36: a load typed over the asked one is kept as typed, beside it', d.ex[0].sets[1].w);
    await P.tap('#view [data-act="finish"]', 400);
    while (await P.modal()) { const mm = await P.modal(); if (asks(mm)) await mOk(P); else { await P.ev(() => window.__ironlog.ACT.mClose()); await wait(150); } }
    const saved = await P.ev(() => window.__ironlog.state.sessions.find(x => x.id !== 'last'));
    const bench = saved && saved.ex.find(b => b.exId === 'bench');
    ok(bench && JSON.stringify(bench.sets.map(x => x.sg || null)) === JSON.stringify([[sw, 8], [sw, 8], [sw, 7]]) && bench.sets.every(x => Object.keys(x).filter(k => k !== 'u').pop() === 'sg' && (x.u === undefined || Object.keys(x).pop() === 'u')), 'L-36: Finish saves it with each set, last among its fields but its load\'s unit, which goes last (2.73)', bench && bench.sets);
    // History: not shown until asked for in Settings.
    await P.tap('#tabs [data-tab="history"]', 200); await P.tap(`#view [data-act="histToggle"][data-id="${saved.id}"]`, 200);
    let h = await P.ev(() => document.getElementById('view').innerText.replace(/\s+/g, ' '));
    ok(!/Asked:/.test(h), 'L-36: History does not show it by default', h.slice(0, 200));
    await setSwitch(P, 'workout', 'askedShow');
    ok(await P.ev(() => window.__ironlog.state.settings.askedShow === true), 'L-36: Settings turns it on');
    // Settings' page left by its tab (3.0: a page inside a tab stays until Back or another tab is tapped).
    h = await P.ev(id => { const L = window.__ironlog; L.ui.pages = []; L.ui.tab = 'history'; L.ui.histOpen = id; L.render(); return document.getElementById('view').innerText.replace(/\s+/g, ' '); }, saved.id);
    ok(/Target: 185×8, 185×8, 185×7/.test(h), 'L-36: then History lists what was asked under what was done: "Target: 185×8, 185×8, 185×7"', (h.match(/Barbell Bench Press[^]*?Target:[^.]*/) || [h.slice(0, 300)])[0]);
    // An edit from History keeps what was asked when the set was first ticked, whatever it asks now.
    await P.tap(`#view [data-act="histEdit"][data-id="${saved.id}"]`, 300);
    await P.tap(tick(0, 2)); await P.page.fill(field('r', 0, 2), '9'); await P.tap(tick(0, 2));
    await P.tap('#view [data-act="finish"]', 300);
    while (await P.modal()) { const mm = await P.modal(); if (asks(mm)) await mOk(P); else { await P.ev(() => window.__ironlog.ACT.mClose()); await wait(150); } }
    const ed = await P.ev(id => window.__ironlog.state.sessions.find(x => x.id === id).ex.find(b => b.exId === 'bench').sets.map(x => [x.r, x.sg || null]), saved.id);
    ok(ed[2][0] === 9 && JSON.stringify(ed.map(x => x[1])) === JSON.stringify([[sw, 8], [sw, 8], [sw, 7]]), 'L-36: an edit keeps what was asked when each set was first ticked', ed);
    await P.close();
    // A workout typed in afterwards was not done to what was asked: it keeps none.
    const Q = await lifter({ settings: { autoDone: false } });
    await start(Q);
    await Q.ev(() => { const L = window.__ironlog; L.state.draft.past = true; L.render(); });
    await Q.tap(tick(0, 0));
    const qd = await Q.draft();
    ok(qd.ex[0].sets[0].done && !qd.ex[0].sets[0].sg, 'L-36: a set ticked in a workout typed in afterwards keeps nothing asked', qd.ex[0].sets[0]);
    await Q.close();
    // Sets typed in the lift's quick entry ("185x8, 8, 7") are ticked by the app, each keeping what was asked of it as a
    // set ticked by its button does (REV15-7: they kept nothing).
    const R = await lifter({ settings: { autoDone: false } });
    await start(R);
    const rsw = (await R.draft()).ex[0].sw;
    await R.ev(() => window.__ironlog.ACT.bQuick({ dataset: { b: '0' } })); await wait(250);
    await R.page.fill('#qTxt', '185x8, 8, 7'); await R.tap('#modal [data-act="qFill"]', 400);
    const rd = (await R.draft()).ex[0].sets.filter(x => x.done).map(x => x.sg || null);
    ok(rd.length === 3 && JSON.stringify(rd) === JSON.stringify([[rsw, 8], [rsw, 8], [rsw, 7]]), 'L-36: sets typed in quick entry keep what was asked of each, as sets ticked by their button do (REV15-7)', rd);
    await R.close();
  }

  /* ---------- L-57: one Undo rule (2.93, item 132) ---------- */
  // Every action that deletes, discards or changes many things offers Undo, and Undo takes back exactly that action
  // (docs/RULES.md U; the exceptions are listed there). Each of these offered none on 2.92.
  if (run('L-57')) {
    const undoShown = P => P.ev(() => { const t = document.getElementById('toast'); return !!(t && !t.hidden && t.querySelector('[data-act="undo"]')); });
    const undo = P => P.tap('#toast [data-act="undo"]', 300);
    const P = await lifter({ settings: { autoDone: false } });
    await start(P);
    // "Same as Last Time" (3.0; "Copy Last" on each lift in 2.98): every set left is put on last time's at once. Undo
    // takes that back: no lift is on last time's sets, nothing is typed, and the Workout menu offers the row again.
    const sameRow = async () => { await P.tap('#view [data-act="wkMenu"]', 250); const on = await P.ev(() => !!document.querySelector('#modal [data-op="wkSame"]')); await shut(P); return on; };
    await wkOp(P, 'wkSame');
    const on1 = (await P.draft()).ex.map(b => !!b.same), f1 = await undoShown(P);
    if (f1) await undo(P);
    const d1 = await P.draft(), r1 = d1.ex[0].sets.map(x => x.r), again = await sameRow();
    ok(f1 && on1.every(Boolean) && !d1.ex.some(b => b.same) && r1.every(r => r == null) && again, 'L-57: "Same as Last Time" offers Undo, and Undo takes it back: no lift is left on last time\'s sets, and the row is offered again', { undo: f1, on1, same: d1.ex.map(b => !!b.same), r: r1, again });
    // Sets typed in the quick entry: filled and ticked at once.
    await P.ev(() => window.__ironlog.ACT.bQuick({ dataset: { b: '0' } })); await wait(250);
    await P.page.fill('#qTxt', '185x8, 8, 7'); await P.tap('#modal [data-act="qFill"]', 400);
    const f2 = await undoShown(P);
    if (f2) await undo(P);
    const s2 = (await P.draft()).ex[0].sets;
    ok(f2 && s2.every(x => !x.done && x.r == null), 'L-57: sets typed in the quick entry, filled and ticked, offer Undo, and Undo leaves the rows as they were', { undo: f2, sets: s2.map(x => [x.r, x.done]) });
    // Discard and Start: a workout is set aside, another is open with a set ticked, and a past workout is started over it.
    const openB = async (Q, b) => { const sel = `#view [data-act="bOpen"][data-b="${b}"]`; if (await Q.page.$(sel)) await Q.tap(sel, 250); };
    await openB(P, 0);
    await P.tap(tick(0, 0));
    await P.ev(() => { const L = window.__ironlog; L.openModal({ kind: 'past', date: '2026-11-10' }); }); await wait(150);
    await P.ev(() => window.__ironlog.ACT.pastGo({ dataset: { day: '0' } })); await wait(300);
    const parked = await P.ev(() => !!localStorage.getItem(window.__ironlog.KEY + '.parked'));
    await openB(P, 0);
    await P.tap(tick(0, 0));
    const pastId = (await P.draft()).id;
    await P.ev(() => { const L = window.__ironlog; L.openModal({ kind: 'past', date: '2026-11-10' }); }); await wait(150);
    await P.ev(() => window.__ironlog.ACT.pastGo({ dataset: { day: '1' } })); await wait(250);
    const q = await P.modal();
    if (asks(q)) await mOk(P);
    const f3 = await undoShown(P);
    if (f3) await undo(P);
    const t3 = await P.toasts();
    ok(parked && q && q.title === 'Discard the Workout in Progress?' && f3 && t3.some(t => /^Complete or discard your open workout first, then Undo\.$/.test(t)), 'L-57: Discard and Start over a workout with a set ticked offers Undo; with the new one open, Undo says to complete or discard it first and keeps the step', { parked, q: q && q.title, undo: f3, t: t3.slice(-3) });
    // The new workout discarded, the one set aside comes back in its place, so the one discarded waits its turn; once
    // that one is discarded too, Undo brings back the workout discarded by Discard and Start, its set ticked.
    await P.ev(() => window.__ironlog.ACT.discard());
    if ((await P.modal())) await mOk(P);
    await P.ev(() => { const L = window.__ironlog; if (L.state.draft) { L.state.draft = null; L.saveNow(); L.render(); } }); await wait(200);
    await P.ev(() => window.__ironlog.ACT.undo()); await wait(300);
    const back = await P.draft();
    ok(back && back.id === pastId && back.ex[0].sets[0].done, 'L-57: Undo then brings back the workout Discard and Start discarded, its set ticked', back && { id: back.id, pastId });
    await P.close();
    // A cardio entry deleted from History: Undo brings it back, and it is no longer in Recently Deleted.
    const C = await lifter({ settings: { autoDone: false } });
    await C.ev(() => { const L = window.__ironlog; L.state.cardio.push({ id: 'cu1', date: '2026-11-10', kind: 'run', min: 20 }); L.saveNow(); L.invalidate(); L.ui.tab = 'history'; L.render(); }); await wait(200);
    // 3.0: a cardio entry is a card of History's list like a workout's; its "Delete" is in the card, opened by a tap.
    await C.tap('#view [data-act="histToggle"][data-id="cu1"]', 200);
    ok(await C.ev(() => !!document.querySelector('#view [data-act="cardioDel"][data-id="cu1"]')), 'L-57: (History draws the cardio entry with its delete button)');
    await C.tap('#view [data-act="cardioDel"][data-id="cu1"]', 250);
    if ((await C.modal())) await mOk(C);
    const f4 = await undoShown(C);
    if (f4) await undo(C);
    const c4 = await C.ev(() => { const L = window.__ironlog; return { cardio: L.state.cardio.some(x => x.id === 'cu1'), trash: L.state.trash.some(x => x.id === 'cu1') }; });
    ok(f4 && c4.cardio && !c4.trash, 'L-57: a cardio entry deleted from History offers Undo, and Undo brings it back out of Recently Deleted', { undo: f4, ...c4 });
    // Demo data loaded: eight weeks of sessions added at once; Undo takes them all away.
    const n5 = await C.ev(() => window.__ironlog.state.sessions.length);
    await C.ev(() => window.__ironlog.ACT.demoLoad()); await wait(150);
    if ((await C.modal())) await mOk(C);
    const added = await C.ev(() => window.__ironlog.state.sessions.filter(x => x.demo).length);
    const f5 = await undoShown(C);
    if (f5) await undo(C);
    const after5 = await C.ev(() => ({ n: window.__ironlog.state.sessions.length, demo: window.__ironlog.state.sessions.filter(x => x.demo).length }));
    ok(added > 0 && f5 && after5.demo === 0 && after5.n === n5, 'L-57: demo data loaded offers Undo, and Undo takes every demo session away, the log as it was', { added, undo: f5, ...after5, before: n5 });
    await C.close();
  }

  /* ---------- L-58: a workout's time runs from its first set to its last (2.93, items 12 and 14) ---------- */
  // Finish tapped late, after the app was closed and opened again, adds nothing: the minutes end at the last set ticked.
  if (run('L-58')) {
    const at = (P, time) => P.ev(t => { window.__setClock(t); }, DAY + 'T' + time + ':00');
    const P = await lifter({ settings: { autoDone: false }, movable: true });
    await start(P);
    await at(P, '10:31'); await P.tap(tick(0, 0));
    await at(P, '10:50'); await P.tap(tick(0, 1));
    await at(P, '11:16'); for (const [b, k] of [[0, 2], [1, 0], [1, 1]]) await P.tap(tick(b, k));
    // Something else changed after the last set (a note), then the app closed and opened again at 11:41.
    await at(P, '11:30'); await P.ev(() => { const L = window.__ironlog; L.act(() => { L.state.draft.notes = 'felt good'; }, { inProgress: true }); });
    await P.page.reload(); await P.page.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.chart); await wait(300);
    await at(P, '11:41');
    await P.tap('#view [data-act="finish"]', 400);
    const fm = await P.modal(); if (asks(fm)) await mOk(P);
    await wait(300);
    const s = await P.ev(() => window.__ironlog.state.sessions.find(x => x.id !== 'last') || null);
    ok(s && s.durMin === 45, 'L-58: saved with the minutes from its first set (10:31) to its last (11:16), 45; a note after it and Finish 25 minutes later add nothing (70 on 2.92)', s && s.durMin);
    await P.close();
  }

  /* ---------- L-59: a value confirmed once on an exercise is not asked about again in that workout (2.93, item 28) ---------- */
  if (run('L-59')) {
    const P = await lifter({ settings: { autoDone: false } });
    await start(P);
    // Reps far past the range and anything logged: 45 asked about on the first set, confirmed, then not on the next.
    await P.page.fill(field('r', 0, 0), '45'); await P.tap(tick(0, 0));
    const q1 = await P.modal();
    if (asks(q1)) await mOk(P);
    await P.page.fill(field('r', 0, 1), '45'); await P.tap(tick(0, 1));
    const q2 = await P.modal();
    const r2 = (await P.draft()).ex[0].sets.map(x => [x.r, !!x.done]);
    ok(q1 && /45 reps is way past/.test(q1.text) && !q2 && r2[1][0] === 45 && r2[1][1], 'L-59: 45 reps asked about once and logged; 45 reps on the next set of the exercise is ticked with no question', { q1: q1 && q1.text, q2: q2 && q2.text, r2 });
    if (q2) await P.tap('#modal [data-act="mCancel"]', 200);
    // And 48 after the 45: a set as high as the one confirmed is no slip, a few reps more or fewer; one past twice it still is.
    await P.page.fill(field('r', 0, 2), '48'); await P.tap(tick(0, 2));
    const q3 = await P.modal(), d3 = (await P.draft()).ex[0].sets[2];
    if (q3) await P.tap('#modal [data-act="mAlt"]', 200);
    await P.page.fill(field('r', 0, 2), '100'); if (!d3.done) await P.tap(tick(0, 2)); else await P.page.press(field('r', 0, 2), 'Tab'); await wait(200);
    const q4 = await P.modal();
    ok(!q3 && d3.done && d3.r === 48 && q4 && /100 reps is way past/.test(q4.text), 'L-59: 48 reps after the 45 confirmed is ticked with no question; 100 is asked about', { q3: q3 && q3.text, d3: [d3.r, d3.done], q4: q4 && q4.text });
    if (q4) await P.tap('#modal [data-act="mAlt"]', 200);
    await P.close();
    // 0 reps at a weight well under today's: logged as missed once, then not asked on the next such set.
    const Q = await lifter({ settings: { autoDone: false } });
    await start(Q);
    await Q.tap(tick(0, 0));
    await Q.page.fill(field('w', 0, 1), '95'); await Q.page.fill(field('r', 0, 1), '0'); await Q.tap(tick(0, 1));
    const z1 = await Q.modal();
    if (asks(z1)) await mOk(Q);
    await Q.page.fill(field('w', 0, 2), '95'); await Q.page.fill(field('r', 0, 2), '0'); await Q.tap(tick(0, 2));
    const z2 = await Q.modal();
    const zs = (await Q.draft()).ex[0].sets.map(x => [x.w != null ? Math.round(x.w / 0.45359237) : null, x.r, !!x.done]);
    ok(z1 && /0 reps\? That's much lighter than your other sets today\./.test(z1.text) && !z2 && zs[2][1] === 0 && zs[2][2], 'L-59: 0 reps at a light weight logged as missed once; the next such set of the exercise is ticked with no question', { z1: z1 && z1.text, z2: z2 && z2.text, zs });
    await Q.close();
    // A load far off: confirmed once, not asked on the next set at it (a guard: so since 2.36).
    const R = await lifter({ settings: { autoDone: false } });
    await start(R);
    await R.page.fill(field('w', 0, 0), '400'); await R.tap(tick(0, 0));
    const l1 = await R.modal();
    if (asks(l1)) await mOk(R);
    await R.page.fill(field('w', 0, 1), '400'); await R.tap(tick(0, 1));
    const l2 = await R.modal();
    ok(l1 && l1.kind === 'confirm' && !l2 && (await R.draft()).ex[0].sets[1].done, 'L-59: a load far off asked about once; the next set at it is ticked with no question', { l1: l1 && l1.text, l2: l2 && l2.text });
    await R.close();
  }

  /* ---------- L-60: RIR on and left blank on nearly every set: told once it can be turned off (2.94, items 2 and 58) ---------- */
  if (run('L-60')) {
    // A lifter past the first recap's line, with RIR on, whose two earlier workouts and this one left it blank.
    const blank = `S => { for (const d of ['2026-11-08', '2026-11-09']) S.sessions.push({ id: 'b' + d, date: d, dayIdx: 0, dayId: 'A', dayName: 'Push', routineId: 'R1', notes: '', ex: [{ exId: 'bench', rr: [6, 10], ps: 3, sets: [8, 8, 7].map(r => ({ w: 185 * 0.45359237, r, rir: null, done: true })) }] }); }`;
    const P = await lifter({ settings: { autoDone: false }, seed: blank });
    await P.ev(() => localStorage.setItem(window.__ironlog.KEY + '.rirTip', '1'));
    const fin = async X => { await start(X); for (const [b, n] of [[0, 3], [1, 2]]) for (let k = 0; k < n; k++) await X.tap(tick(b, k), 150); await X.tap('#view [data-act="finish"]', 400); };
    const tipOf = X => X.ev(() => { const t = document.getElementById('rirTip'), b = document.querySelector('#modal [data-act="rirSwitch"]'); return { tip: t ? t.textContent.replace(/\s+/g, ' ').trim() : null, btn: b ? b.textContent.trim() : null, v: b ? b.dataset.v : null }; });
    await fin(P);
    const t1 = await tipOf(P);
    ok(t1.tip === 'You leave Reps in Reserve blank on nearly every set. Turn it off if you\'d rather not rate them.' && t1.btn === 'Turn Off' && t1.v === 'off', 'L-60: RIR on and blank on nearly every set of the last 3 workouts: the recap says so once, with Turn Off', t1);
    await P.ev(() => window.__ironlog.ACT.mClose()); await wait(150);
    await fin(P);
    const t2 = await tipOf(P);
    ok(t2.tip === null, 'L-60: said once: the next recap says nothing of it', t2);
    await P.close();
    // A guard: a lifter who rates his sets is not told.
    const Q = await lifter({ settings: { autoDone: false } });
    await Q.ev(() => localStorage.setItem(window.__ironlog.KEY + '.rirTip', '1'));
    await start(Q);
    for (const [b, n] of [[0, 3], [1, 2]]) for (let k = 0; k < n; k++) { await Q.ev(([b, k]) => { const L = window.__ironlog; L.act(() => { L.state.draft.ex[b].sets[k].rir = 2; }, { inProgress: true }); L.render(); }, [b, k]); await Q.tap(tick(b, k), 150); }
    await Q.tap('#view [data-act="finish"]', 400);
    ok((await tipOf(Q)).tip === null, 'L-60: a lifter who rates his sets is not told (a guard)', await tipOf(Q));
    await Q.close();
  }

  /* ---------- L-37: the live line against the target says a previous best only when it reads differently ---------- */
  if (run('L-37')) {
    /* A set heavier than the target beats it by its estimate, from its weight and reps alone (Brzycki's, to 10 reps; the
       rating changes neither side); the best before it is said beside it only when it shows as another number, as the recap
       and the PR message say it. In kg, estimates show to the half kilo: 100 x 10 is 133.33 kg, 133.5 shown; 107.5 x 8 is
       133.45, also 133.5 shown, so "previous best 133.5" beside it would read as no gain. 110 x 8 is 136.55, past it. */
    const e1 = (w, r) => (w * 36) / (37 - r);
    const half = v => String(Math.round(v * 2) / 2);
    for (const [w, r, says] of [
      [107.5, 8, 'Target beaten: 107.5×8'],
      [110, 8, 'Target beaten: 110×8']
    ]) {
      const P = await lifter({ items: [['bench', 3, 6, 10, REST_BENCH]], settings: { unit: 'kg', autoDone: false },
        seed: (S) => { S.sessions = [{ id: 'last', date: '2026-11-07', dayIdx: 0, dayId: 'A', dayName: 'Push', routineId: 'R1', notes: '', ex: [{ exId: 'bench', rr: [6, 10], ps: 3, sets: [10, 10, 10].map(r => ({ w: 100, r, rir: 2, done: true })) }] }]; } });
      await start(P);
      for (const [f, v] of [['w', w], ['r', r]]) { await P.page.click(field(f, 0, 0)); await P.page.fill(field(f, 0, 0), ''); await P.page.keyboard.type(String(v)); }
      await P.ev(() => { const a = document.activeElement; if (a && a.blur) a.blur(); }); await wait(80);
      await P.tap(btn('rirOpen', 0, 0), 100); await P.tap('#view [data-act="rirPick"][data-b="0"][data-s="0"][data-v="2"]', 100);
      await P.tap(tick(0, 0), 200);
      if (await P.modal()) await mOk(P);
      // 3.0: the strip over the sets is the live line. Its first cell says "Beaten" over the set that did it, with no
      // estimate, so no best before it is said there (tests/r64.js, part 1, holds when the PR message and the recap say one).
      const line = await P.ev(() => { const c = document.querySelector('#strip-0 > div'), l = c && c.querySelector('.l'), v = c && c.querySelector('.v'); return c ? `${[...l.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim()}: ${v.innerText.trim()}` : ''; });
      ok(half(e1(107.5, 8)) === half(e1(100, 10)) && line.endsWith(asDrawn(says)), `L-37: in kg after 100 x 10 x 3, ${w} x ${r} at 2 in reserve reads "${says}"`, line);
      await P.close();
    }
  }

  /* ---------- L-39: the unit switched on a lift already started, or in an edit: only the words change ---------- */
  if (run('L-39')) {
    /* Minus and plus on a lift switched to the other unit with a set done in the first: the next set's load is a load
       typed in lb, which no kg load is, so the steps land on loads that exist in kg (NEW-160). 185 lb done, the bench
       in kg: plus on set 2 is 85 kg, the nearest load a 5 kg step makes from the bar (P-39), then 90; minus twice from
       there, 85 and 80; never 88.9 or 93.9, which no plates make. A drop set under it is 60 kg (whole steps down from
       85 to the first at or under 75% of 83.9), never 58.9. */
    const P = await lifter();
    await start(P);
    await P.tap(btn('sDone', 0, 0), 250);
    await toUnit(P, 0, 'kg');
    await P.ev(() => { const t = document.getElementById('toast'); if (t) t.hidden = true; });
    const step = d => P.tap(`#view [data-act="sStep"][data-b="0"][data-sf="w"][data-d="${d}"]`, 200);
    const set2 = () => P.ev(() => { const s = window.__ironlog.state.draft.ex[0].sets[1]; return { w: s.w == null ? null : Math.round(s.w * 1000) / 1000, shown: document.querySelector('#view input[data-f="w"][data-b="0"][data-s="1"]').value }; });
    const got = [];
    await step('1'); got.push(await set2()); await step('1'); got.push(await set2()); await step('-1'); await step('-1'); got.push(await set2());
    ok(JSON.stringify(got.map(x => x.w)) === '[85,90,80]' && got.every(x => String(x.w) === x.shown), 'L-39: plus and minus after 185 lb done and the bench switched to kg land on kg loads: 85, 90, then 80, as shown (NEW-160)', got);
    await P.tap('#view [data-act="bMenu"][data-b="0"]', 200); await P.tap('#modal [data-act="bMenuDo"][data-op="dropAdd"]', 300);
    const drop = await P.ev(() => window.__ironlog.state.draft.ex[0].sets.filter(s => s.drop).map(s => Math.round(s.w * 1000) / 1000));
    ok(JSON.stringify(drop) === '[60]', 'L-39: a drop set under 185 lb, the bench in kg: 60 kg, on the bar\'s 5 kg steps (NEW-160)', drop);
    /* A set's load in hand is counted from the nearest load; a Lighter day's target is the rule's load put on kg's loads once
       (P-45, NEW-163): 90% of 83.9 kg is 75.5, so 75 kg. */
    const lt = await P.ev(() => { const g = window.__ironlog.suggest('bench', { sets: 3, repMin: 6, repMax: 10, rir: 2, rest: 120 }, { light: true }); return g.w == null ? null : Math.round(g.w * 1000) / 1000; });
    ok(lt === 75, 'L-39: a Lighter Day\'s target from 185 lb, the bench in kg, is 75 kg, the heaviest kg load at or under 90% (P-45; 72.5 on 2.68)', lt);
    await P.close();
  }
  if (run('L-39')) {
    /* A lift with a set done keeps what it started with when its unit is tapped, as for a change of the app's unit:
       the target is worded in kg at the same load, the sets done at it still count, and Finish beats the target
       (REV17-4). The sets are 8, 8 and 8 against last time's 8, 8 and 7: 24 reps where 24 or more are asked, and no PR,
       so the recap, which names a lift once with the most it won (3.0), says "Target beaten" beside it. In an edit of a saved session nothing is read again but the words, so no flag from today reaches the
       past session (REV17-2). */
    const P = await lifter();
    await start(P);
    for (const s of [0, 1]) { await P.page.click(field('r', 0, s)); await P.page.fill(field('r', 0, s), ''); await P.page.keyboard.type('8'); await P.ev(() => { const a = document.activeElement; if (a && a.blur) a.blur(); }); await wait(60); await P.tap(btn('sDone', 0, s), 150); }
    const before = await P.ev(() => { const b = window.__ironlog.state.draft.ex[0]; return { w: b.tgt && b.tgt.w, total: b.tgt && b.tgt.total }; });
    await toUnit(P, 0, 'kg');
    const mid = await P.ev(() => { const b = window.__ironlog.state.draft.ex[0]; const e = document.getElementById('blk-0'); return { w: b.tgt && b.tgt.w, total: b.tgt && b.tgt.total, prog: (e.querySelector('.bprog, .prog') || {}).textContent || e.innerText }; });
    ok(Math.abs(mid.w - before.w) < 1e-9 && mid.total === before.total && !/Nothing logged/.test(mid.prog), 'L-39: kg picked after two sets: the target keeps its load and total, the sets done still count', { before, mid });
    await P.ev(() => { const t = document.getElementById('toast'); if (t) t.hidden = true; });
    await P.page.click(field('r', 0, 2)); await P.page.fill(field('r', 0, 2), ''); await P.page.keyboard.type('8'); await P.ev(() => { const a = document.activeElement; if (a && a.blur) a.blur(); }); await wait(60);
    await P.tap(btn('sDone', 0, 2), 150);
    const finishAll = async X => { await X.tap('#view [data-act="finish"]', 300); let text = ''; for (let k = 0; k < 6; k++) { const m = await X.modal(); if (!m) break; if (asks(m)) await mOk(X); else { if (m.kind === 'recap') text = m.text; await X.ev(() => window.__ironlog.ACT.mClose()); await wait(150); } } return text; };
    const rec = await finishAll(P);
    ok(/(^|\s)Barbell Bench Press Target beaten /.test(rec) && !/ of \d+ exercise targets?/.test(rec), 'L-39: Finish names the bench\'s target beaten, with no count of those missed', rec);
    await P.close();
    // An edit: today chest flagged; the last session opened from History, KG tapped, saved: nothing from today reaches it.
    const E = await lifter();
    const sid = 'last';
    await E.ev(() => { const L = window.__ironlog; L.state.injuries = [{ id: 'i1', m: 'chest', note: '', date: L.today() }]; L.invalidate(); L.saveNow(); L.ui.tab = 'history'; L.render(); }); await wait(150);
    await E.tap('#view [data-act="histToggle"][data-id="last"]', 150); await E.tap('#view [data-act="histEdit"][data-id="last"]', 300);
    const bi = await E.ev(() => window.__ironlog.state.draft.ex.findIndex(b => b.exId === 'bench'));
    await toUnit(E, bi, 'kg');
    await E.ev(() => { const t = document.getElementById('toast'); if (t) t.hidden = true; });
    await finishAll(E);
    const saved = await E.ev(sid => { const s = window.__ironlog.state.sessions.find(x => x.id === sid); const b = s.ex.find(x => x.exId === 'bench'); return { inj: b.inj || null }; }, sid);
    ok(saved.inj === null, 'L-39: in an edit of a saved session, KG tapped and saved: no injury flagged since reaches it (REV17-2)', saved);
    await E.close();
    /* kg picked in an edit while a workout waits set aside: the workout comes back with its bench, not started, in kg on
       kg's loads, as if kg were picked there (85 kg, L-38), never 83.9 kg under a target worded in lb (NEW-152). */
    const W = await lifter();
    await start(W);
    await W.tap('#tabs [data-tab="history"]', 200);
    await W.tap('#view [data-act="histToggle"][data-id="last"]', 150); await W.tap('#view [data-act="histEdit"][data-id="last"]', 300);
    await toUnit(W, await W.ev(() => window.__ironlog.state.draft.ex.findIndex(b => b.exId === 'bench')), 'kg');
    await W.ev(() => { const t = document.getElementById('toast'); if (t) t.hidden = true; });
    await finishAll(W);
    await W.tap('#tabs [data-tab="today"]', 300);
    const back = await W.ev(() => { const e = document.getElementById('blk-0'); return { badge: e.querySelector('[data-act="equipOpen"]').textContent.trim(), grey: [...e.querySelectorAll('input[data-f="w"]')].map(i => i.value || i.placeholder), text: e.innerText.replace(/\s+/g, ' ') }; });
    ok(back.badge === 'kg' && back.grey.length === 3 && back.grey.every(v => v === '85') && /Target, 85\skg/.test(back.text) && !/Target, 185\slb/.test(back.text), 'L-39: kg picked in an edit while a workout waits set aside: the workout comes back with the bench in kg at 85 kg (NEW-152)', back);
    await W.close();
  }

  /* ---------- L-38: a lift's badge says its unit and opens its sheet, where it switches between lb and kg ---------- */
  if (run('L-38')) {
    /* 390's Release B, as V settled it on 2026-11-14: each exercise has a badge under its buttons with its unit and what
       its load column holds ("lb · total"); the column's heading is one word. The badge opens the exercise's sheet: what
       to enter there in full, and the unit its weights are marked in. kg picked there marks its equipment in kg: kept on
       the lift, said with Undo, its target read again in kg, a load already typed converted (225 lb shows as 102.1 kg,
       never read as 225 kg), the other lifts left in lb; Undo puts it back; it is still kg when the app is opened again. */
    const P = await lifter();
    await start(P);
    // The raises, a lift ahead, opened: a lift's badge is on its open card.
    await openLift(P, 1);
    const badges = () => P.ev(() => [...document.querySelectorAll('#view [data-act="equipOpen"]')].map(e => e.textContent.trim()));
    const h0 = await badges();
    await P.page.click(field('w', 0, 0)); await P.page.fill(field('w', 0, 0), ''); await P.page.keyboard.type('225');
    await P.ev(() => { const a = document.activeElement; if (a && a.blur) a.blur(); }); await wait(80);
    await P.tap('#view [data-act="equipOpen"][data-b="0"]', 250);
    const sheet = await P.ev(() => { const m = document.getElementById('modal'); const on = [...m.querySelectorAll('[data-act="liftUnit"]')].map(x => ({ v: x.dataset.v, on: x.getAttribute('aria-pressed') })); return { text: m.innerText, on, tip: !!document.querySelector('#tip:not([hidden])') }; });
    /* 3.0: the badge opens "Weight and Equipment", one sheet for all that the lift's weight goes by, where 2.98 had the
       unit in a sheet of its own and the load step and the heaviest load in two more. It still says what to enter in a
       few words and has the unit, lb picked; a pick keeps the sheet open for what else it holds. */
    ok(sheet.text.replace(/\s+/g, ' ').trim() === 'Weight and Equipment ✕ Barbell Bench Press, on every day it\'s planned. Equipment Total weight, bar included. Barbell Unit lb kg Heaviest Available (lb) Load Step (lb) Load Jump % i Hold the Weight Stays at last time\'s weight on every day you do it. Next step up from 225 lb: 235 lb.' && JSON.stringify(sheet.on) === JSON.stringify([{ v: 'lb', on: 'true' }, { v: 'kg', on: 'false' }]) && !sheet.tip,
      'L-38: the bench\'s badge opens "Weight and Equipment": what to enter in a few words ("Total weight, bar included."), the unit, lb picked, kg to pick, then its equipment, its heaviest load, load step and load jump, and Hold the Weight; no tip', sheet);
    await P.tap('#modal [data-act="liftUnit"][data-v="lb"]', 250);
    const same = await P.ev(() => ({ modal: (window.__ironlog.ui.modal || {}).kind || null, on: [...document.querySelectorAll('#modal [data-act="liftUnit"][aria-pressed="true"]')].map(x => x.dataset.v).join(), unit: window.__ironlog.state.exercises.find(x => x.id === 'bench').unit || null, said: window.__toasts.slice() }));
    ok(same.modal === 'equip' && same.on === 'lb' && same.unit === null && !same.said.length, 'L-38: lb picked again changes nothing and says nothing; the sheet stays, lb picked', same);
    await P.tap('#modal [data-act="mClose"]', 200);
    await toUnit(P, 0, 'kg');
    const after = await P.ev(() => { const L = window.__ironlog; const d = L.state.draft; const e = L.state.exercises.find(x => x.id === 'bench');
      return { unit: e.unit, modal: !!L.ui.modal, w0: d.ex[0].sets[0].w, shown: document.querySelector('#view input[data-f="w"][data-b="0"][data-s="0"]').value, grey: document.querySelector('#view input[data-f="w"][data-b="0"][data-s="1"]').placeholder, hint: d.ex[0].hint || '' }; });
    const t1 = await P.toast();
    ok(JSON.stringify(h0) === JSON.stringify(['lb', 'lb']) && JSON.stringify(await badges()) === JSON.stringify(['kg', 'lb']), 'L-38: the bench\'s badge reads lb, then kg; the raises stay lb', { h0, h1: await badges() });
    ok(after.unit === 'kg' && !after.modal && Math.abs(after.w0 - 225 * LB) < 1e-9 && after.shown === '102.1' && after.grey === '102.1' && /85\skg is the closest in kg to last time's weight. Aim for 24\+ reps over 3 sets at 85\skg/.test(after.hint) && t1 === 'Barbell Bench Press in kg',
      'L-38: kg picked: the sheet closes, kept on the lift; 225 typed shows as 102.1 kg, stored as typed, the rows under it following it; the target read again in kg (185 lb x 8, 8, 7 is 85 kg, aim for 24+, P-40); "Barbell Bench Press in kg", with Undo', { after, t1 });
    await P.tap('#toast [data-act="undo"]', 300);
    const back = await P.ev(() => { const L = window.__ironlog; return { unit: L.state.exercises.find(x => x.id === 'bench').unit || null, shown: document.querySelector('#view input[data-f="w"][data-b="0"][data-s="0"]').value }; });
    ok(back.unit === null && back.shown === '225', 'L-38: Undo puts it back in lb, the load as typed', back);
    await toUnit(P, 0, 'kg');
    await P.page.reload(); await wait(600);
    const kept = await P.ev(() => ({ unit: window.__ironlog.state.exercises.find(x => x.id === 'bench').unit, badge: document.querySelector('#view [data-act="equipOpen"][data-b="0"]').textContent.trim() }));
    ok(kept.unit === 'kg' && kept.badge === 'kg', 'L-38: switched again, it is still kg when the app is opened again', kept);
    await P.close();
    /* What each kind of lift says, and how it sits: the badge names the unit and what the column holds (each, stack,
       added, help); the column's heading is one word, one line at every width; the badge's touch area is 44 px each way
       over no other control, measured by taps, at 390 and 320 px, a tap at the bottom of the buttons above it doing what
       they do. */
    {
      const X = await lifter({ items: [['bench', 3, 6, 10, REST_BENCH], ['dbCurl', 3, 8, 12, REST_RAISE], ['latPulldown', 3, 8, 12, REST_RAISE], ['pullup', 3, 6, 10, REST_BENCH], ['assistPullup', 3, 6, 10, REST_BENCH]] });
      await start(X);
      await openAll(X);
      const seen = {};
      for (const w of [320, 360, 375, 390, 430]) {
        await X.page.setViewportSize({ width: w, height: 844 }); await wait(150);
        seen[w] = await X.ev(() => [...document.querySelectorAll('#view section.block')].map(blk => {
          const h = blk.querySelector('.sg.head .lh'), u = blk.querySelector('[data-act="equipOpen"]');
          /* A piece of the line under the name ("3×6-10", "@2 RIR") found in what the line says, however many texts it is
             drawn from, and read by a Range, whose line boxes all share one top when it is not broken (at the hyphen, say). */
          const walk = document.createTreeWalker(blk.querySelector('.bh-sub p'), NodeFilter.SHOW_TEXT);
          const nodes = []; let n; while ((n = walk.nextNode())) nodes.push(n);
          const oneLine = re => {
            const m = nodes.map(t => t.data).join('').match(re);
            if (!m) return false;
            const R = document.createRange();
            let at = 0;
            for (const t of nodes) {
              const from = m.index - at, to = m.index + m[0].length - at;
              if (from >= 0 && from < t.length) R.setStart(t, from);
              if (to > 0 && to <= t.length) R.setEnd(t, to);
              at += t.length;
            }
            return R.toString() === m[0] && new Set([...R.getClientRects()].filter(r => r.width > 0).map(r => Math.round(r.top))).size === 1;
          };
          // 3.0 writes the plan with a space each side of its ×: "3 × 6-10".
          const rangeOne = oneLine(/\d+\s×\s\d+(-\d+)?/), effOne = oneLine(/@\S+\s\S+/);
          return { head: h.innerText.trim().toUpperCase(), one: h.getClientRects().length === 1 && h.getBoundingClientRect().height < 20, badge: u.textContent.trim(), badgeOne: u.getBoundingClientRect().height < 40, rangeOne, effOne };
        }));
      }
      const want = [['TOTAL', 'lb'], ['EACH', 'lb'], ['STACK', 'lb'], ['ADDED', 'lb'], ['ASSIST', 'lb']];
      ok(Object.values(seen).every(bs => bs.length === 5 && bs.every((x, i) => x.one && x.badgeOne && x.head === want[i][0] && x.badge === want[i][1])),
        'L-38: at 320, 360, 375, 390 and 430 px every load heading is one word on one line saying what the number is (Total, Each, Stack, Added, Assist), and every badge is the unit alone, lb', seen);
      ok(Object.values(seen).every(bs => bs.every(x => x.rangeOne && x.effOne)), 'L-38: at every width from 320 to 430 px the plan\'s sets and range under each name ("3×6-10") and its effort ("@2 RIR") each stay on one line, never broken at the hyphen or the space (NEW-159)', seen);
      await X.page.setViewportSize({ width: 390, height: 844 }); await wait(150);
      const said = [];
      for (let b = 0; b < 5; b++) {
        await X.tap(`#view [data-act="equipOpen"][data-b="${b}"]`, 250);
        said.push(await X.ev(() => document.getElementById('modal').innerText.replace(/\s+/g, ' ').trim()));
        await X.ev(() => window.__ironlog.ACT.mClose()); await wait(120);
      }
      /* 3.0: "Weight and Equipment", the same sheet on every lift: the lift, what it is done on with what to enter in a
         few words, the unit, on a machine lift whether the machine is a stack or plates (L-48, 2.80), then the heaviest
         load (none on an assisted lift, where it changes nothing: NEW-563), the load step and the load jump, and Hold the Weight; on the lift whose set has a load, the next step up. */
      const words = [['Barbell Bench Press', 'Equipment Total weight, bar included. Barbell'], ['DB Curl', 'Equipment Weight of one dumbbell. Dumbbell'], ['Lat Pulldown', 'Machine Weight on the stack. Cable'], ['Pull-Up', 'Equipment Weight you add. 0 for bodyweight. Bodyweight'], ['Assisted Pull-Up (Machine)', 'Machine Assistance on the machine. Machine']]
        .map(([name, on], i) => `Weight and Equipment ✕ ${name}, on every day it's planned. ${on} Unit lb kg${i === 2 ? ' Loaded With Stack Plates' : ''}${i > 3 ? '' : ` Heaviest ${i > 2 ? 'Added' : 'Available'} (lb)`} Load Step (lb) Load Jump % i Hold the Weight Stays at last time's weight on every day you do it.${i ? '' : ' Next step up from 185 lb: 195 lb.'}`);
      ok(said.every((t, i) => t === words[i]) && !/\bhelp\b|comparable/i.test(said.join(' ')),
        'L-38: each kind of lift\'s "Weight and Equipment" says what to enter in a few words and its unit, and on a machine lift whether the machine is a stack or plates, then what its loads go by, word for word: total with the bar, one dumbbell, the stack, the weight you add, the assistance; never "help" or machines compared', said);
      for (const w of [390, 320]) {
        await X.page.setViewportSize({ width: w, height: 844 }); await wait(150);
        for (const b of [0, 4]) {
          const r = await X.ev(sel => {
            const u = document.querySelector(sel); u.scrollIntoView({ block: 'center' });
            const q = u.getBoundingClientRect(), cx = q.left + q.width / 2, cy = q.top + q.height / 2;
            const hit = (x, y) => { const e = document.elementFromPoint(x, y); return !!e && (e === u || u.contains(e)); };
            let y1 = cy, y2 = cy, x1 = cx, x2 = cx;
            while (hit(cx, y1 - 1) && y1 > cy - 90) y1--; while (hit(cx, y2 + 1) && y2 < cy + 90) y2++;
            while (hit(x1 - 1, cy) && x1 > cx - 120) x1--; while (hit(x2 + 1, cy) && x2 < cx + 120) x2++;
            const others = [...document.querySelectorAll('button, a, input, select, textarea, [data-act]')].filter(e => e !== u && !u.contains(e) && !e.contains(u) && !(e.closest('details:not([open])') && !e.closest('summary')))
              .filter(e => { const z = e.getBoundingClientRect(); return z.width && z.height && z.left < x2 && z.right > x1 && z.top < y2 && z.bottom > y1; }).map(e => e.dataset.act || e.tagName);
            return { h: Math.round(y2 - y1 + 1), w: Math.round(x2 - x1 + 1), others };
          }, `#view [data-act="equipOpen"][data-b="${b}"]`);
          // Each button above it, found where it is just before its own tap, so a fold or a scroll after one tap moves nothing.
          const taps = [];
          for (const act of ['bFold', 'bNote', 'bMenu']) {
            const a = await X.ev(([b, act]) => { document.querySelector(`#view [data-act="equipOpen"][data-b="${b}"]`).scrollIntoView({ block: 'center' }); const z = document.querySelector(`#blk-${b} .bh [data-act="${act}"]`).getBoundingClientRect(); return { x: z.left + z.width / 2, y: z.bottom - 1 }; }, [b, act]);
            await wait(80); await X.page.mouse.click(a.x, a.y); await wait(200);
            // 3.0: the lift's name is its fold button, and a lift folded with sets left shows its next set (`.ah`).
            taps.push({ act, sheet: await X.ev(() => { const m = window.__ironlog.ui.modal; return m ? m.kind : null; }), folded: await X.ev(b => !!document.querySelector(`#blk-${b}.folded, #blk-${b}.ah`), b) });
            await X.ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); }); await wait(120);
            await X.ev(b => { if (document.querySelector(`#blk-${b}.folded, #blk-${b}.ah`)) window.__ironlog.ACT.bOpen({ dataset: { b: String(b) } }); }, b); await wait(150);
          }
          // The badge's sheet is "Weight and Equipment" (`equip`) in 3.0, where it was the unit's own (`unit`).
          const did = { bFold: t => t.folded, bNote: t => t.sheet === 'note', bMenu: t => t.sheet !== null && t.sheet !== 'equip' };
          ok(r.h >= 44 && r.w >= 44 && !r.others.length && taps.length === 3 && taps.every(t => t.sheet !== 'equip' && did[t.act](t)),
            `L-38: at ${w} px the ${b ? 'assisted pull-up' : 'bench'}'s badge takes 44 px or more each way over no other control, and a tap at the bottom of the buttons above it does what that button does, never opening the badge's sheet`, { r, taps });
        }
      }
      await X.close();
    }
    /* Wherever the block puts a control just above the load column's heading (a machine lift's line naming its machine,
       which since 2.78.2 holds the control a note from last time held with Use again, a bodyweight lift's Add
       bodyweight, a note's pictures), at 390 and 320 px: the heading holds no control, a tap at the
       bottom edge of that control does what it does and never switches the unit, and the badge still takes 44 px or
       more each way, measured by taps, over no other control. */
    const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
    for (const w of [390, 320]) {
      for (const [what, o, prep, b] of [
        ['a machine lift\'s line naming its machine, under a note from last time', { items: [['latPulldown', 3, 8, 12, REST_BENCH], ['dbLateral', 2, 10, 15, 60]], seed: '(S) => { S.sessions[0].ex[0].note = "Slow on the way down, full stretch at the top"; }' }, async X => {
          // 3.0: a machine is named in its own sheet (⋯, "Weight and Equipment", Machine, its pencil); how it is set is the note's "Every Time".
          await X.tap('#view [data-act="bMenu"][data-b="0"]', 200); await X.tap('#modal [data-act="bMenuDo"][data-op="equipOpen"]', 250); await X.tap('#modal [data-act="machineOpen"]', 250);
          await X.tap('#modal [data-act="machineNaming"]:not([data-k="new"])', 250); await X.page.fill('#mcName', 'Hammer Strength'); await X.tap('#modal [data-act="machineNameSave"]', 300);
          for (let k = 0; k < 3; k++) await shut(X);
          await X.tap('#view [data-act="bNote"][data-b="0"]', 250);
          await X.page.fill('#mcSet', 'Seat 4, wide handle');
          await X.tap('#modal [data-act="noteSave"]', 300);
        }, 0],
        ['Add Bodyweight on a bodyweight lift', { items: [['bench', 3, 6, 10, REST_BENCH], ['pullup', 3, 6, 10, REST_BENCH]] }, null, 1],
        ['a note\'s pictures', {}, async X => {
          await X.tap('#view [data-act="bNote"][data-b="0"]', 250);
          for (let n = 1; n <= 3; n++) {
            await X.page.setInputFiles('#modal input[type="file"][data-pic="0"]', { name: `seat${n}.png`, mimeType: 'image/png', buffer: Buffer.from(PNG, 'base64') });
            for (let k = 0; k < 30; k++) { if (await X.ev(n => (window.__ironlog.state.draft.ex[0].pics || []).length >= n, n)) break; await wait(100); }
          }
          await X.ev(() => { document.getElementById('mNote').value = 'Seat 4'; }); await X.tap('#modal [data-act="noteSave"]', 250);
        }, 0]
      ]) {
        const X = await lifter({ w, ...o });
        await start(X);
        // A lift ahead is opened first: what stands above its heading is on its open card.
        if (await X.page.$(`#view .block.ah [data-act="bOpen"][data-b="${b}"]`)) await openLift(X, b);
        if (prep) await prep(X);
        const r = await X.ev(sel => {
          const b = document.querySelector(sel); if (!b) return { none: true };
          b.scrollIntoView({ block: 'center' });
          const q = b.getBoundingClientRect(), cx = q.left + q.width / 2, cy = q.top + q.height / 2;
          const hit = (x, y) => { const e = document.elementFromPoint(x, y); return !!e && (e === b || b.contains(e)); };
          let y1 = cy, y2 = cy, x1 = cx, x2 = cx;
          while (hit(cx, y1 - 1) && y1 > cy - 90) y1--; while (hit(cx, y2 + 1) && y2 < cy + 90) y2++;
          while (hit(x1 - 1, cy) && x1 > cx - 90) x1--; while (hit(x2 + 1, cy) && x2 < cx + 90) x2++;
          const others = [...document.querySelectorAll('button, a, input, select, textarea, label.btn, [data-act]')].filter(e => e !== b && !b.contains(e) && !e.contains(b) && !(e.closest('details:not([open])') && !e.closest('summary')))
            .filter(e => { const z = e.getBoundingClientRect(); return z.width && z.height && z.left < x2 && z.right > x1 && z.top < y2 && z.bottom > y1; })
            .map(e => ({ act: e.dataset.act || e.tagName, box: [z => z.left, z => z.top, z => z.right, z => z.bottom].map(f => Math.round(f(e.getBoundingClientRect()))) }));
          const above = [...document.querySelectorAll('#blk-' + b.dataset.b + ' .mcline [data-act="machineOpen"], #blk-' + b.dataset.b + ' [data-act="bwOpen"], #blk-' + b.dataset.b + ' .pthumb')].map(e => { const z = e.getBoundingClientRect(); return { act: e.dataset.act, x: z.left + Math.min(z.width / 2, 20), y: z.bottom - 2 }; });
          const headCtl = document.querySelectorAll(`#blk-${b.dataset.b} .sg.head button, #blk-${b.dataset.b} .sg.head [data-act]`).length;
          return { h: Math.round(y2 - y1 + 1), w: Math.round(x2 - x1 + 1), others, above, headCtl };
        }, `#view [data-act="equipOpen"][data-b="${b}"]`);
        const taps = [];
        for (const a of r.above || []) {
          const exId = await X.ev(b => window.__ironlog.state.draft.ex[b].exId, b);
          await X.page.mouse.click(a.x, a.y); await wait(250);
          const unit = await X.ev(id => window.__ironlog.state.exercises.find(e => e.id === id).unit || null, exId);
          taps.push({ act: a.act, unit });
          await X.ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); }); await wait(150);
        }
        ok(!r.none && r.headCtl === 0 && r.h >= 44 && r.w >= 44 && !r.others.length && (r.above || []).length > 0 && taps.every(t => t.unit === null),
          `L-38: at ${w} px, with ${what} above the load column's heading: the heading holds no control, a tap at the bottom of that control leaves the unit as it was, and the badge takes 44 px or more each way over no other control`, { r, taps });
        await X.close();
      }
    }
  }

  /* ---------- L-40: Type or dictate sets reads a load typed with its unit in that unit ---------- */
  if (run('L-40')) {
    /* A load typed with its unit named is read in that unit, as a load typed in the other unit is anywhere (P-38): on
       the bench in lb, "100 kg x 5, 5, 5" fills 100 kg, stored as typed, never 100 lb; "100kg x 5" and "100 kilos x 5"
       read the same; a load with no unit is the lift's (225 x 5 is 225 lb), and a unit after the reps names no load. */
    const cases = [
      ['100 kg x 5, 5, 5', 100, 3], ['100kg x 5', 100, 1], ['100 kilos x 5', 100, 1], ['225 lbs x 5, 5', 225 * LB, 2],
      ['225 x 5', 225 * LB, 1], ['225 x 5 lb', 225 * LB, 1]
    ];
    const got = [];
    for (const [txt] of cases) {
      const P = await lifter();
      await start(P);
      await P.tap('#view [data-act="bMenu"][data-b="0"]', 150); await P.tap('#modal [data-act="bMenuDo"][data-op="bQuick"]', 200);
      await P.page.fill('#qTxt', txt); await P.tap('#modal [data-act="qFill"]', 250);
      got.push(await P.ev(() => { const L = window.__ironlog; return { err: (L.ui.modal && L.ui.modal.err) || null, sets: L.state.draft.ex[0].sets.filter(x => x.done).map(x => x.w), shown: (document.querySelector('#view input[data-f="w"][data-b="0"][data-s="0"]') || {}).value || null }; }));
      await P.close();
    }
    ok(cases.every(([, w, n], i) => !got[i].err && got[i].sets.length === n && got[i].sets.every(x => Math.abs(x - w) < 1e-9)),
      'L-40: on the bench in lb, "100 kg x 5, 5, 5", "100kg x 5" and "100 kilos x 5" fill 100 kg as typed; "225 lbs x 5, 5", "225 x 5" and "225 x 5 lb" fill 225 lb', { cases: cases.map(c => c[0]), got });
    ok(got[1].shown === '220.5', 'L-40: 100kg typed shows in the lb bench\'s row as 220.5, its stored number never read again in lb', got[1]);
  }

  /* ---------- L-41: a machine lift's Machine sheet (390 C) ---------- */
  if (run('L-41')) {
    /* A machine, cable or Smith lift's ⋯ menu has Machine where a free weight's has New machine or gym. Its sheet lists
       the machines the lift was done on, the one used most lately first, each by its last session's heaviest set
       ("Nov 7 · 200 lb × 11") until it is named, and Add a Machine; the one it is on marked. A machine added (here with
       no name) starts it as a first session ("New machine: pick a load ..."), with Undo. Saved, the lift is on that machine next time (the one last done on),
       read from it alone; the first one picked again reads its own sessions and brings its kg or lb with it. A session
       logged on the wrong machine is moved in its edit from History, from the same sheet. */
    const LBk = 0.45359237;
    const seed = `(S, L) => { const LB = ${LBk}; const mk = (id, date, rs) => ({ id, date, dayIdx: 0, dayId: 'A', dayName: 'Push', routineId: 'R1', notes: '', ex: [{ exId: 'machPress', rr: [8, 12], ps: 3, sets: rs.map(r => ({ w: 200 * LB, r, rir: 2, done: true })) }, { exId: 'bench', rr: [6, 10], ps: 3, sets: [8, 8, 7].map(r => ({ w: 185 * LB, r, rir: 2, done: true })) }] }); S.sessions = [mk('m1', '2026-10-31', [10, 10, 9]), mk('m2', '2026-11-07', [11, 11, 10])]; }`;
    const P = await lifter({ items: [['machPress', 3, 8, 12, 120], ['bench', 3, 6, 10, REST_BENCH]], fresh: true, seed, movable: true, settings: { autoDone: false } });
    // 3.0: the ⋯ menu's "Weight and Equipment" holds the row, named Machine or Equipment; `menu` gives that sheet's rows by name.
    const menu = b => equipRows(P, b);
    const sheet = async () => { await P.tap('#view [data-act="bMenu"][data-b="0"]', 200); await P.tap('#modal [data-act="bMenuDo"][data-op="equipOpen"]', 250); await P.tap('#modal [data-act="machineOpen"]', 250); return P.modal(); };
    const pick = async k => { await P.tap(`#modal [data-act="machinePick"][data-k="${k}"]`, 300); await shutAll(P); };
    const block = () => P.ev(() => { const e = document.getElementById('blk-0'); return { grey: [...e.querySelectorAll('input[data-f="w"]')].map(i => i.value || i.placeholder), hint: window.__strip(0), badge: e.querySelector('[data-act="equipOpen"]').textContent.trim() }; });
    const doSets = async (w, rs) => { for (let i = 0; i < rs.length; i++) { await P.page.click(field('w', 0, i)); await P.page.fill(field('w', 0, i), String(w)); await P.page.click(field('r', 0, i)); await P.page.fill(field('r', 0, i), String(rs[i])); await P.ev(() => { const a = document.activeElement; if (a && a.blur) a.blur(); }); await wait(60); await P.tap(tick(0, i), 120); } };
    const finish = async () => { await P.ev(() => { const t = document.getElementById('toast'); if (t) t.hidden = true; }); await P.tap('#view [data-act="finish"]', 300); for (let k = 0; k < 6; k++) { const m = await P.modal(); if (!m) break; if (asks(m)) await mOk(P); else { await P.ev(() => window.__ironlog.ACT.mClose()); await wait(150); } } };
    const nextWeek = async t => { await P.ev(t => window.__setClock(t), t); await P.ev(() => { const L = window.__ironlog; L.invalidate(); L.ui.tab = 'today'; L.render(); }); await wait(150); await start(P); };
    const saved = date => P.ev(date => { const s = window.__ironlog.state.sessions.find(x => x.date === date); const b = s && s.ex.find(x => x.exId === 'machPress'); return b ? { nw: b.nw || null, mc: b.mc || null, sid: s.id } : null; }, date);

    await start(P);
    const menus = [await menu(0), await menu(1)];
    ok(menus[0].includes('Machine') && !menus[0].includes('Equipment') && menus[1].includes('Equipment') && !menus[1].includes('Machine'), 'L-41: the chest press\'s ⋯ menu has Machine; the bench\'s has Equipment (2.95, item 171)', menus);
    let m = await sheet();
    ok(m && m.kind === 'machine' && /Machine Nov 7 · 200\slb × 11\s*✎\s*Add a Machine/.test(m.text), 'L-41: the sheet lists the one machine by its last session, "Nov 7 · 200 lb × 11", and Add a Machine', m);
    const before = await block();
    await addMachine(P);
    let b = await block();
    ok(/^Machine Chest Press: new machine$/.test(await P.toast()) && b.hint === 'First time: 8+ reps a set First time on a new machine: pick a weight for 8 to 12 reps. Stop with about 2 reps to spare.' && b.grey.every(x => x === ''), 'L-41: a machine added says "Machine Chest Press: new machine" and starts the lift as a first time on a new machine, no load asked', { t: await P.toast(), b });
    await P.tap('#toast [data-act="undo"]', 250);
    ok(JSON.stringify(await block()) === JSON.stringify(before), 'L-41: Undo puts the lift back on its machine, its target as it was', { before, after: await block() });
    m = await sheet(); await addMachine(P);
    // The new machine is marked kg (its stack is in kg): its badge, kept by the lift.
    await toUnit(P, 0, 'kg');
    await doSets(60, [10, 10, 9]);
    await finish();
    let day1 = await saved('2026-11-11');
    ok(day1 && day1.nw === true && day1.mc === day1.sid, 'L-41: saved, the session marks the lift done on a new machine, named by its own id as every machine session names its machine', day1);

    await nextWeek('2026-11-18T10:00:00');
    b = await block();
    m = await sheet();
    ok(b.badge === 'kg' && /^Target, 60\skg: 30\+ total reps · /.test(b.hint) && !/200|lb/.test(b.hint) && b.grey.every(x => x === '60') && /Machine Nov 11 · 60\skg × 10\s*✎\s*Nov 7 · 200\slb × 11\s*✎\s*Add a Machine/.test(m.text),
      'L-41: a week later the lift is on the machine it was last done on, in its kg, read from it alone (30+ at 60 kg); the sheet lists it first, then the first machine', { b, m: m && m.text });
    await pick('0');
    b = await block();
    const raw = await P.ev(() => document.getElementById('toast').textContent);
    ok(raw.includes('Nov\u00a07\u00a0·\u00a0200\u00a0lb\u00a0×\u00a011'), 'L-41: the message after a machine is picked keeps the machine\'s label on one line (V, 2026-11-14)', raw);
    ok(/^Machine Chest Press: Nov 7 · 200\slb × 11$/.test(await P.toast()) && b.badge === 'lb' && /^Target, 200\slb: 33\+ total reps · /.test(b.hint) && / · Heaviest, Nov 7: 200×11$/.test(b.hint) && !/kg/.test(b.hint) && b.grey.every(x => x === '200'),
      'L-41: the first machine picked again: said by its last session, back in lb, and read from its own sessions (33+ at 200 lb, its heaviest 200 × 11)', { t: await P.toast(), b });
    await doSets(200, [11, 11, 11]);
    await finish();
    const day2 = await saved('2026-11-18');
    const prs = await P.ev(() => window.__ironlog.IDX().prs.filter(p => p.exId === 'machPress').map(p => p.date));
    ok(day2 && day2.mc === '0' && !day2.nw && !prs.includes('2026-11-18') && !prs.includes('2026-11-11'), 'L-41: saved on the first machine by name; neither machine\'s session is a PR against the other', { day2, prs });

    // That session was on the kg machine after all: moved in its edit from History.
    await P.ev(() => { const L = window.__ironlog; L.ui.tab = 'history'; L.render(); }); await wait(150);
    await P.tap(`#view [data-act="histToggle"][data-id="${day2.sid}"]`, 150); await P.tap(`#view [data-act="histEdit"][data-id="${day2.sid}"]`, 300);
    const bi = await P.ev(() => window.__ironlog.state.draft.ex.findIndex(x => x.exId === 'machPress'));
    await P.tap(`#view [data-act="bMenu"][data-b="${bi}"]`, 200); await P.tap('#modal [data-act="bMenuDo"][data-op="equipOpen"]', 250); await P.tap('#modal [data-act="machineOpen"]', 250);
    m = await P.modal();
    ok(m && /Machine Nov 18 · 200\slb × 11\s*✎\s*Nov 11 · 60\skg × 10\s*✎\s*Add a Machine/.test(m.text), 'L-41: in the edit, the sheet marks the machine the session was saved on', m && m.text);
    await pick(day1.sid);
    await finish();
    const moved = await saved('2026-11-18');
    ok(moved && moved.mc === day1.sid, 'L-41: picked in the edit and saved, the session is on the kg machine', moved);
    await P.close();
  }

  if (run('L-41')) {
    /* An edit from History names the machine of that one session and nothing else (the review of 2.67, REV18-1 and
       REV18-2): a chest press done only on one machine on Oct 24, Oct 31 and Nov 7, Oct 31 moved to a new machine in its
       edit: Oct 31 alone moves, Nov 7 stays on the first machine, and the next workout reads it (beat 32 at 210 lb).
       The lift's unit is the lifter's: an edit that picks a machine typed in another unit leaves it as it was. */
    const LBk = 0.45359237;
    const seed = `(S, L) => { const LB = ${LBk}; const mk = (id, date, w, rs) => ({ id, date, dayIdx: 0, dayId: 'A', dayName: 'Push', routineId: 'R1', notes: '', ex: [{ exId: 'machPress', rr: [8, 12], ps: 3, sets: rs.map(r => ({ w: w * LB, r, rir: 2, done: true })) }] }); S.sessions = [mk('e1', '2026-10-24', 200, [11, 11, 10]), mk('e2', '2026-10-31', 205, [11, 11, 10]), mk('e3', '2026-11-07', 210, [11, 11, 10])]; }`;
    const P = await lifter({ items: [['machPress', 3, 8, 12, 120]], fresh: true, seed, settings: { autoDone: false } });
    const sheetAt = async b => { await P.tap(`#view [data-act="bMenu"][data-b="${b}"]`, 200); await P.tap('#modal [data-act="bMenuDo"][data-op="equipOpen"]', 250); await P.tap('#modal [data-act="machineOpen"]', 250); return P.modal(); };
    const finish = async () => { await P.ev(() => { const t = document.getElementById('toast'); if (t) t.hidden = true; }); await P.tap('#view [data-act="finish"]', 300); for (let k = 0; k < 6; k++) { const m = await P.modal(); if (!m) break; if (asks(m)) await mOk(P); else { await P.ev(() => window.__ironlog.ACT.mClose()); await wait(150); } } };
    await P.ev(() => { const L = window.__ironlog; L.ui.tab = 'history'; L.render(); }); await wait(150);
    await P.tap('#view [data-act="histToggle"][data-id="e2"]', 150); await P.tap('#view [data-act="histEdit"][data-id="e2"]', 300);
    let m = await sheetAt(0);
    await addMachine(P);
    await finish();
    const marks = await P.ev(() => { const L = window.__ironlog; const xs = L.IDX().byEx.machPress || []; return L.state.sessions.map(s => [s.id, s.ex[0].nw || null, (xs.find(x => x.sid === s.id) || {}).mk || null]); });
    await start(P);
    const blk = await P.ev(() => ({ hint: window.__strip(0), grey: [...document.querySelectorAll('#blk-0 input[data-f="w"]')].map(i => i.value || i.placeholder) }));
    m = await sheetAt(0);
    ok(JSON.stringify(marks) === JSON.stringify([['e1', null, '0'], ['e2', null, 'e2'], ['e3', null, '0']]) && /^Target, 210\slb: 33\+ total reps · /.test(blk.hint) && blk.grey.every(x => x === '210') && /Machine Nov 7 · 210\slb × 11\s*✎\s*Oct 31 · 205\slb × 11\s*✎\s*Add a Machine/.test(m.text),
      'L-41: Oct 31 moved to a new machine in its edit moves alone: Nov 7 stays on the first machine and the next workout reads it (33+ at 210 lb)', { marks, blk, m: m && m.text });
    await P.ev(() => window.__ironlog.ACT.mClose()); await wait(120);
    await P.close();
    /* The unit: the first machine's weights typed in lb, a second machine in kg (New machine on Oct 31, Nov 7 on it by
       name), the lift set to kg as its machine in use is. Nov 7 moved to the first machine in its edit: the lift stays in
       kg, as the lifter set it. */
    const seed2 = `(S, L) => { const LB = ${LBk}; const mk = (id, date, w, more) => ({ id, date, dayIdx: 0, dayId: 'A', dayName: 'Push', routineId: 'R1', notes: '', ex: [{ exId: 'machPress', rr: [8, 12], ps: 3, sets: [11, 11, 10].map(r => ({ w, r, rir: 2, done: true })), ...more }] }); S.sessions = [mk('f1', '2026-10-24', 200 * LB, {}), mk('f2', '2026-10-31', 90, { nw: true }), mk('f3', '2026-11-07', 92.5, { mc: 'f2' })]; S.exercises = S.exercises.map(e => e.id === 'machPress' ? { ...e, unit: 'kg' } : e); }`;
    const Q = await lifter({ items: [['machPress', 3, 8, 12, 120]], fresh: true, seed: seed2, settings: { autoDone: false } });
    await Q.ev(() => { const L = window.__ironlog; L.ui.tab = 'history'; L.render(); }); await wait(150);
    await Q.tap('#view [data-act="histToggle"][data-id="f3"]', 150); await Q.tap('#view [data-act="histEdit"][data-id="f3"]', 300);
    await Q.tap('#view [data-act="bMenu"][data-b="0"]', 200); await Q.tap('#modal [data-act="bMenuDo"][data-op="equipOpen"]', 250); await Q.tap('#modal [data-act="machineOpen"]', 250);
    await Q.tap('#modal [data-act="machinePick"][data-k="0"]', 300); await shutAll(Q);
    const mid = await Q.ev(() => window.__ironlog.state.exercises.find(e => e.id === 'machPress').unit || null);
    await Q.ev(() => { const t = document.getElementById('toast'); if (t) t.hidden = true; }); await Q.tap('#view [data-act="finish"]', 300);
    for (let k = 0; k < 6; k++) { const mm = await Q.modal(); if (!mm) break; if (asks(mm)) await mOk(Q); else { await Q.ev(() => window.__ironlog.ACT.mClose()); await wait(150); } }
    const after = await Q.ev(() => ({ unit: window.__ironlog.state.exercises.find(e => e.id === 'machPress').unit || null, f3: window.__ironlog.state.sessions.find(s => s.id === 'f3').ex[0].mc || null }));
    ok(mid === 'kg' && after.unit === 'kg' && after.f3 === '0', 'L-41: the first machine (typed in lb) picked in an edit leaves the lift in kg, as the lifter set it, and moves only that session', { mid, after });
    await Q.close();
  }

  if (run('L-41')) {
    /* A session's machine changes only by a pick (the review of 2.67's fixes, REV19-1, REV19-5): a chest press on its
       first machine on Oct 1 and 8, a new one from Oct 15 (Oct 22 and 29 on it, saved as 2.66 saved them, unnamed).
       Oct 8's date moved to Oct 26 in its edit, nothing else: it stays on the first machine, and the new one's next
       workout reads its own 130 lb. A machine added in an edit is marked in the sheet until it is saved. In the edit of
       the session that began a machine, the sheet offers no machine to add: the session is on a machine of its own
       already, so one added would be that machine again, and the tap would do nothing. */
    const LBk = 0.45359237;
    const seed = `(S, L) => { const LB = ${LBk}; const mk = (id, date, w, more) => ({ id, date, dayIdx: 0, dayId: 'A', dayName: 'Push', routineId: 'R1', notes: '', ex: [{ exId: 'machPress', rr: [8, 12], ps: 3, sets: [11, 11, 10].map(r => ({ w: w * LB, r, rir: 2, done: true })), ...more }] }); S.sessions = [mk('g1', '2026-10-01', 200, {}), mk('g2', '2026-10-08', 205, {}), mk('g3', '2026-10-15', 120, { nw: true }), mk('g4', '2026-10-22', 125, {}), mk('g5', '2026-10-29', 130, {})]; }`;
    const P = await lifter({ items: [['machPress', 3, 8, 12, 120]], fresh: true, seed, settings: { autoDone: false } });
    const finish = async () => { await P.ev(() => { const t = document.getElementById('toast'); if (t) t.hidden = true; }); await P.tap('#view [data-act="finish"]', 300); for (let k = 0; k < 6; k++) { const m = await P.modal(); if (!m) break; if (asks(m)) await mOk(P); else { await P.ev(() => window.__ironlog.ACT.mClose()); await wait(150); } } };
    const edit = async id => { await P.ev(() => { const L = window.__ironlog; L.ui.tab = 'history'; L.render(); }); await wait(150); await P.tap(`#view [data-act="histToggle"][data-id="${id}"]`, 150); await P.tap(`#view [data-act="histEdit"][data-id="${id}"]`, 300); };
    await edit('g2');
    await P.ev(() => { const L0 = window.__ironlog; if (!document.querySelector('input[data-bind="draftDate"]')) L0.ACT.wkMenu(); const el = document.querySelector('input[data-bind="draftDate"]'); el.value = '2026-10-26'; el.dispatchEvent(new Event('change', { bubbles: true })); if (L0.ui.modal && L0.ui.modal.kind === 'wkmenu') L0.ACT.mClose(); }); await wait(200);
    await finish();
    const g2 = await P.ev(() => window.__ironlog.state.sessions.find(s => s.id === 'g2').ex[0].mc || null);
    await start(P);
    const blk = await P.ev(() => window.__strip(0));
    ok(g2 === '0' && /^Target, 130\slb: 33\+ total reps · /.test(blk) && !/205/.test(blk), 'L-41: a session\'s date moved past a new machine\'s first session in its edit keeps its machine; the new machine reads its own 130 lb', { g2, blk });
    await P.tap('#view [data-act="discard"]', 250); if (await P.modal()) await mOk(P);
    await edit('g5');
    const open = async () => { await P.tap('#view [data-act="bMenu"][data-b="0"]', 200); await P.tap('#modal [data-act="bMenuDo"][data-op="equipOpen"]', 250); await P.tap('#modal [data-act="machineOpen"]', 250); };
    await open(); await addMachine(P);
    await open();
    const on = await P.ev(() => [...document.querySelectorAll('#modal [data-act="machinePick"][aria-pressed="true"]')].map(b => b.dataset.k));
    ok(JSON.stringify(on) === '["new"]', 'L-41: a machine added in an edit is the one the sheet marks until the edit is saved', on);
    await shutAll(P);
    await P.tap('#view [data-act="discard"]', 250); if (await P.modal()) await mOk(P);
    await edit('g3'); await open();
    const own = await P.ev(() => ({ text: document.querySelector('#modal .sheet').innerText.replace(/\s+/g, ' '), on: [...document.querySelectorAll('#modal [aria-pressed="true"]')].map(b => b.dataset.k), add: !!document.querySelector('#modal [data-k="new"]') }));
    ok(!own.add && JSON.stringify(own.on) === '["g3"]' && /Machine Oct 29 · 130\slb × 11\s*✎?\s*Oct 26 · 205\slb × 11\s*✎?$/.test(own.text), 'L-41: in the edit of the session that began a machine, the sheet marks that machine and offers none to add (it would be the same machine)', own);
    await P.close();
  }

  if (run('L-41')) {
    /* Machines by name (V, 2026-11-15: "a list of all my frequently used machines ... I go ahead and select that
       machine or add in a new one"). A chest press on one machine, unnamed (Oct 31 and Nov 7, 200 lb); the pec deck's
       machine named Hammer Strength, the leg extension's Hammer Strength, the lat pulldown's Life Fitness, and a name
       kept on the leg extension for a machine it does not have. A machine's pencil names it, the names given on other
       lifts offered as one tap each, the most used first, those the lift has and those of no machine left out; the card
       then says the name, and the sheet lists it by name with its last session small beside it. Add a Machine takes a
       name: the lift starts there, the card naming it, one Undo step taking the machine and its name away together.
       Saved, the next workout is on it by name; the other picked by name reads its own sessions. A name cleared is taken
       off, and the machine is said by its last session again. */
    const LBk = 0.45359237;
    const seed = `(S, L) => { const LB = ${LBk}; const mk = (id, date, ex) => ({ id, date, dayIdx: 0, dayId: 'A', dayName: 'Push', routineId: 'R1', notes: '', ex: ex.map(([exId, w, rs]) => ({ exId, rr: [8, 12], ps: 3, sets: rs.map(r => ({ w: w * LB, r, rir: 2, done: true })) })) }); S.sessions = [mk('n1', '2026-10-31', [['machPress', 200, [10, 10, 9]], ['pecDeck', 120, [12, 12, 11]], ['legExt', 150, [12, 12, 12]], ['latPulldown', 140, [10, 10, 10]]]), mk('n2', '2026-11-07', [['machPress', 200, [11, 11, 10]], ['pecDeck', 120, [12, 12, 12]]])]; const nm = (id, m) => { S.exercises.find(e => e.id === id).machines = m; }; nm('pecDeck', { 0: 'Hammer Strength' }); nm('legExt', { 0: 'Hammer Strength', zz: 'Ghost' }); nm('latPulldown', { 0: 'Life Fitness' }); }`;
    const P = await lifter({ items: [['machPress', 3, 8, 12, 120], ['pecDeck', 3, 8, 12, 90]], fresh: true, seed, movable: true, settings: { autoDone: false } });
    const sheet = async () => { await P.tap('#view [data-act="bMenu"][data-b="0"]', 200); await P.tap('#modal [data-act="bMenuDo"][data-op="equipOpen"]', 250); await P.tap('#modal [data-act="machineOpen"]', 250); return P.ev(() => ({ text: document.querySelector('#modal .sheet').innerText.replace(/\s+/g, ' ').trim(), on: [...document.querySelectorAll('#modal [data-act="machinePick"][aria-pressed="true"]')].map(b => b.dataset.k) })); };
    const naming = async k => { await P.tap(`#modal [data-act="machineNaming"][data-k="${k}"]`, 250); return P.ev(() => ({ title: (document.querySelector('#modal .sheet h3') || {}).textContent, field: document.getElementById('mcName').value, chips: [...document.querySelectorAll('#modal [data-act="machineChip"]')].map(b => b.textContent.trim()), save: (document.querySelector('#modal [data-act="machineNameSave"]') || {}).textContent })); };
    const save = async () => P.tap('#modal [data-act="machineNameSave"]', 300);
    const close = () => shutAll(P);
    const tag = b => P.ev(b => { const t = document.querySelector(`#blk-${b} .mctag`); return t ? t.textContent.trim() : null; }, b);
    const hint = () => P.ev(() => window.__strip(0));
    const names = () => P.ev(() => { const st = JSON.parse(__stored()); const e = (st.exercises || []).find(x => x.id === 'machPress'); return { live: window.__ironlog.state.exercises.find(x => x.id === 'machPress').machines || null, stored: (e && e.machines) || null }; });
    const undo = async () => { await close(); await P.tap('#toast [data-act="undo"]', 300); };
    const doSets = async (w, rs) => { for (let i = 0; i < rs.length; i++) { await P.page.fill(field('w', 0, i), String(w)); await P.page.fill(field('r', 0, i), String(rs[i])); await P.ev(() => { const a = document.activeElement; if (a && a.blur) a.blur(); }); await wait(60); await P.tap(tick(0, i), 120); } };
    const finish = async () => { await P.ev(() => { const t = document.getElementById('toast'); if (t) t.hidden = true; }); await P.tap('#view [data-act="finish"]', 300); for (let k = 0; k < 6; k++) { const m = await P.modal(); if (!m) break; if (asks(m)) await mOk(P); else { await close(); } } };

    await start(P);
    // The pec deck, a lift ahead, opened: a card names its machine once open.
    await openLift(P, 1);
    ok(await tag(0) === null && await tag(1) === 'Hammer Strength', 'L-41: a machine with no name puts nothing on the card; the pec deck\'s card names its machine, Hammer Strength', [await tag(0), await tag(1)]);
    let m = await sheet();
    ok(/^Machine Chest Press ✕ Machine Nov 7 · 200\slb × 11 ✎ Add a Machine$/.test(m.text), 'L-41: unnamed, the machine is listed by its last session', m);
    let n = await naming('0');
    ok(n.title === 'This Machine' && n.field === '' && JSON.stringify(n.chips) === '["Hammer Strength","Life Fitness"]' && n.save === 'Save', 'L-41: its pencil asks its name, offering the names given on other lifts, the most used first (Hammer Strength on two), and no name of a machine a lift does not have (Ghost)', n);
    await P.tap('#modal [data-act="machineChip"][data-v="Hammer Strength"]', 120);
    ok(await P.ev(() => document.getElementById('mcName').value) === 'Hammer Strength', 'L-41: a name offered, tapped, is typed into the field');
    await save();
    m = await P.ev(() => ({ text: document.querySelector('#modal .sheet').innerText.replace(/\s+/g, ' ').trim() }));
    ok(/^Named Hammer Strength$/.test(await P.toast()) && /Machine Hammer Strength\s*Nov 7 · 200\slb × 11\s*✎\s*Add a Machine$/.test(m.text) && await tag(0) === 'Hammer Strength', 'L-41: saved, "Named Hammer Strength", the sheet lists it by name with its last session beside it, and the card names it', { t: await P.toast(), m, tag: await tag(0) });
    let nm = await names();
    ok(JSON.stringify(nm.live) === '{"0":"Hammer Strength"}' && JSON.stringify(nm.stored) === '{"0":"Hammer Strength"}', 'L-41: the name is kept on the lift, and saved on the phone', nm);
    await undo();
    nm = await names();
    ok(nm.live === null && await tag(0) === null, 'L-41: Undo takes the name off', { nm, tag: await tag(0) });

    // Named by typing, then a second machine added by name.
    await sheet(); await naming('0'); await P.page.fill('#mcName', '  Hammer   Strength '); await save();
    n = await naming('new');
    ok(n.title === 'Add a Machine' && n.field === '' && JSON.stringify(n.chips) === '["Life Fitness"]' && n.save === 'Add', 'L-41: Add a Machine asks its name, offering the names this lift does not have yet', n);
    await P.page.fill('#mcName', 'Newtech'); await save();
    ok(/^Machine Chest Press: Newtech$/.test(await P.toast()) && (await hint()) === 'First time: 8+ reps a set First time on Newtech: pick a weight for 8 to 12 reps. Stop with about 2 reps to spare.' && await tag(0) === 'Newtech', 'L-41: added, "Machine Chest Press: Newtech": the lift starts there as a first time on Newtech, and the card names it', { t: await P.toast(), h: await hint(), tag: await tag(0) });
    m = await sheet();
    ok(/Machine Hammer Strength\s*Nov 7 · 200\slb × 11\s*✎\s*Newtech\s*✎$/.test(m.text) && JSON.stringify(m.on) === '["new"]', 'L-41: the sheet lists both by name (the name typed with its spaces tidied), Newtech marked, and offers no other to add while it is new', m);
    await undo();
    nm = await names();
    ok(await tag(0) === 'Hammer Strength' && /^Target, 200\slb: 33\+ total reps · /.test(await hint()) && JSON.stringify(nm.live) === '{"0":"Hammer Strength"}', 'L-41: one Undo takes the machine added and its name away together: back on Hammer Strength, its target as it was', { nm, h: await hint(), tag: await tag(0) });
    await sheet(); await naming('new'); await P.page.fill('#mcName', 'Newtech'); await save();
    await doSets(120, [10, 10, 9]);
    await finish();
    const sid = await P.ev(() => window.__ironlog.state.sessions.find(x => x.date === '2026-11-11').id);
    nm = await names();
    ok(nm.stored && nm.stored['0'] === 'Hammer Strength' && nm.stored[sid] === 'Newtech', 'L-41: saved, the new machine keeps its name under the session that began it', { nm, sid });

    // A week later: on Newtech by name; Hammer Strength picked by name reads its own sessions.
    await P.ev(t => window.__setClock(t), '2026-11-18T10:00:00'); await P.ev(() => { const L = window.__ironlog; L.invalidate(); L.ui.tab = 'today'; L.render(); }); await wait(150); await start(P);
    m = await sheet();
    ok(await tag(0) === 'Newtech' && /^Target, 120\slb: 30\+ total reps · /.test(await hint()) && new RegExp(`Machine Newtech\\s*Nov 11 · 120\\slb × 10\\s*✎\\s*Hammer Strength\\s*Nov 7 · 200\\slb × 11\\s*✎\\s*Add a Machine$`).test(m.text) && JSON.stringify(m.on) === JSON.stringify([sid]), 'L-41: a week later the lift is on Newtech, its card naming it, read from it alone (30+ at 120 lb); the sheet lists it first, marked, then Hammer Strength', { tag: await tag(0), h: await hint(), m });
    await P.tap('#modal [data-act="machinePick"][data-k="0"]', 300); await close();
    ok(/^Machine Chest Press: Hammer Strength$/.test(await P.toast()) && await tag(0) === 'Hammer Strength' && /^Target, 200\slb: 33\+ total reps · /.test(await hint()), 'L-41: Hammer Strength picked: "Machine Chest Press: Hammer Strength", the card names it, read from its own sessions (33+ at 200 lb)', { t: await P.toast(), tag: await tag(0), h: await hint() });
    await sheet(); n = await naming(sid);
    ok(n.title === 'This Machine' && n.field === 'Newtech', 'L-41: a named machine\'s pencil opens its name to change', n);
    await P.page.fill('#mcName', ''); await save();
    m = await P.ev(() => ({ text: document.querySelector('#modal .sheet').innerText.replace(/\s+/g, ' ').trim() }));
    nm = await names();
    ok(/^Machine name removed$/.test(await P.toast()) && /Machine Nov 11 · 120\slb × 10\s*✎\s*Hammer Strength\s*Nov 7 · 200\slb × 11\s*✎\s*Add a Machine$/.test(m.text) && JSON.stringify(nm.live) === '{"0":"Hammer Strength"}', 'L-41: a name cleared is taken off: "Machine name removed", the machine said by its last session again', { t: await P.toast(), m, nm });
    ok(!P.errors || !P.errors.length, 'L-41: no page errors', P.errors);
    await P.close();
  }

  if (run('L-41')) {
    /* A machine's name stays its machine's, and is said only of it (the review of 2.70's names, REV21-1 to REV21-7):
       a name is never dropped because its machine is out of the log for a while (a workout set aside, a session in
       Recently Deleted); a machine added in an edit is named by its pencil as in a workout; a machine is added only
       beside another the lift was done on, so a lift never done, or the edit of its only session, names the one machine
       it has; the edit of the session that began a machine adds none (it would be that machine again); a machine added
       with its name cleared has none; and the lift added again in the workout stays on the machine added. */
    const LBk = 0.45359237;
    const mkS = `const LB = ${LBk}; const mk = (id, date, w, rs, x) => ({ id, date, dayIdx: 0, dayId: 'A', dayName: 'Push', routineId: 'R1', notes: '', ex: [{ exId: 'machPress', rr: [8, 12], ps: 3, sets: rs.map(r => ({ w: w * LB, r, rir: 2, done: true })), ...(x || {}) }] });`;
    const two = `(S, L) => { ${mkS} S.sessions = [mk('m1', '2026-10-31', 200, [10, 10, 9]), mk('m2', '2026-11-07', 200, [11, 11, 10])]; }`;
    const H = P => ({
      sheet: async (b = 0) => { await P.tap(`#view [data-act="bMenu"][data-b="${b}"]`, 200); await P.tap('#modal [data-act="bMenuDo"][data-op="equipOpen"]', 250); await P.tap('#modal [data-act="machineOpen"]', 250); return P.ev(() => ({ text: document.querySelector('#modal .sheet').innerText.replace(/\s+/g, ' ').trim(), on: [...document.querySelectorAll('#modal [data-act="machinePick"][aria-pressed="true"]')].map(b => b.dataset.k), add: !!document.querySelector('#modal [data-act="machineNaming"][data-k="new"]:not(.mcpen)') })); },
      pencil: async k => { await P.tap(`#modal .mcpen[data-k="${k}"]`, 250); return P.ev(() => ({ title: (document.querySelector('#modal .sheet h3') || {}).textContent, field: document.getElementById('mcName').value, save: (document.querySelector('#modal [data-act="machineNameSave"]') || {}).textContent })); },
      save: async name => { if (name != null) await P.page.fill('#mcName', name); await P.tap('#modal [data-act="machineNameSave"]', 300); },
      close: () => shutAll(P),
      tag: (b = 0) => P.ev(b => { const t = document.querySelector(`#blk-${b} .mctag`); return t ? t.textContent.trim() : null; }, b),
      names: () => P.ev(() => { const e = window.__ironlog.state.exercises.find(x => x.id === 'machPress'); return e.machines ? JSON.parse(JSON.stringify(e.machines)) : null; }),
      edit: async id => { await P.ev(() => { const L = window.__ironlog; L.ui.tab = 'history'; L.render(); }); await wait(150); await P.tap(`#view [data-act="histToggle"][data-id="${id}"]`, 150); await P.tap(`#view [data-act="histEdit"][data-id="${id}"]`, 300); },
      // Each set on its exercise where it is now (its id kept): a lift added again and ticked ahead of untouched ones moves up.
      sets: async (b, w, rs) => { const bid = await P.ev(b => window.__ironlog.state.draft.ex[b].bid, b); for (let i = 0; i < rs.length; i++) { await settled(P.page); b = await P.ev(id => window.__ironlog.state.draft.ex.findIndex(x => x.bid === id), bid); await P.page.fill(field('w', b, i), String(w)); await P.page.fill(field('r', b, i), String(rs[i])); await P.ev(() => { const a = document.activeElement; if (a && a.blur) a.blur(); }); await wait(60); if (!(await P.ev(([b, i]) => window.__ironlog.state.draft.ex[b].sets[i].done, [b, i]))) await P.tap(tick(b, i), 120); } await settled(P.page); },
      finish: async () => { await P.ev(() => { const t = document.getElementById('toast'); if (t) t.hidden = true; }); await P.tap('#view [data-act="finish"]', 300); for (let k = 0; k < 6; k++) { const m = await P.modal(); if (!m) break; if (asks(m)) await mOk(P); else { await P.ev(() => window.__ironlog.ACT.mClose()); await wait(150); } } },
      week: async t => { await P.ev(t => window.__setClock(t), t); await P.ev(() => { const L = window.__ironlog; L.invalidate(); L.ui.tab = 'today'; L.render(); }); await wait(150); }
    });

    // A workout on a machine added by name, set aside by an edit in which the first machine is named: both names stand.
    {
      const P = await lifter({ items: [['machPress', 3, 8, 12, 120]], fresh: true, seed: two, settings: { autoDone: false } }); const X = H(P);
      await start(P); await X.sheet(); await addMachine(P, 'Hammer');
      const did = (await P.draft()).id;
      await X.sets(0, 100, [10]);
      await X.edit('m2'); await X.sheet(); await X.pencil('0'); await X.save('Cybex'); await X.close(); await X.finish();
      await P.tap('#tabs [data-tab="today"]', 150);
      if (!(await P.ev(() => !!document.querySelector('#view [data-act="sDone"]')))) await P.tap('#view .hero [data-act="startSession"], #view .hero [data-act="wkResume"]', 300);
      const nm = await X.names();
      ok(await X.tag() === 'Hammer' && nm && nm['0'] === 'Cybex' && nm[did] === 'Hammer', 'L-41: a machine named in a workout set aside keeps its name while another machine of the lift is named in an edit (REV21-1)', { tag: await X.tag(), nm });
      await P.close();
    }
    // A session that began a named machine, deleted; the first machine named meanwhile; the session restored: its name stands.
    {
      const seed = `(S, L) => { ${mkS} S.sessions = [mk('m1', '2026-10-31', 200, [10, 10, 9]), mk('m2', '2026-11-07', 120, [11, 11, 10], { nw: true })]; S.exercises.find(e => e.id === 'machPress').machines = { m2: 'Hammer' }; }`;
      const P = await lifter({ items: [['machPress', 3, 8, 12, 120]], fresh: true, seed, settings: { autoDone: false } }); const X = H(P);
      await P.ev(() => { const L = window.__ironlog; L.ui.tab = 'history'; L.render(); }); await wait(150);
      await P.tap('#view [data-act="histToggle"][data-id="m2"]', 150); await P.tap('#view [data-act="histDel"][data-id="m2"]', 250); if (await P.modal()) await mOk(P);
      await start(P); await X.sheet(); await X.pencil('0'); await X.save('Cybex'); await X.close();
      await P.tap('#view [data-act="discard"]', 250); if (await P.modal()) await mOk(P);
      await restoreSession(P, 'm2');
      await start(P); const m = await X.sheet();
      ok(/Hammer\s*Nov 7 · 120\slb × 11/.test(m.text) && (await X.names()).m2 === 'Hammer' && (await X.names())['0'] === 'Cybex', 'L-41: a session restored from Recently Deleted brings back its machine\'s name, though another machine was named meanwhile (REV21-1)', { m, nm: await X.names() });
      await P.close();
    }
    // In an edit: a machine added, then named by its pencil, then its name corrected.
    {
      const seed = `(S, L) => { ${mkS} S.sessions = [mk('e1', '2026-10-24', 200, [11, 11, 10]), mk('e2', '2026-10-31', 205, [11, 11, 10]), mk('e3', '2026-11-07', 210, [11, 11, 10])]; }`;
      const P = await lifter({ items: [['machPress', 3, 8, 12, 120]], fresh: true, seed, settings: { autoDone: false } }); const X = H(P);
      await X.edit('e2'); await X.sheet(); await addMachine(P);
      await X.sheet();
      let n = await X.pencil('new');
      ok(n.title === 'This Machine' && n.save === 'Save', 'L-41: in an edit, the pencil of a machine just added names it (This machine since 2.78.2, Name this machine before; Save), as in a workout (REV21-2)', n);
      await X.save('Hamer');
      ok(/^Named Hamer$/.test(await P.toast()), 'L-41: and saved, it says "Named Hamer"', await P.toast());
      n = await X.pencil('new'); await X.save('Hammer');
      await X.close(); await X.finish();
      await start(P); const m = await X.sheet();
      ok(n.field === 'Hamer' && JSON.stringify(await X.names()) === '{"e2":"Hammer"}' && /Machine Nov 7 · 210\slb × 11\s*✎\s*Hammer\s*Oct 31 · 205\slb × 11\s*✎\s*Add a Machine$/.test(m.text), 'L-41: its name corrected by the pencil, the edit saved, Oct 31 is on Hammer (REV21-2)', { n, nm: await X.names(), m });
      await P.close();
    }
    // The edit of a lift's only session: its one machine, named by its pencil; no machine to add.
    {
      const seed = `(S, L) => { ${mkS} S.sessions = [mk('only', '2026-11-07', 200, [11, 11, 10])]; }`;
      const P = await lifter({ items: [['machPress', 3, 8, 12, 120]], fresh: true, seed, settings: { autoDone: false } }); const X = H(P);
      await X.edit('only'); let m = await X.sheet();
      ok(!m.add && JSON.stringify(m.on) === '["0"]' && /Machine Nov 7 · 200\slb × 11\s*✎$/.test(m.text), 'L-41: the edit of a lift\'s only session lists its one machine and offers none to add (it could be on no other; REV21-3)', m);
      await X.pencil('0'); await X.save('Hammer'); await X.close(); await X.finish();
      await start(P);
      ok(await X.tag() === 'Hammer' && JSON.stringify(await X.names()) === '{"0":"Hammer"}', 'L-41: named there, the next workout\'s card says Hammer (REV21-3)', { tag: await X.tag(), nm: await X.names() });
      await P.close();
    }
    // A lift never done: its one machine named by its pencil, no machine to add; the name stays on it whatever is deleted.
    {
      const P = await lifter({ items: [['machPress', 3, 8, 12, 120]], fresh: true, movable: true, settings: { autoDone: false } }); const X = H(P);
      await start(P); let m = await X.sheet();
      ok(!m.add && JSON.stringify(m.on) === '["0"]' && /Machine New Machine\s*✎$/.test(m.text), 'L-41: a lift never done lists the machine it is on, New machine, with its pencil, and offers none to add (REV21-4)', m);
      const n = await X.pencil('0');
      ok(n.title === 'This Machine', 'L-41: its pencil names it', n);
      await X.save('Hammer'); await X.close();
      ok(await X.tag() === 'Hammer', 'L-41: and the card says Hammer', await X.tag());
      await X.sets(0, 100, [10, 10, 9]); await X.finish();
      const s1 = await P.ev(() => { const s = window.__ironlog.state.sessions.find(x => x.date === '2026-11-11'); return { id: s.id, nw: s.ex[0].nw || null, mc: s.ex[0].mc || null }; });
      await X.week('2026-11-18T10:00:00'); await start(P); await X.sets(0, 100, [11, 10, 10]); await X.finish();
      await P.ev(() => { const L = window.__ironlog; L.ui.tab = 'history'; L.render(); }); await wait(150);
      await P.tap(`#view [data-act="histToggle"][data-id="${s1.id}"]`, 150); await P.tap(`#view [data-act="histDel"][data-id="${s1.id}"]`, 250); if (await P.modal()) await mOk(P);
      await X.week('2026-11-25T10:00:00'); await start(P);
      ok(s1.nw === null && s1.mc === '0' && await X.tag() === 'Hammer' && JSON.stringify(await X.names()) === '{"0":"Hammer"}', 'L-41: saved on the lift\'s first machine by name, with no new-machine mark, so with that first session deleted the lift is still on Hammer (REV21-4)', { s1, tag: await X.tag(), nm: await X.names() });
      await P.close();
    }
    // The edit of the session that began a machine, now on another: no machine to add, so no name moves.
    {
      const seed = `(S, L) => { ${mkS} S.sessions = [mk('m1', '2026-10-31', 200, [10, 10, 9]), mk('m2', '2026-11-07', 120, [11, 11, 10], { nw: true, mc: '0' }), mk('m3', '2026-11-14', 125, [11, 11, 10], { mc: 'm2' })]; S.exercises.find(e => e.id === 'machPress').machines = { m2: 'Hammer' }; }`;
      const P = await lifter({ items: [['machPress', 3, 8, 12, 120]], fresh: true, seed, day: '2026-11-15', settings: { autoDone: false } }); const X = H(P);
      await X.edit('m2'); const m = await X.sheet();
      ok(!m.add && JSON.stringify(m.on) === '["0"]' && /Hammer\s*Nov 14 · 125\slb × 11\s*✎\s*Nov 7 · 120\slb × 11\s*✎$/.test(m.text), 'L-41: the edit of a session whose own key is a machine already offers none to add, so Hammer is never renamed by an add (REV21-5)', m);
      await P.close();
    }
    // A machine added by name, the first picked back, then one added with the name cleared: it has no name.
    {
      const P = await lifter({ items: [['machPress', 3, 8, 12, 120]], fresh: true, seed: two, settings: { autoDone: false } }); const X = H(P);
      await start(P); await X.sheet(); await addMachine(P, 'Hammer');
      await X.sheet(); await P.tap('#modal [data-act="machinePick"][data-k="0"]', 300); await X.close();
      await X.sheet(); await P.tap('#modal [data-act="machineNaming"][data-k="new"]', 250);
      const f = await P.ev(() => document.getElementById('mcName').value);
      await X.save('');
      ok(/^Machine Chest Press: new machine$/.test(await P.toast()) && await X.tag() === 'New Machine', 'L-41: a machine added with its name cleared has none: "new machine", and the card says New machine, not the name cleared (REV21-6)', { f, t: await P.toast(), tag: await X.tag() });
      await P.close();
    }
    /* The session that began a second machine, deleted from History, or moved past the next in its edit: the sessions
       after it stay on that machine, never read on the first (REV21-4, NEW-171). Two on the first machine at 200 lb,
       Nov 7 began a second at 120 lb, Nov 14 on it at 125 lb. */
    {
      const seed = `(S, L) => { ${mkS} S.sessions = [mk('m1', '2026-10-24', 200, [10, 10, 9]), mk('m0', '2026-10-31', 200, [11, 10, 10]), mk('m2', '2026-11-07', 120, [11, 11, 10], { nw: true }), mk('m3', '2026-11-14', 125, [11, 11, 10])]; }`;
      const each = P => P.ev(() => (window.__ironlog.IDX().byEx.machPress || []).map(x => [x.sid, x.mk]));
      const hint = P => P.ev(() => window.__strip(0));
      const P = await lifter({ items: [['machPress', 3, 8, 12, 120]], fresh: true, seed, day: '2026-11-18', settings: { autoDone: false } }); const X = H(P);
      await P.ev(() => { const L = window.__ironlog; L.ui.tab = 'history'; L.render(); }); await wait(150);
      await P.tap('#view [data-act="histToggle"][data-id="m2"]', 150); await P.tap('#view [data-act="histDel"][data-id="m2"]', 250); if (await P.modal()) await mOk(P);
      const after = await each(P);
      await start(P);
      ok(JSON.stringify(after) === '[["m1","0"],["m0","0"],["m3","m2"]]' && /^Target, 125\slb: 33\+ total reps · /.test(await hint(P)), 'L-41: the session that began a machine deleted, the session after it stays on that machine and the next workout reads it (33+ at 125 lb), never the first machine\'s 200 lb (NEW-171)', { after, hint: await hint(P) });
      await P.close();
      const Q = await lifter({ items: [['machPress', 3, 8, 12, 120]], fresh: true, seed, day: '2026-11-18', settings: { autoDone: false } }); const Y = H(Q);
      await Y.edit('m2');
      await Q.ev(() => { const L0 = window.__ironlog; if (!document.querySelector('input[data-bind="draftDate"]')) L0.ACT.wkMenu(); const el = document.querySelector('input[data-bind="draftDate"]'); el.value = '2026-11-16'; el.dispatchEvent(new Event('change', { bubbles: true })); if (L0.ui.modal && L0.ui.modal.kind === 'wkmenu') L0.ACT.mClose(); }); await wait(200);
      await Y.finish();
      const moved = await each(Q);
      ok(JSON.stringify(moved) === '[["m1","0"],["m0","0"],["m3","m2"],["m2","m2"]]', 'L-41: moved in its edit past the session after it, that session stays on the machine it began (REV21-4)', moved);
      await Q.close();
    }
    /* Every session of a machine lift names the machine it was done on, so nothing but a pick moves a session to another
       machine (the review of the fixes, REV22-1 to REV22-7): a log saved before (2.69's, its sessions naming none) is
       named as it reads when it is opened, and every session saved names its machine. */
    {
      const marksOf = P => P.ev(() => { const L = window.__ironlog; const xs = L.IDX().byEx.machPress || []; return L.state.sessions.slice().sort((a, b) => (a.date < b.date ? -1 : 1)).filter(q => q.ex.some(b => b.exId === 'machPress')).map(q => [q.id, q.ex.filter(b => b.exId === 'machPress').map(b => b.mc || null).join(), (xs.find(x => x.sid === q.id) || {}).mk]); });
      const hint = P => P.ev(() => window.__strip(0));
      const del = async (P, id) => { await P.ev(() => { const L = window.__ironlog; L.ui.tab = 'history'; L.render(); }); await wait(150); if (!(await P.ev(id => !!document.querySelector(`#view [data-act="histDel"][data-id="${id}"]`), id))) await P.tap(`#view [data-act="histToggle"][data-id="${id}"]`, 150); await P.tap(`#view [data-act="histDel"][data-id="${id}"]`, 250); if (await P.modal()) await mOk(P); };
      const restore = restoreSession;
      const settingsUndo = async P => { await P.ev(() => { const L = window.__ironlog; L.ui.tab = 'settings'; L.render(); }); await wait(150); await toUndo(P); await P.tap('#view [data-act="undo"]', 350); await pageBack(P); };
      // 2.69 left the session that began a machine marked and the ones after it unnamed: the first machine's deleted.
      {
        const seed = `(S, L) => { ${mkS} S.sessions = [mk('m1', '2026-10-24', 120, [11, 11, 10], { nw: true }), mk('m2', '2026-10-31', 125, [11, 11, 10]), mk('m3', '2026-11-07', 125, [11, 11, 10])]; }`;
        const P = await lifter({ items: [['machPress', 3, 8, 12, 120]], fresh: true, seed, movable: true, settings: { autoDone: false } }); const X = H(P);
        const opened = await marksOf(P);
        await del(P, 'm1'); await start(P); await X.sets(0, 125, [8, 8, 7]); await X.finish();
        /* 3.0: the strip names last time by its day and reps; that it was below usual is said behind the target's i (the
           target comes from the last full workout, Nov 7) and on the lift's page, which labels Nov 11 "Below Usual". */
        await X.week('2026-11-18T10:00:00'); await start(P); const why = await P.ev(() => window.__why(0)), page = await P.ev(() => window.__t.lift('machPress').text); const m = await X.sheet();
        ok(JSON.stringify(opened) === '[["m1","","m1"],["m2","","m1"],["m3","","m1"]]' && /^Target, 125\slb: 33\+ total reps · Last, Nov 11: 23 reps · /.test(await hint(P)) && /The target comes from your last full workout, Nov 7; one with fewer sets or reps than usual, or done lighter, does not set one\.$/.test(why) && /Nov 11 Below Usual 125×8, 125×8, 125×7/.test(page) && /Machine Nov 11 · 125\slb × 8\s*✎\s*Add a Machine$/.test(m.text), 'L-41: a 2.69 log is opened as it is, each session read on the machine its marks give; its first session deleted, the lift stays on one machine and a poor day repeats the target (33+ at 125 lb, below usual; REV22-1)', { opened, hint: await hint(P), m: m.text });
        await P.close();
      }
      // A past workout logged while a workout on a machine just added is set aside: on the machine of its own day.
      {
        const seed = `(S, L) => { ${mkS} S.sessions = [mk('m1', '2026-10-31', 200, [11, 11, 10]), mk('m2', '2026-11-07', 200, [12, 11, 11])]; }`;
        const P = await lifter({ items: [['machPress', 3, 8, 12, 120]], fresh: true, seed, settings: { autoDone: false } }); const X = H(P);
        await start(P); await X.sheet(); await addMachine(P, 'Hammer'); await X.sets(0, 120, [10]);
        await P.ev(() => { const L = window.__ironlog; L.ui.tab = 'history'; L.render(); }); await wait(150);
        await P.tap('#view [data-act="pastOpen"]', 250);
        await P.ev(() => { const el = document.querySelector('#modal input[data-pbind="date"]'); el.value = '2026-11-09'; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }); await wait(200);
        await P.tap('#modal [data-act="pastGo"][data-day="0"]', 350);
        const past = { tag: await X.tag(), marks: await P.ev(() => window.__ironlog.state.draft.ex.map(b => [b.nw || null, b.mc || null])), hint: await hint(P) };
        await X.sets(0, 205, [11, 11, 10]); await X.finish();
        const saved = (await marksOf(P)).find(x => x[0] !== 'm1' && x[0] !== 'm2');
        ok(past.tag === null && JSON.stringify(past.marks) === '[[null,null]]' && /^Target, 200\slb: 3\d\+ total reps · /.test(past.hint) && saved && saved[1] === '0' && saved[2] === '0', 'L-41: a past workout logged while a workout on a machine just added is set aside is on the machine of its own day, and saved on it by name (REV22-2)', { past, saved });
        await P.close();
      }
      // A machine added, the lift added again, then Settings' Undo of the machine: no card is left on it.
      {
        const P = await lifter({ items: [['machPress', 3, 8, 12, 120], ['bench', 3, 6, 10, REST_BENCH]], fresh: true, seed: two, settings: { autoDone: false } }); const X = H(P);
        await start(P); await X.sheet(); await addMachine(P, 'Hammer');
        await P.tap('#view [data-act="pickSession"]', 300); await P.page.fill('#pickQ', 'Machine Chest Press'); await wait(250);
        await P.tap('#modal [data-act="pickDo"][data-ex="machPress"]', 300); if ((await P.modal()) && (await P.modal()).kind === 'confirm') await mOk(P);
        await settingsUndo(P);
        const marks = await P.ev(() => window.__ironlog.state.draft.ex.filter(b => b.exId === 'machPress').map(b => [b.nw || null, b.mc || null]));
        ok(JSON.stringify(marks) === '[[null,null],[null,null]]', 'L-41: Undo of a machine added takes it off every card of the lift, the one added since too (REV22-3)', marks);
        await P.close();
      }
      // The session that began a machine restored after training since, and taken out of its session in an edit: no session moves.
      {
        const seed = `(S, L) => { ${mkS} S.sessions = [mk('s1', '2026-10-24', 200, [11, 11, 10]), mk('s2', '2026-10-31', 120, [11, 11, 10], { nw: true })]; S.exercises.find(e => e.id === 'machPress').machines = { 0: 'Cybex', s2: 'Hammer' }; }`;
        const P = await lifter({ items: [['machPress', 3, 8, 12, 120]], fresh: true, seed, movable: true, settings: { autoDone: false } }); const X = H(P);
        await del(P, 's2'); await start(P); await X.sets(0, 200, [12, 11, 11]); await X.finish();
        await restore(P, 's2');
        const after = await marksOf(P);
        ok(after.length === 3 && after[2][1] === '0' && after[2][2] === '0', 'L-41: the session that began a machine restored after a workout on the first machine leaves that workout on the first (REV22-4)', after);
        await P.close();
        // Oct 15 had the bench too, so the edit that takes the press out still saves a session.
        const seed2 = `(S, L) => { ${mkS} const g3 = mk('g3', '2026-10-15', 120, [11, 11, 10], { nw: true }); g3.ex.push({ exId: 'bench', rr: [6, 10], ps: 3, sets: [8, 8, 7].map(r => ({ w: 185 * LB, r, rir: 2, done: true })) }); S.sessions = [mk('g1', '2026-10-01', 200, [11, 11, 10]), mk('g2', '2026-10-08', 200, [12, 11, 11]), g3, mk('g4', '2026-10-22', 125, [11, 11, 10]), mk('g5', '2026-10-29', 130, [11, 11, 10])]; }`;
        const Q = await lifter({ items: [['machPress', 3, 8, 12, 120]], fresh: true, seed: seed2, settings: { autoDone: false } }); const Y = H(Q);
        await Y.edit('g3'); await Q.tap('#view [data-act="bMenu"][data-b="0"]', 200); await Q.tap('#modal [data-act="bMenuDo"][data-op="bDel"]', 300); if (await Q.modal()) await mOk(Q);
        await Y.finish();
        const out = await marksOf(Q);
        ok(JSON.stringify(out.map(x => [x[0], x[2]])) === '[["g1","0"],["g2","0"],["g4","g3"],["g5","g3"]]', 'L-41: the lift taken out of the session that began its machine leaves the sessions after it on that machine (REV22-5)', out);
        await Q.close();
      }
      // A session on the second machine deleted, then the one that began it, then the first restored: back on its machine.
      {
        const seed = `(S, L) => { ${mkS} S.sessions = [mk('g1', '2026-10-01', 200, [11, 11, 10]), mk('g3', '2026-10-15', 120, [11, 11, 10], { nw: true }), mk('g4', '2026-10-22', 125, [11, 11, 10]), mk('g5', '2026-10-29', 130, [11, 11, 10])]; }`;
        const P = await lifter({ items: [['machPress', 3, 8, 12, 120]], fresh: true, seed, settings: { autoDone: false } });
        await del(P, 'g4'); await del(P, 'g3'); await restore(P, 'g4');
        const out = await marksOf(P);
        ok(JSON.stringify(out.map(x => [x[0], x[2]])) === '[["g1","0"],["g4","g3"],["g5","g3"]]', 'L-41: a session restored after the one that began its machine was deleted is back on that machine (REV22-6)', out);
        await P.close();
      }
      /* The session that began a machine deleted, then a past workout logged between it and the sessions after it on a
         machine added there, then the delete undone in Settings: those sessions stay on the machine they were on
         (REV26-3). The first Undo, of the machine added in the workout already saved, says it has nothing to undo and
         changes nothing (REV26-4). */
      {
        const seed = `(S, L) => { ${mkS} S.sessions = [mk('g1', '2026-10-01', 200, [11, 11, 10]), mk('g3', '2026-10-15', 120, [11, 11, 10], { nw: true }), mk('g4', '2026-10-22', 125, [11, 11, 10]), mk('g5', '2026-10-29', 130, [11, 11, 10])]; }`;
        const P = await lifter({ items: [['machPress', 3, 8, 12, 120]], fresh: true, seed, settings: { autoDone: false } }); const X = H(P);
        await del(P, 'g3');
        await P.ev(() => { const L = window.__ironlog; L.ui.tab = 'history'; L.render(); }); await wait(150);
        await P.tap('#view [data-act="pastOpen"]', 250);
        await P.ev(() => { const el = document.querySelector('#modal input[data-pbind="date"]'); el.value = '2026-10-18'; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }); await wait(200);
        await P.tap('#modal [data-act="pastGo"][data-day="0"]', 350);
        await X.sheet(); await addMachine(P, ''); await X.sets(0, 100, [12, 12, 12]); await X.finish();
        const saved = await marksOf(P);
        await settingsUndo(P);
        const first = { toast: await P.toast(), marks: await marksOf(P) };
        for (let i = 0; i < 3 && (await P.ev(() => window.__ironlog.state.sessions.every(q => q.id !== 'g3'))); i++) await settingsUndo(P);
        // The seeded sessions by their ids; the past workout's id is the app's own, which may begin with any letter, g too.
        const SEEDED = ['g1', 'g3', 'g4', 'g5'];
        const out = await marksOf(P), past = out.find(x => !SEEDED.includes(x[0]));
        ok(JSON.stringify(out.filter(x => SEEDED.includes(x[0])).map(x => [x[0], x[2]])) === '[["g1","0"],["g3","g3"],["g4","g3"],["g5","g3"]]' && past && past[2] === past[0], 'L-41: the delete of the session that began a machine undone after a past workout on a machine added before the sessions after it: those sessions stay on the machine they were on, the past workout on its own (REV26-3)', { saved, out });
        ok(/^Nothing to undo/.test(first.toast) && JSON.stringify(first.marks) === JSON.stringify(saved), 'L-41: Undo of a machine added in a past workout already saved says there is nothing to undo, and changes nothing (REV26-4)', first);
        await P.close();
      }
      // A pick in the edit of the first machine's only session is kept.
      {
        const seed = `(S, L) => { ${mkS} S.sessions = [mk('f1', '2026-10-24', 115, [11, 11, 10]), mk('f2', '2026-10-31', 120, [11, 11, 10], { nw: true }), mk('f3', '2026-11-07', 125, [11, 11, 10])]; S.exercises.find(e => e.id === 'machPress').machines = { f2: 'Hammer' }; }`;
        const P = await lifter({ items: [['machPress', 3, 8, 12, 120]], fresh: true, seed, settings: { autoDone: false } }); const X = H(P);
        await X.edit('f1'); await X.sheet(); await P.tap('#modal [data-act="machinePick"][data-k="f2"]', 300); await X.close(); await X.finish();
        const out = await marksOf(P);
        ok(JSON.stringify(out.map(x => [x[0], x[2]])) === '[["f1","f2"],["f2","f2"],["f3","f2"]]', 'L-41: a machine picked in the edit of the first machine\'s only session is the one it is saved on (REV22-7)', out);
        await P.close();
      }
      /* The review of the root rule (REV23): a lift's sessions name a machine only while it is done on machines, a lift
         made a machine lift names its sessions then, and a session from another log never takes this one's first. */
      const mkOf = exId => `const LB = ${LBk}; const mk = (id, date, w, x) => ({ id, date, dayIdx: 0, dayId: 'A', dayName: 'Push', routineId: 'R1', notes: '', ex: [{ exId: '${exId}', rr: [8, 12], ps: 3, sets: [11, 11, 10].map(r => ({ w: w * LB, r, rir: 2, done: true })), ...(x || {}) }] });`;
      // A library machine lift set to Barbell, a session deleted and brought back by Undo: no session names a machine.
      {
        const seed = `(S, L) => { ${mkOf('smithInc')} S.exercises.find(e => e.id === 'smithInc').equip = 'barbell'; S.sessions = [mk('s1', '2026-10-03', 100), mk('s2', '2026-10-10', 100), mk('s3', '2026-10-24', 60, { nw: true }), mk('s4', '2026-10-31', 65), mk('s5', '2026-11-07', 70)]; }`;
        const P = await lifter({ items: [['smithInc', 3, 8, 12, 120]], fresh: true, seed, settings: { autoDone: false } });
        await del(P, 's1'); await P.tap('#toast [data-act="undo"]', 300);
        const named = await P.ev(() => JSON.parse(__stored()).sessions.flatMap(q => q.ex.filter(b => b.exId === 'smithInc').map(b => b.mc || null)));
        await start(P);
        ok(named.length === 5 && named.every(x => x === null) && /^Target, 70\slb: 33\+ total reps · /.test(await hint(P)), 'L-41: a library machine lift set to Barbell, a session deleted and brought back by Undo: none names a machine, and the next target is its last load (33+ at 70 lb; REV23-1)', { named, hint: await hint(P) });
        await P.close();
      }
      // A session deleted before the update, kept in Recently deleted naming no machine, restored: read by its date.
      {
        const seed = `(S, L) => { ${mkOf('machPress')} S.sessions = [mk('a1', '2026-10-10', 200), mk('c1', '2026-10-31', 200)]; S.trash = [{ id: 'a2', kind: 'session', date: '2026-11-10', data: mk('a2', '2026-10-17', 200) }]; }`;
        const P = await lifter({ items: [['machPress', 3, 8, 12, 120]], fresh: true, seed, settings: { autoDone: false } });
        await restore(P, 'a2');
        const back = await P.ev(() => { const L = window.__ironlog; const q = L.state.sessions.find(x => x.id === 'a2'); return [q ? q.ex[0].mc || null : 'gone', ((L.IDX().byEx.machPress || []).find(x => x.sid === 'a2') || {}).mk]; });
        ok(back[1] === '0', 'L-41: a session deleted on 2.69, kept in Recently Deleted naming no machine, restored: it reads on the machine its date gives', back);
        await P.close();
      }
      // A load far off is told against the machine in use, as the target reads it: the first machine picked, its 200 lb
      // is no mix-up; a machine just added has no last time, so 60 lb on it is none either.
      {
        const seed = `(S, L) => { ${mkOf('machPress')} S.sessions = [mk('a1', '2026-10-10', 200), mk('a2', '2026-10-17', 200), mk('b1', '2026-10-24', 120, { nw: true }), mk('c1', '2026-10-31', 125)]; }`;
        const far = async P => (await P.toasts()).filter(t => /is well (above|below) last time/.test(t));
        const P = await lifter({ items: [['machPress', 3, 8, 12, 120]], fresh: true, seed, settings: { autoDone: false } }); const X = H(P);
        await start(P); await X.sheet(); await P.tap('#modal [data-act="machinePick"][data-k="0"]', 300); await X.close();
        await X.sets(0, 200, [11]);
        const picked = await far(P);
        await P.close();
        const Q = await lifter({ items: [['machPress', 3, 8, 12, 120]], fresh: true, seed, settings: { autoDone: false } }); const Y = H(Q);
        await start(Q); await Y.sheet(); await addMachine(Q, ''); await Y.close();
        await Y.sets(0, 60, [11]);
        const added = await far(Q);
        // Still said on the machine in use when a load is far from its last: 60 lb on the second machine, last at 125.
        await Q.close();
        const R = await lifter({ items: [['machPress', 3, 8, 12, 120]], fresh: true, seed, settings: { autoDone: false } }); const Z = H(R);
        await start(R); await Z.sets(0, 60, [11]);
        const kept = await far(R);
        ok(!picked.length && !added.length && kept.length === 1 && /60\slb is well below last time's 125/.test(kept[0]), 'L-41: a load far off is told against the machine in use: none for 200 lb on the first machine picked (its last 200) or 60 lb on one just added (no last time), and 60 lb on the machine last at 125 is', { picked, added, kept });
        await R.close();
      }
      // A dumbbell lift set to Machine, then the session that began its second gym deleted: the session after stays on it.
      {
        const seed = `(S, L) => { ${mkOf('dbRow')} S.sessions = [mk('a1', '2026-10-10', 60), mk('a2', '2026-10-17', 60), mk('b1', '2026-10-24', 40, { nw: true }), mk('c1', '2026-10-31', 45)]; }`;
        const P = await lifter({ items: [['dbRow', 3, 8, 12, 120]], fresh: true, seed, settings: { autoDone: false } });
        await P.page.click('#tabs [data-tab="program"]'); await wait(200);
        // The Exercise Library is a section of Plan; a lift's name opens it, and "Edit Exercise" is a row of its sheet.
        await P.tap('#view [data-sk="program:library"] > summary', 300); await P.page.fill('#libQ', 'One-Arm DB Row'); await wait(400);
        await P.tap('#bLib [data-act="libOne"][data-ex="dbRow"]', 300); await P.tap('#modal [data-act="exEdit"]', 300); await P.page.selectOption('#modal [data-ebind="equip"]', 'machine'); await wait(150);
        await P.tap('#modal [data-act="exSave"]', 300); await shutAll(P);
        await del(P, 'b1');
        const on = await P.ev(() => (window.__ironlog.IDX().byEx.dbRow || []).map(x => [x.sid, x.mk]));
        await start(P);
        ok(JSON.stringify(on) === '[["a1","0"],["a2","0"],["c1","b1"]]' && /^Target, 45\slb: 33\+ total reps · /.test(await hint(P)), 'L-41: a lift set to Machine in the exercise editor, then the session that began its second machine deleted: the session after it stays on that machine (33+ at 45 lb; REV23-4)', { on, hint: await hint(P) });
        await P.close();
      }
    }

    // A card taken out hands its machine to the lift's card left; its Undo takes the mark back with the card, so the
    // Undo of the machine added before leaves no card on it.
    {
      const P = await lifter({ items: [['machPress', 3, 8, 12, 120], ['bench', 3, 6, 10, REST_BENCH]], fresh: true, seed: two, settings: { autoDone: false } }); const X = H(P);
      const marks = () => P.ev(() => window.__ironlog.state.draft.ex.filter(b => b.exId === 'machPress').map(b => [b.nw || null, b.mc || null]));
      await start(P); await X.sheet(); await addMachine(P, 'Hammer');
      await P.tap('#view [data-act="pickSession"]', 300); await P.page.fill('#pickQ', 'Machine Chest Press'); await wait(250);
      await P.tap('#modal [data-act="pickDo"][data-ex="machPress"]', 300); if ((await P.modal()) && (await P.modal()).kind === 'confirm') await mOk(P);
      await P.tap('#view [data-act="bMenu"][data-b="0"]', 200); await P.tap('#modal [data-act="bMenuDo"][data-op="bDel"]', 300); if ((await P.modal()) && (await P.modal()).kind === 'confirm') await mOk(P);
      const handed = await marks();
      await P.tap('#toast [data-act="undo"]', 300);
      const back = await marks();
      await P.ev(() => { const L = window.__ironlog; L.ui.tab = 'settings'; L.render(); }); await wait(150); await toUndo(P); await P.tap('#view [data-act="undo"]', 350); await pageBack(P);
      const none = await marks();
      ok(JSON.stringify(handed) === '[[true,null]]' && JSON.stringify(back) === '[[true,null],[null,null]]' && JSON.stringify(none) === '[[null,null],[null,null]]', 'L-41: a card taken out and put back by Undo takes back the machine it handed the lift\'s other card, so the Undo of that machine leaves no card on it (REV23-6)', { handed, back, none });
      await P.ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); }); await wait(200);
      // The lift's second card, a lift ahead, opened by its line: its strip then says its target.
      const at2 = await P.ev(() => window.__ironlog.state.draft.ex.map(b => b.exId).lastIndexOf('machPress'));
      if (await P.page.$(`#view .block.ah [data-act="bOpen"][data-b="${at2}"]`)) await openLift(P, at2);
      const second = await P.ev(i => window.__strip(i), at2);
      ok(/^Target, \d+\slb: /.test(second) && !/new machine/i.test(second), 'L-41: and the lift\'s second card, added while the machine was, reads the lift\'s target on its machine again, never "New machine" (REV24-7)', second);
      await P.close();
    }
    // The same with another Undo between: the machine added renamed on the card left, then Settings' Undo three times
    // (the name, the card taken out, the machine added): no card is left on a machine (REV24-8).
    {
      const P = await lifter({ items: [['machPress', 3, 8, 12, 120], ['bench', 3, 6, 10, REST_BENCH]], fresh: true, seed: two, settings: { autoDone: false } }); const X = H(P);
      const marks = () => P.ev(() => window.__ironlog.state.draft.ex.filter(b => b.exId === 'machPress').map(b => [b.nw || null, b.mc || null]));
      const undoIn = async () => { await P.ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.ui.tab = 'settings'; L.render(); }); await wait(150); await toUndo(P); await P.tap('#view [data-act="undo"]', 350); await pageBack(P); };
      await start(P); await X.sheet(); await addMachine(P, 'Hammer');
      await P.tap('#view [data-act="pickSession"]', 300); await P.page.fill('#pickQ', 'Machine Chest Press'); await wait(250);
      await P.tap('#modal [data-act="pickDo"][data-ex="machPress"]', 300); if ((await P.modal()) && (await P.modal()).kind === 'confirm') await mOk(P);
      await P.tap('#view [data-act="bMenu"][data-b="0"]', 200); await P.tap('#modal [data-act="bMenuDo"][data-op="bDel"]', 300); if ((await P.modal()) && (await P.modal()).kind === 'confirm') await mOk(P);
      await X.sheet(1); await X.pencil('new'); await X.save('Hammer 2');
      const renamed = await marks();
      for (let k = 0; k < 3; k++) await undoIn();
      const none = await marks();
      ok(JSON.stringify(renamed) === '[[true,null]]' && JSON.stringify(none) === '[[null,null],[null,null]]', 'L-41: with the machine added renamed on the card left between, three Undos (the name, the card taken out, the machine added) leave no card on a machine (REV24-8)', { renamed, none });
      await P.close();
    }
    // The lift added again, the first card (nothing done) taken out: the sets stay on the machine added.
    {
      const P = await lifter({ items: [['machPress', 3, 8, 12, 120], ['bench', 3, 6, 10, REST_BENCH]], fresh: true, seed: two, movable: true, settings: { autoDone: false } }); const X = H(P);
      await start(P); await X.sheet(); await addMachine(P, 'Hammer');
      await P.tap('#view [data-act="pickSession"]', 300); await P.page.fill('#pickQ', 'Machine Chest Press'); await wait(250);
      await P.tap('#modal [data-act="pickDo"][data-ex="machPress"]', 300); if ((await P.modal()) && (await P.modal()).kind === 'confirm') await mOk(P);
      const bi = await P.ev(() => window.__ironlog.state.draft.ex.map(b => b.exId).lastIndexOf('machPress'));
      await X.sets(bi, 100, [10, 10, 9]);
      await P.tap('#view [data-act="bMenu"][data-b="0"]', 200); await P.tap('#modal [data-act="bMenuDo"][data-op="bDel"]', 300); if ((await P.modal()) && (await P.modal()).kind === 'confirm') await mOk(P);
      // Its card, done, is folded: the mark it carries is read from the workout.
      const marks = await P.ev(() => window.__ironlog.state.draft.ex.filter(b => b.exId === 'machPress').map(b => [b.nw || null, b.mc || null]));
      await X.finish();
      await X.week('2026-11-18T10:00:00'); await start(P);
      ok(JSON.stringify(marks) === '[[true,null]]' && await X.tag() === 'Hammer' && /^Target, 100\slb: 30\+ total reps · /.test(await P.ev(() => window.__strip(0))), 'L-41: the lift added again stays on the machine added when the first card is taken out, and next week is on Hammer, read from its 100 lb (REV21-7)', { marks, next: await X.tag() });
      await P.close();
    }
  }

  /* ---------- L-42: a target line says "Today" only on its own day; a past workout's, or one left open from an
     earlier day, says "Target" ---------- */
  if (run('L-42')) {
    const hint = X => X.ev(() => window.__target(0));
    const P = await lifter({ movable: true, settings: { autoDone: false } });
    await P.ev(() => { const L = window.__ironlog; L.ui.tab = 'history'; L.render(); }); await wait(150);
    await P.tap('#view [data-act="pastOpen"]', 250);
    await P.tap('#modal [data-act="pastGo"][data-day="0"]', 300);
    const past = await hint(P), pastDate = (await P.draft()).date;
    // 3.0: the strip over the sets says "Target, 185 lb" over what the sets are to give, on a past day and on today alike.
    ok(pastDate === '2026-11-10' && /^Target, \d+\slb: \d+\+ total reps$/.test(past), 'L-42: a past workout\'s target begins "Target", never "Today"', { pastDate, past });
    await P.tap('#view [data-act="discard"]', 250); if (await P.modal()) await mOk(P);
    await start(P);
    let now = await hint(P);
    ok(/^Target, \d+\slb: \d+\+ total reps$/.test(now), 'L-42: today\'s workout\'s target begins "Target" too (3.0: one word on every day; "Today:" in 2.98)', now);
    await P.tap(tick(0, 0), 250);
    // The strip counts a set done toward its target ("8 of 24 reps"), so it is read with that set done on both days.
    now = await hint(P);
    await P.ev(() => window.__setClock('2026-11-14T10:00:00')); await P.ev(() => window.__ironlog.render()); await wait(150);
    const later = await hint(P), d = await P.draft();
    ok(d.date === DAY && later === now.replace(/^Today:/, 'Target:'), 'L-42: the same workout opened three days later keeps its targets, its line beginning "Target:"', { date: d.date, later, now });
    await P.close();
  }

  /* ---------- L-43: a lift added to a freestyle workout opens with the sets of its own last full session; a routine
     the lifter does not follow (freestyle mode) gives it nothing ---------- */
  if (run('L-43')) {
    /* The UAT's freestyler (UAT-3, UAT-9): Today in freestyle mode, the routine in use holding the bench at 4 sets, his
       own last bench 185 x 10, 10, 10 in a freestyle session. + Add Exercise brings the bench with his 3 sets, the
       target over them, and Finish with all 3 ticked asks nothing about sets not done. */
    const LBk = 0.45359237;
    const seed = `(S, L) => { const LB = ${LBk}; S.settings.todayStart = 'free'; S.sessions = [{ id: 'f1', date: '2026-11-07', dayIdx: 0, dayId: null, dayName: 'Freestyle', routineId: '', free: true, notes: '', deload: false, light: false, ex: [{ exId: 'bench', rr: [6, 10], sets: [10, 10, 10].map(r => ({ w: 185 * LB, r, rir: 2, done: true })) }] }]; }`;
    const P = await lifter({ items: [['bench', 4, 6, 10, REST_BENCH]], fresh: true, seed, movable: true, settings: { autoDone: false } });
    await P.page.click('#tabs [data-tab="today"]'); await wait(120);
    await P.tap('#view .hero [data-act="startFree"]', 300);
    await P.ev(() => { const L = window.__ironlog; L.openModal({ kind: 'picker', mode: 'addBlock', title: 'Add Exercise to Session', q: '', m: '' }); }); await wait(200);
    await P.tap('#modal [data-act="pickDo"][data-ex="bench"]', 300);
    const rows = await P.rows(0), hint = await P.ev(() => window.__target(0));
    ok(rows.length === 3 && hint === 'Target, 195 lb: 6+ a set', 'L-43: the bench added to a freestyle workout opens with its own last session\'s 3 sets (10, 10, 10 at 185 lb, so a step up), not the 4 of a routine not followed', { rows: rows.length, hint });
    for (const k of [0, 1, 2]) await P.tap(tick(0, k), 200);
    await P.tap('#view [data-act="finish"]', 300);
    const m = await P.modal();
    ok(m && m.kind === 'recap', 'L-43: Finish with every row ticked asks nothing about sets not done', m && { kind: m.kind, title: m.title, text: m.text.slice(0, 160) });
    await P.ev(() => window.__ironlog.ACT.mClose()); await wait(150); await P.ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); }); await wait(150);
    const done = await P.ev(() => { const x = window.__ironlog.state.sessions.find(q => q.id !== 'f1'); return x ? x.ex[0].sets.map(q => q.r) : null; });
    await P.ev(() => window.__setClock('2026-11-14T10:00:00')); await P.ev(() => window.__ironlog.render()); await wait(150);
    await P.tap('#view .hero [data-act="startFree"]', 300);
    await P.ev(() => { const L = window.__ironlog; L.openModal({ kind: 'picker', mode: 'addBlock', title: 'Add Exercise to Session', q: '', m: '' }); }); await wait(200);
    await P.tap('#modal [data-act="pickDo"][data-ex="bench"]', 300);
    const next = await P.ev(() => window.__target(0));
    const sum = (done || []).reduce((a, r) => a + r, 0);
    ok(done && done.length === 3 && next === `Target, 195 lb: ${sum + 1}+ total reps` && (await P.rows(0)).length === 3, 'L-43: the 3 sets done set the next target, three days later, over 3 sets again', { done, next });
    await P.close();
    // A guard: a lifter following the routine adds the bench on the same blank workout and gets the routine's 4 sets.
    const seedPlan = seed.replace("S.settings.todayStart = 'free'; ", '');
    const Q = await lifter({ items: [['bench', 4, 6, 10, REST_BENCH]], fresh: true, seed: seedPlan, settings: { autoDone: false } });
    await Q.ev(() => window.__ironlog.ACT.startFree({ dataset: {} })); await wait(300);
    await Q.ev(() => { const L = window.__ironlog; L.openModal({ kind: 'picker', mode: 'addBlock', title: 'Add Exercise to Session', q: '', m: '' }); }); await wait(200);
    await Q.tap('#modal [data-act="pickDo"][data-ex="bench"]', 300);
    ok((await Q.rows(0)).length === 4, 'L-43: (guard) a lifter following the routine gets the bench\'s 4 sets from it in a blank workout', (await Q.rows(0)).length);
    await Q.close();
  }

  /* ---------- L-44: the RIR check is offered only to a lifter who rates his sets: it measures his calls, so one who
     makes none is never asked for a set to failure ---------- */
  if (run('L-44')) {
    // Three sessions of a machine press, each set rated (o.rir 2) or each left blank (null), then today's workout.
    const lifts = rir => {
      const LBk = 0.45359237;
      return `(S, L) => { const LB = ${LBk}; S.sessions = ['2026-10-28', '2026-11-01', '2026-11-07'].map((date, i) => ({ id: 'm' + i, date, dayIdx: 0, dayId: 'A', dayName: 'Push', routineId: 'R1', notes: '', ex: [{ exId: 'machPress', rr: [8, 12], ps: 3, sets: [10, 10, 9].map(r => ({ w: 150 * LB, r, rir: ${rir}, done: true })) }] })); }`;
    };
    const due = X => X.ev(() => { const el = document.querySelector('#blk-0 .caldue'); return el ? el.innerText.replace(/\s+/g, ' ').trim() : ''; });
    const P = await lifter({ items: [['machPress', 3, 8, 12, 120]], fresh: true, seed: lifts('null'), settings: { autoDone: false } });
    await start(P);
    const blank = await due(P);
    ok(blank === '', 'L-44: a lifter who never rated a set is not offered the RIR check', blank);
    await P.close();
    const Q = await lifter({ items: [['machPress', 3, 8, 12, 120]], fresh: true, seed: lifts(2), settings: { autoDone: false } });
    await start(Q);
    const rated = await due(Q);
    ok(/^Time for an RIR check: take one set here to failure\./.test(rated), 'L-44: (guard) a lifter who rated his sets in 3 sessions is offered it, as before', rated);
    await Q.close();
  }

  /* ---------- L-45: a load is stored with the unit it was entered in, on every way a load gets into a row, and every
     screen quotes it as entered, in that unit (2.73; the full review's L01-1, L4-4 and L4-15 b) ---------- */
  if (run('L-45')) {
    const near = (a, b) => Math.abs(a - b) < 1e-9;
    const finish = async X => { await X.tap('#view [data-act="finish"]', 300); for (let k = 0; k < 6; k++) { const m = await X.modal(); if (!m) break; if (asks(m)) await mOk(X); else { await X.ev(() => window.__ironlog.ACT.mClose()); await wait(150); } } };
    // What a set holds: its load in the unit it names (kg, or lb), that unit, and its marks.
    const held = q => ({ v: q.w == null ? null : Math.round((q.u === 'lb' ? q.w / LB : q.w) * 1e6) / 1e6, u: q.u === undefined ? null : q.u, warm: !!q.warm, drop: !!q.drop, cal: !!q.cal, r: q.r });
    /* Typed in a row, from 0.05 to 1,000 in each unit, on the bench in lb and then marked kg: kept as typed with the
       field's unit, and the field shows the number typed when the screen is drawn again. Shown to a tenth, 61.25 read
       61.3 there and in every list, and 0.05 read 0.1; with no unit stored, the unit was read back from the number. */
    {
      const SWEEP = [0.05, 0.25, 1.25, 2.35, 12.5, 61.25, 102.5, 225, 999.95, 1000];
      const P = await lifter();
      await start(P);
      const got = [];
      for (const u of ['lb', 'kg']) {
        if (u === 'kg') await toUnit(P, 0, 'kg');
        for (const v of SWEEP) {
          await P.page.fill(field('w', 0, 0), String(v)); await wait(80);
          await P.ev(() => window.__ironlog.render()); await wait(40);
          got.push(await P.ev(([u, v]) => { const s = window.__ironlog.state.draft.ex[0].sets[0]; const f = document.querySelector('#view input[data-f="w"][data-b="0"][data-s="0"]'); return { u, v, w: s.w, su: s.u === undefined ? null : s.u, shown: f ? f.value : null }; }, [u, v]));
        }
      }
      const bad = got.filter(x => x.su !== x.u || !near(x.w, x.u === 'lb' ? x.v * LB : x.v) || x.shown !== String(x.v));
      ok(!bad.length, 'L-45: a load typed in a row, 0.05 to 1,000, on the bench in lb and then in kg: stored as typed, with the field\'s unit, and the field shows the number typed', bad);
      await P.close();
    }
    // The same loads through Type or dictate sets, each named in its unit on the bench in lb: stored as typed, with the
    // unit typed.
    {
      const SWEEP = [0.05, 0.25, 1.25, 2.35, 12.5, 61.25, 102.5, 225, 999.95, 1000];
      const got = [];
      const P = await lifter();
      await start(P);
      for (const u of ['lb', 'kg'])
        for (const v of SWEEP) {
          // Its rows all done, the bench folds; opened again, as a lifter opens it.
          if (await P.ev(() => !!document.querySelector('#view [data-act="bOpen"][data-b="0"]'))) await P.tap('#view [data-act="bOpen"][data-b="0"]', 200);
          await P.tap('#view [data-act="bMenu"][data-b="0"]', 120); await P.tap('#modal [data-act="bMenuDo"][data-op="bQuick"]', 150);
          await P.page.fill('#qTxt', `${v} ${u} x 5`); await P.tap('#modal [data-act="qFill"]', 200);
          // A load far off from last time is asked about before it is ticked; answered as typed.
          for (let k = 0; k < 3; k++) { const m = await P.modal(); if (!m) break; if (asks(m)) await mOk(P); else { await P.ev(() => window.__ironlog.ACT.mClose()); await wait(100); } }
          // Each fills the next row (the rows before it are done), so the k-th typed is row k.
          got.push(await P.ev(([u, v, k]) => { const L = window.__ironlog; const b = L.state.draft.ex[0]; const q = b.sets[k]; const out = q && q.r === 5 ? { u, v, w: q.w, su: q.u === undefined ? null : q.u } : { u, v, none: true, at: b.sets.map(x => [x.w, x.r, x.done]) };
            L.act(() => { for (const x of b.sets) if (x.r === 5) x.done = true; }, { inProgress: true });
            return out; }, [u, v, got.length]));
          await wait(100);
        }
      const bad = got.filter(x => x.none || x.su !== x.u || !near(x.w, x.u === 'lb' ? x.v * LB : x.v));
      ok(!bad.length, 'L-45: the same loads, 0.05 to 1,000, typed with their unit in Type or Dictate Sets on the bench in lb: stored as typed, with the unit typed', bad);
      await P.close();
    }
    /* Every other way a load gets into a row, on the bench marked kg in the lb app and on the raises in lb: a grey load
       ticked, Type or Dictate Sets, the RIR check, a warm-up and a drop set added, minus and plus, Log them as shown,
       and an edit from History; then History, the next workout's Last column, a switch of the bench's unit and its Undo
       quote every set as entered. */
    {
      const P = await lifter({ movable: true, settings: { autoDone: false } });
      // An exercise with every set done folds; opened again, as a lifter opens it.
      const unfold = async b => { if (await P.ev(b => !!document.querySelector(`#view [data-act="bOpen"][data-b="${b}"]`), b)) await P.tap(`#view [data-act="bOpen"][data-b="${b}"]`, 250); };
      await start(P);
      await toUnit(P, 0, 'kg');
      await P.page.fill(field('w', 0, 0), '83.75'); await P.page.fill(field('r', 0, 0), '8'); await P.tap(tick(0, 0));
      await P.page.fill(field('r', 0, 1), '8'); await P.tap(tick(0, 1));
      await P.tap('#view [data-act="bMenu"][data-b="0"]', 150); await P.tap('#modal [data-act="bMenuDo"][data-op="bQuick"]', 200);
      await P.page.fill('#qTxt', '185 lb x 6'); await P.tap('#modal [data-act="qFill"]', 300);
      await unfold(0);
      await P.tap('#view [data-act="bMenu"][data-b="0"]', 150); await P.tap('#modal [data-act="bMenuDo"][data-op="bCal"]', 200);
      await P.page.fill('#calW', '81.25'); await P.page.fill('#calAt', '8'); await P.page.selectOption('#calPred', '2'); await P.page.fill('#calTot', '10');
      await P.tap('#modal [data-act="calSave"]', 300);
      await unfold(0);
      await P.tap('#view [data-act="bMenu"][data-b="0"]', 150); await P.tap('#modal [data-act="bMenuDo"][data-op="wAdd"]', 300);
      await unfold(0);
      const wi = await P.ev(() => window.__ironlog.state.draft.ex[0].sets.findIndex(x => x.warm));
      await P.page.fill(field('r', 0, wi), '8'); await P.tap(tick(0, wi));
      await unfold(0);
      await P.tap(btn('dropAdd', 0), 300);
      await unfold(0);
      const di = await P.ev(() => window.__ironlog.state.draft.ex[0].sets.findIndex(x => x.drop));
      await P.page.fill(field('r', 0, di), '10'); await P.tap(tick(0, di));
      await unfold(1);
      await P.tap(`${btn('sStep', 1, 0)}[data-sf="w"][data-d="1"]`, 250);
      const plus = await P.ev(() => { const q = window.__ironlog.state.draft.ex[1].sets[0]; return { w: q.w, u: q.u }; });
      await P.page.fill(field('r', 1, 0), '12'); await P.tap(tick(1, 0));
      await unfold(1);
      // "Mark All Done" with a set left logs it as shown (3.0: one button and no question; "Done", then "Log Them as Shown", in 2.98).
      await P.tap(btn('markAll', 1), 250);
      const draft = await P.ev(() => window.__ironlog.state.draft.ex.map(b => b.sets.map(q => ({ w: q.w, u: q.u, warm: q.warm, drop: q.drop, cal: q.cal, r: q.r, done: q.done }))));
      await finish(P);
      const saved = await P.ev(() => window.__ironlog.state.sessions.find(x => x.date === '2026-11-11'));
      const bench = saved ? saved.ex[0].sets.map(held) : [], raise = saved ? saved.ex[1].sets.map(held) : [];
      const has = (xs, o) => xs.some(x => Object.entries(o).every(([k, v]) => x[k] === v));
      ok(saved && has(bench, { v: 83.75, u: 'kg', r: 8, warm: false }) && bench.filter(x => x.v === 83.75 && x.u === 'kg').length === 2 && has(bench, { v: 185, u: 'lb', r: 6 }) && has(bench, { v: 81.25, u: 'kg', cal: true, r: 10 }) &&
        bench.filter(x => x.warm).length === 1 && bench.filter(x => x.warm).every(x => x.u === 'kg' && x.v > 0) && bench.filter(x => x.drop).length === 1 && bench.filter(x => x.drop).every(x => x.u === 'kg' && x.v > 0),
        'L-45: on the bench in kg, 83.75 typed, the next set ticked at its grey 83.75, "185 lb x 6" typed in Type or Dictate Sets, the RIR check at 81.25, a warm-up and a drop set added: each saved with its load as entered and its unit (kg, kg, lb, kg, kg, kg)', { bench, draft: draft[0] });
      ok(near(plus.w, 25 * LB) && plus.u === 'lb' && raise.length === 2 && raise.every(x => x.u === 'lb') && has(raise, { v: 25, u: 'lb', r: 12 }),
        'L-45: on the raises in lb, plus from the grey 20 is the 25 lb dumbbell, kept as 25 lb, and the set Log them as shown takes is kept in lb too', { plus, raise });
      const histText = X => X.ev(sid => { const L = window.__ironlog; L.ui.tab = 'history'; L.ui.histOpen = sid; L.render(); const el = document.querySelector(`#h-${sid} [data-act="histToggle"][aria-expanded="true"]`) ? document.getElementById(`h-${sid}`) : null; return el ? el.innerText.replace(/\s+/g, ' ') : ''; }, saved && saved.id);
      const h1 = await histText(P);
      ok(/83\.75\skg×8/.test(h1) && /185\slb×6/.test(h1) && /81\.25\skg×10/.test(h1) && !/83\.8|81\.3/.test(h1), 'L-45: History quotes each as entered, in its unit: 83.75 kg×8, 185 lb×6, 81.25 kg×10 (the RIR check)', h1);
      // An edit from History: the first set's load changed to 82.5 in the bench's unit, kg; every other set keeps its unit.
      await P.tap(`#view [data-act="histEdit"][data-id="${saved.id}"]`, 300);
      const ei = await P.ev(() => window.__ironlog.state.draft.ex[0].sets.findIndex(x => !x.warm && Math.abs(x.w - 83.75) < 1e-9));
      await unfold(0);
      await P.page.fill(field('w', 0, ei), '82.5'); await wait(100);
      await finish(P);
      const ed = await P.ev(id => window.__ironlog.state.sessions.find(x => x.id === id), saved.id);
      const eb = ed ? ed.ex[0].sets.map(held) : [];
      ok(ed && has(eb, { v: 82.5, u: 'kg', r: 8 }) && has(eb, { v: 83.75, u: 'kg', r: 8 }) && has(eb, { v: 185, u: 'lb', r: 6 }) && has(eb, { v: 81.25, u: 'kg', cal: true }) && ed.ex[1].sets.every(q => q.u === 'lb'),
        'L-45: edited from History, the set changed to 82.5 is kept in kg, the field\'s unit, and every set left alone keeps its own unit, 185 lb too', eb);
      // The next day: the bench's Last line quotes last time's sets as entered, in the bench's unit or with theirs named.
      await P.ev(() => window.__setClock('2026-11-12T10:00:00'));
      await start(P);
      const cells = X => X.ev(() => window.__ironlog.state.draft.ex[0].last || '');
      const kgCells = await cells(P);
      await toUnit(P, 0, 'lb');
      const lbCells = await cells(P);
      const stored = await P.ev(id => window.__ironlog.state.sessions.find(x => x.id === id).ex[0].sets.map(q => [q.w, q.u]), saved.id);
      await P.tap('#toast [data-act="undo"]', 300);
      const backCells = await cells(P);
      const unit = await P.ev(() => window.__ironlog.state.exercises.find(x => x.id === 'bench').unit || null);
      ok(/ 82\.5×8/.test(kgCells) && / 83\.75×8/.test(kgCells) && / 185\slb×6/.test(kgCells) && !/83\.8/.test(kgCells), 'L-45: the next day, on the bench in kg, Last quotes 82.5×8, 83.75×8 and 185 lb×6', kgCells);
      ok(/ 82\.5\skg×8/.test(lbCells) && / 83\.75\skg×8/.test(lbCells) && / 185×6/.test(lbCells) && JSON.stringify(stored) === JSON.stringify(ed.ex[0].sets.map(q => [q.w, q.u])),
        'L-45: the bench switched to lb, Last quotes 82.5 kg×8, 83.75 kg×8 and 185×6, each set stored as it was', { lbCells, stored });
      ok(unit === 'kg' && JSON.stringify(backCells) === JSON.stringify(kgCells), 'L-45: Undo puts the bench back in kg, and Last as it was', { unit, backCells });
      await P.close();
    }
    /* A load far from last time's says last time's as it was entered: 100 kg last week on the bench, now in lb, and 45
       typed: "45 lb is well below last time's 100 kg", never "220.5". */
    {
      const P = await lifter({ seed: `(S, L) => { S.sessions[0].ex[0].sets.forEach(q => { q.w = 100; q.u = 'kg'; }); }`, settings: { autoDone: false } });
      await start(P);
      await P.page.fill(field('w', 0, 0), '45'); await P.page.fill(field('r', 0, 0), '8'); await P.tap(tick(0, 0), 300);
      const said = (await P.toasts()).find(t => /last time/.test(t)) || '';
      ok(/^45\slb is well below last time's 100\skg\./.test(said), 'L-45: a load far from last time\'s quotes last time\'s as entered, in its unit: "45 lb is well below last time\'s 100 kg"', await P.toasts());
      await P.close();
    }
    /* Minus and plus on the dumbbells of Your gym in the other unit from the lift's (the full review's L4-4): each step is
       one of the gym's dumbbells, kept as that dumbbell in its own unit (25 lb, never 11.34 kg; 12 kg, never 12.002 kg). */
    for (const [app, gym, step] of [['kg', { u: 'lb', db: { lo: 5, hi: 100, st: 5 } }, 5], ['lb', { u: 'kg', db: { lo: 2, hi: 50, st: 2 } }, 2]]) {
      const P = await lifter({ items: [['dbLateral', 3, 10, 15, REST_RAISE]], settings: { unit: app, autoDone: false, gym } });
      await start(P);
      const seen = [];
      for (const d of [1, 1, -1, -1, -1]) {
        await P.tap(`${btn('sStep', 0, 0)}[data-sf="w"][data-d="${d}"]`, 250);
        seen.push(await P.ev(() => { const q = window.__ironlog.state.draft.ex[0].sets[0]; return { w: q.w, u: q.u === undefined ? null : q.u }; }));
      }
      const k = gym.u === 'lb' ? LB : 1;
      const rungs = seen.map(x => x.w / k);
      ok(seen.every(x => x.u === gym.u && near(x.w / k, Math.round(x.w / k)) && Math.round(x.w / k) % step === 0) && rungs[0] < rungs[1] && rungs[2] < rungs[1] && rungs[4] < rungs[3],
        `L-45: the app in ${app}, Your Gym's dumbbells in ${gym.u}: plus twice and minus three times on the raises, each load one of the gym's dumbbells, kept exactly in ${gym.u}`, seen);
      await P.close();
    }
  }

  /* ---------- L-46: a session's machine changes only by a pick, on every way the log changes (2.74; the full
     review's L3-5, L4-5 and L4-12) ---------- */
  /* One log, one lift on three machines, as logs hold them: Oct 1 and 8 saved before sessions named their machine (the
     first machine, "Cybex"), Oct 15 marked New machine with Oct 22 after it unnamed (the second, no name), Oct 29 a
     machine added and named "Hammer" with Nov 5 on it, then Nov 8 back on the second and Nov 10 on the first, each by
     name. Every change below is made as a lifter makes it; after each, every session is on the machine it was on, but
     the one a pick moved. */
  if (run('L-47')) {
    // L-47 (2.78.2, 2026-11-25: several machines for one lift, the machine written into each session's
    // note): a machine, cable or Smith lift's note sheet holds the machine's name and how it is set above the note,
    // kept with the machine, the note taking the typing (REV34-1: a note typed at once went into the name); the card
    // then says them under the lift's head, carried to the next session on it, and a setup typed for a machine with no
    // name is said too (REV34-2); a machine with nothing said of it has no line; a free weight's note has no machine;
    // the day's note has no Use again.
    const ok47 = okAs('L-47');
    const P = await lifter({ items: [['latPulldown', 3, 8, 12, 120], ['dbLateral', 2, 10, 15, 60]], movable: true, seed: `(S, L) => { S.sessions[0].ex[1].note = 'Slow on the way down'; }` });
    await start(P);
    const line = b => P.ev(b => { const e = document.querySelector(`#blk-${b} .mcline`); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; }, b);
    ok47(!(await line(0)) && !(await line(1)), 'a machine lift with no machine named, and a free weight, have no machine line', { a: await line(0), b: await line(1) });
    /* 3.0: a machine's name and how it is set are typed in its own sheet (⋯, "Weight and Equipment", Machine, its pencil),
       one save and one Undo step, and the note's sheet keeps how it is set ("Every Time") above the day's note. */
    const nameMachine = async (b, name, setup) => {
      await P.tap(btn('bMenu', b), 200); await P.tap('#modal [data-act="bMenuDo"][data-op="equipOpen"]', 250); await P.tap('#modal [data-act="machineOpen"]', 250);
      await P.tap('#modal .mcpen', 250); await P.page.fill('#mcName', name); await P.page.fill('#mcSet', setup); await P.tap('#modal [data-act="machineNameSave"]', 300); await shutAll(P);
    };
    // The free weight's note: no machine to name, and last time's note shown as it was, without Use again.
    await openLift(P, 1);
    const lnote = await P.ev(() => { const e = document.querySelector('#blk-1 .lnote'); return e ? { t: e.innerText.replace(/\s+/g, ' ').trim(), reuse: !!e.querySelector('[data-act="noteReuse"]') } : null; });
    ok47(lnote && /^Your note from Nov 7: Slow on the way down$/.test(lnote.t) && !lnote.reuse, 'last time\'s note shows as "Your note from" its day, with no Use again (2.78.1: Use again copied it in)', lnote);
    await P.tap(btn('bNote', 1), 250);
    ok47(!(await P.ev(() => !!document.getElementById('mcName'))), 'a free weight\'s note sheet has no machine to name');
    await P.ev(() => window.__ironlog.ACT.mClose()); await wait(150);
    // The machine lift's note: the machine's two fields, then the day's note, which takes the typing.
    await P.tap(btn('bNote', 0), 250);
    const sheet = await P.ev(() => ({ name: !!document.getElementById('mcName'), set: !!document.getElementById('mcSet'), focus: document.activeElement && document.activeElement.id, text: document.querySelector('#modal .sheet').innerText.replace(/\s+/g, ' ') }));
    ok47(!sheet.name && sheet.set && sheet.focus === 'mNote' && sheet.text.trim() === 'Note ✕ Lat Pulldown Every Time Only Today Shown next time too, until you write another. Pictures stay on this phone. + Picture Save Cancel', 'a machine lift\'s note sheet holds how its machine is set, "Every Time", above the day\'s note, "Only Today", which takes the typing; the machine\'s name is not typed there (2.78.2 as first built focused the name: a note typed at once became the machine\'s name)', sheet);
    // A setup typed with no name: said on the card, and the message says what changed (REV34-2).
    await P.page.fill('#mcSet', 'Pin 7'); await P.tap('#modal [data-act="noteSave"]', 300);
    const setOnly = { line: await line(0), toast: await P.toast() };
    ok47(setOnly.line === 'Setup: Pin 7' && setOnly.toast === 'Setup saved', 'a setup typed for a machine with no name: the card says it, and the message says the setup was saved (as first built: shown nowhere, "Machine name removed")', setOnly);
    await P.ev(() => window.__ironlog.ACT.undo()); await wait(250);
    ok47((await line(0)) === '', 'Undo takes the setup back, and with nothing said of the machine the card has no line', await line(0));
    await P.tap(btn('bNote', 0), 250);
    await P.page.fill('#mNote', 'Felt strong');
    await P.tap('#modal [data-act="noteSave"]', 300);
    await nameMachine(0, 'Panatta circular', 'Seat 4, wide handle');
    const saved = await P.ev(() => { const L = window.__ironlog, e = L.state.exercises.find(x => x.id === 'latPulldown'); return { names: e.machines || null, sets: e.machineSet || null, note: L.state.draft.ex[0].note }; });
    ok47(saved.names && Object.values(saved.names)[0] === 'Panatta circular' && saved.sets && Object.values(saved.sets)[0] === 'Seat 4, wide handle' && saved.note === 'Felt strong', 'saved: the machine keeps its name and setup, the session its own note', saved);
    ok47((await line(0)) === 'Machine: Panatta circular · Seat 4, wide handle', 'the card names the machine and how it is set, under the lift\'s head', await line(0));
    const toast = await P.toast();
    ok47(toast === 'Named Panatta circular', 'saying which machine it is now, with Undo', toast);
    // Undo takes the machine's name and setup back in one step, the note staying.
    await P.ev(() => window.__ironlog.ACT.undo()); await wait(250);
    const undone = await P.ev(() => { const L = window.__ironlog, e = L.state.exercises.find(x => x.id === 'latPulldown'); return { names: e.machines || null, sets: e.machineSet || null, note: L.state.draft.ex[0].note }; });
    ok47(!undone.names && !undone.sets && undone.note === 'Felt strong', 'Undo takes the machine\'s name and setup back in one step, the day\'s note staying', undone);
    await nameMachine(0, 'Panatta circular', 'Seat 4, wide handle');
    // The next session on the lift: the same machine, named, with its setup, and no name typed.
    await P.ev(() => { const L = window.__ironlog, d = L.state.draft; for (const b of d.ex) for (const x of b.sets) { x.w = x.w || 50; x.r = 10; x.done = true; } d._rampAsked = true; d._leftAsked = true; L.ACT.finishNow(); }); await wait(300);
    await P.ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); }); await wait(150);
    await P.ev(() => window.__setClock('2026-11-13T10:00:00'));
    await start(P);
    const next = await line(0);
    ok47(next === 'Machine: Panatta circular · Seat 4, wide handle', 'the next session on the lift names the same machine and its setup, nothing typed', next);
    const m2 = await P.ev(() => document.getElementById('mNote') === null);
    await P.tap(btn('bNote', 0), 250);
    const f2 = await P.ev(() => ({ set: document.getElementById('mcSet').value, focus: document.activeElement && document.activeElement.id }));
    await P.ev(() => window.__ironlog.ACT.mClose()); await wait(150);
    // The name, where it is typed in 3.0: the machine's own sheet, opened by its pencil.
    await P.tap('#view .mcline [data-act="machineOpen"]', 250); await P.tap('#modal .mcpen', 250);
    f2.name = await P.ev(() => document.getElementById('mcName').value);
    await shutAll(P);
    ok47(m2 && f2.name === 'Panatta circular' && f2.set === 'Seat 4, wide handle' && f2.focus === 'mNote', 'its note sheet holds the machine as it is, and the day\'s note is focused now the machine has a name', f2);
    // The Machine sheet lists it with its setup; another machine added has its own line, with no setup.
    await P.tap('#view .mcline [data-act="machineOpen"]', 250);
    const list = await P.ev(() => [...document.querySelectorAll('#modal .mcrow')].map(r => r.innerText.replace(/\s+/g, ' ').trim()));
    ok47(list.length === 1 && /^Panatta circular Seat 4, wide handle · Nov 11/.test(list[0]), 'the Machine sheet lists the machine by its name, its setup, then its last session', list);
    await addMachine(P, 'Hammer Strength');
    await P.ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); }); await wait(150);
    ok47((await line(0)) === 'Machine: Hammer Strength', 'another machine picked is named on its own, with no setup until one is typed', await line(0));
    await P.close();

    // Kept as stored: a save before setups loads as it was, a setup survives being read again, and two logs joined
    // keep each machine's setup, machine by machine.
    const Q = await lifter({ items: [['latPulldown', 3, 8, 12, 120]] });
    const kept = await Q.ev(() => {
      const L = window.__ironlog;
      const e = { ...L.state.exercises.find(x => x.id === 'latPulldown') };
      const plain = L.normalize(JSON.parse(JSON.stringify(L.state))).exercises.find(x => x.id === 'latPulldown');
      const withSet = L.normalize({ ...JSON.parse(JSON.stringify(L.state)), exercises: L.state.exercises.map(x => (x.id === 'latPulldown' ? { ...x, machineSet: { '0': '  Seat   4  ', bad$: 'x', s2: '' } } : x)) }).exercises.find(x => x.id === 'latPulldown');
      const a = { ...e, machines: { '0': 'Panatta' }, machineSet: { '0': 'Seat 4' } }, b = { ...e, machines: { s9: 'Hammer' }, machineSet: { '0': 'Seat 9', s9: 'Pin 3' } };
      const j = L.joinExercises([a], [b])[0];
      return { plainHas: JSON.stringify(plain).includes('machineSet'), withSet: withSet.machineSet, joined: j.machineSet, names: j.machines };
    });
    ok47(!kept.plainHas, 'a save with no setup loads with none: the field absent from what is stored, so the record reads as before', kept);
    ok47(JSON.stringify(kept.withSet) === JSON.stringify({ '0': 'Seat 4' }), 'a setup is read back in one line, an empty one or one under no machine\'s key dropped', kept.withSet);
    ok47(JSON.stringify(kept.joined) === JSON.stringify({ '0': 'Seat 4', s9: 'Pin 3' }) && kept.names.s9 === 'Hammer', 'two logs joined keep each machine\'s setup machine by machine, this log\'s first', kept);
    await Q.close();
  }

  if (run('L-46')) {
    const LBk = 0.45359237;
    const sweepSeed = `(S, L) => { const LB = ${LBk}; const mk = (id, date, w, x, more) => ({ id, date, dayIdx: 0, dayId: 'A', dayName: 'Push', routineId: 'R1', notes: '', ex: [{ exId: 'machPress', rr: [8, 12], ps: 3, sets: [11, 11, 10].map(r => ({ w: w * LB, r, rir: 2, done: true })), ...(x || {}) }, ...(more ? [{ exId: 'bench', rr: [6, 10], ps: 3, sets: [8, 8, 7].map(r => ({ w: 185 * LB, r, rir: 2, done: true })) }] : [])] }); S.sessions = [mk('a1', '2026-10-01', 200), mk('a2', '2026-10-08', 205, null, true), mk('b1', '2026-10-15', 120, { nw: true }, true), mk('b2', '2026-10-22', 125), mk('c1', '2026-10-29', 60, { nw: true, mc: 'c1' }), mk('c2', '2026-11-05', 65, { mc: 'c1' }), mk('b3', '2026-11-08', 130, { mc: 'b1' }), mk('a3', '2026-11-10', 210, { mc: '0' })]; S.exercises.find(e => e.id === 'machPress').machines = { 0: 'Cybex', c1: 'Hammer' }; }`;
    const BASE = { a1: '0', a2: '0', b1: 'b1', b2: 'b1', c1: 'c1', c2: 'c1', b3: 'b1', a3: '0' };
    // Each session of the lift with the machine every screen reads it on (the index's key), and its stored name and kind.
    const machinesNow = P => P.ev(() => { const L = window.__ironlog; const on = {}; for (const x of L.IDX().byEx.machPress || []) on[x.sid] = x.mk; const kept = {}; for (const q of L.state.sessions) for (const b of q.ex) if (b.exId === 'machPress') kept[q.id] = [b.mc || null, b.kp === true]; return { on, kept }; });
    // The sessions whose machine differs from what is expected: the base log, less what is gone, plus what is new.
    const moved = (got, want) => Object.keys({ ...got, ...want }).filter(k => got[k] !== want[k]).map(k => `${k}: ${want[k] || 'none'} -> ${got[k] || 'none'}`);
    const sw = P => {
      const ev = P.ev;
      return {
        edit: async id => { await ev(() => { const L = window.__ironlog; L.ui.tab = 'history'; L.render(); }); await wait(150); if (!(await ev(id => !!document.querySelector(`#view [data-act="histEdit"][data-id="${id}"]`), id))) await P.tap(`#view [data-act="histToggle"][data-id="${id}"]`, 150); await P.tap(`#view [data-act="histEdit"][data-id="${id}"]`, 300); },
        finish: async () => { await ev(() => { const t = document.getElementById('toast'); if (t) t.hidden = true; }); await P.tap('#view [data-act="finish"]', 300); for (let k = 0; k < 6; k++) { const m = await P.modal(); if (!m) break; if (asks(m)) await mOk(P); else { await ev(() => window.__ironlog.ACT.mClose()); await wait(150); } } },
        date: async t => { await ev(t => { const L0 = window.__ironlog; if (!document.querySelector('input[data-bind="draftDate"]')) L0.ACT.wkMenu(); const el = document.querySelector('input[data-bind="draftDate"]'); el.value = t; el.dispatchEvent(new Event('change', { bubbles: true })); if (L0.ui.modal && L0.ui.modal.kind === 'wkmenu') L0.ACT.mClose(); }, t); await wait(200); },
        reps: async (b, rs) => { for (let i = 0; i < rs.length; i++) { await P.page.fill(field('r', b, i), String(rs[i])); await ev(() => { const a = document.activeElement; if (a && a.blur) a.blur(); }); await wait(60); } },
        del: async id => { await ev(() => { const L = window.__ironlog; L.ui.tab = 'history'; L.render(); }); await wait(150); if (!(await ev(id => !!document.querySelector(`#view [data-act="histDel"][data-id="${id}"]`), id))) await P.tap(`#view [data-act="histToggle"][data-id="${id}"]`, 150); await P.tap(`#view [data-act="histDel"][data-id="${id}"]`, 250); if (await P.modal()) await mOk(P); },
        restore: id => restoreSession(P, id),
        undo: async () => { await ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.ui.tab = 'settings'; L.render(); }); await wait(150); await toUndo(P); await P.tap('#view [data-act="undo"]', 350); await pageBack(P); },
        sheet: async (b = 0) => { await P.tap(`#view [data-act="bMenu"][data-b="${b}"]`, 200); await P.tap('#modal [data-act="bMenuDo"][data-op="equipOpen"]', 250); await P.tap('#modal [data-act="machineOpen"]', 250); },
        pick: async k => { await P.tap(`#modal [data-act="machinePick"][data-k="${k}"]`, 300); await shutAll(P); },
        past: async (t, sets) => { await ev(() => { const L = window.__ironlog; L.ui.tab = 'history'; L.render(); }); await wait(150); await P.tap('#view [data-act="pastOpen"]', 250); await ev(t => { const el = document.querySelector('#modal input[data-pbind="date"]'); el.value = t; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, t); await wait(200); await P.tap('#modal [data-act="pastGo"][data-day="0"]', 350); },
        sets: async (b, w, rs) => { for (let i = 0; i < rs.length; i++) { await P.page.fill(field('w', b, i), String(w)); await P.page.fill(field('r', b, i), String(rs[i])); await ev(() => { const a = document.activeElement; if (a && a.blur) a.blur(); }); await wait(60); if (!(await ev(([b, i]) => window.__ironlog.state.draft.ex[b].sets[i].done, [b, i]))) await P.tap(tick(b, i), 120); } }
      };
    };
    const open = () => lifter({ items: [['machPress', 3, 8, 12, 120]], fresh: true, seed: sweepSeed, settings: { autoDone: false } });
    const without = (...ids) => Object.fromEntries(Object.entries(BASE).filter(([k]) => !ids.includes(k)));
    const results = [];
    // One change path: run it on a fresh copy of the log, then compare every session's machine with what is expected.
    const path = async (name, fn, want) => {
      const P = await open(); const X = sw(P);
      const before = await machinesNow(P);
      let out;
      try { out = await fn(P, X); } catch (e) { out = { error: String(e && e.message || e).slice(0, 200) }; }
      const after = await machinesNow(P);
      const w = typeof want === 'function' ? want(after, out) : want;
      results.push({ name, start: moved(before.on, BASE), moved: moved(after.on, w), out });
      await P.close();
      return after;
    };
    await path('a session edited (its reps) and saved', async (P, X) => { await X.edit('b2'); await X.reps(0, [12, 11, 11]); await X.finish(); }, BASE);
    await path('a session unnamed moved before the mark of its machine', async (P, X) => { await X.edit('b2'); await X.date('2026-10-12'); await X.finish(); }, BASE);
    await path('a session of the first machine moved past the second\'s mark', async (P, X) => { await X.edit('a2'); await X.date('2026-10-25'); await X.finish(); }, BASE);
    await path('the session that began the second machine deleted', async (P, X) => { await X.del('b1'); }, without('b1'));
    await path('that delete, and the toast\'s Undo', async (P, X) => { await X.del('b1'); await P.tap('#toast [data-act="undo"]', 300); }, BASE);
    await path('that delete, and Restore from Recently Deleted', async (P, X) => { await X.del('b1'); await X.restore('b1'); }, BASE);
    await path('that delete, and Settings\' Undo', async (P, X) => { await X.del('b1'); await X.undo(); }, BASE);
    await path('the first machine\'s first session deleted', async (P, X) => { await X.del('a1'); }, without('a1'));
    await path('the session that added the third machine deleted', async (P, X) => { await X.del('c1'); }, without('c1'));
    await path('the lift taken out of the session that began the second machine', async (P, X) => { await X.edit('b1'); await P.tap('#view [data-act="bMenu"][data-b="0"]', 200); await P.tap('#modal [data-act="bMenuDo"][data-op="bDel"]', 300); if (await P.modal()) await mOk(P); await X.finish(); }, without('b1'));
    await path('a past workout dated before the second machine\'s mark', async (P, X) => { await X.past('2026-10-12'); await X.sets(0, 205, [11, 11, 10]); await X.finish(); const s = await P.ev(() => window.__ironlog.state.sessions.find(q => q.date === '2026-10-12')); return s ? s.id : null; }, (a, id) => ({ ...BASE, ...(id ? { [id]: '0' } : {}) }));
    await path('a past workout with a machine added, dated between the second machine\'s sessions', async (P, X) => { await X.past('2026-10-18'); await X.sheet(); await addMachine(P, ''); await X.sets(0, 90, [11, 11, 10]); await X.finish(); const s = await P.ev(() => window.__ironlog.state.sessions.find(q => q.date === '2026-10-18')); return s ? s.id : null; }, (a, id) => ({ ...BASE, ...(id ? { [id]: id } : {}) }));
    await path('two sessions imported, naming no machine, dated into the first and second machines\' weeks', async (P) => P.ev(async () => {
      const L = window.__ironlog;
      const row = (d, w, n) => `${d} 10:00:00,"W",1h,"Machine Chest Press",${n},${w},11,0,0,"","",`;
      const csv = ['Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE', row('2026-10-05', 200, 1), row('2026-10-05', 200, 2), row('2026-10-19', 120, 1), row('2026-10-19', 120, 2)].join('\n') + '\n';
      L.impStart({ text: csv }); await new Promise(r => setTimeout(r, 300));
      if (L.ui.modal && L.ui.modal.unit !== 'lb') L.ACT.impUnit({ dataset: { v: 'lb' } });
      await new Promise(r => setTimeout(r, 100)); L.ACT.impGo(); await new Promise(r => setTimeout(r, 400)); if (L.ui.modal) L.ACT.mClose();
      return L.state.sessions.filter(q => q.date === '2026-10-05' || q.date === '2026-10-19').map(q => [q.id, q.date]);
    }), (a, got) => ({ ...BASE, ...Object.fromEntries((got || []).map(([id, d]) => [id, d === '2026-10-05' ? '0' : 'b1'])) }));
    await path('those imported, then taken back by Settings\' Undo', async (P, X) => { await P.ev(async () => { const L = window.__ironlog; L.impStart({ text: 'Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE\n2026-10-19 10:00:00,"W",1h,"Machine Chest Press",1,120,11,0,0,"","",\n' }); await new Promise(r => setTimeout(r, 300)); if (L.ui.modal && L.ui.modal.unit !== 'lb') L.ACT.impUnit({ dataset: { v: 'lb' } }); await new Promise(r => setTimeout(r, 100)); L.ACT.impGo(); await new Promise(r => setTimeout(r, 400)); if (L.ui.modal) L.ACT.mClose(); }); await X.undo(); }, BASE);
    await path('a machine picked in a session\'s edit: that session alone moves', async (P, X) => { await X.edit('b2'); await X.sheet(); await X.pick('0'); await X.finish(); }, { ...BASE, b2: '0' });
    // A saved edit is no Undo step (Settings' Undo says there is nothing to undo): the pick stands, and nothing else moves.
    await path('that pick, then Settings\' Undo', async (P, X) => { await X.edit('b2'); await X.sheet(); await X.pick('0'); await X.finish(); await X.undo(); }, { ...BASE, b2: '0' });
    await path('the log closed and opened again after a delete', async (P, X) => { await X.del('b1'); await P.page.reload(); await wait(700); }, without('b1'));
    const bad = results.filter(r => r.start.length || r.moved.length || (r.out && r.out.error));
    ok(!bad.length, `L-46: on a lift done on three machines, ${results.length} ways of changing the log (edits, a date moved either way, deletes of each machine's first session with the toast's Undo, Restore and Settings' Undo, the lift taken out of a session, past workouts, an import and its Undo, the app opened again) move no session to another machine; a pick in an edit moves that session alone`, bad.length ? bad : results.map(r => r.name));

    /* A name the app kept, on a session the lifter then edits and saves without picking a machine, stays one the app
       kept (L4-12): the lifter gave no name, so a comparison with another copy still reads it as absent. */
    {
      const P = await open(); const X = sw(P);
      await X.del('b1');
      const keptAfterDelete = (await machinesNow(P)).kept.b2;
      await X.edit('b2'); await X.reps(0, [12, 12, 11]); await X.finish();
      const afterEdit = (await machinesNow(P)).kept.b2;
      await X.edit('b2'); await X.sheet(); await X.pick('b1'); await X.finish();
      const afterSame = (await machinesNow(P)).kept.b2;
      await X.edit('b2'); await X.sheet(); await X.pick('0'); await X.finish();
      const afterPick = (await machinesNow(P)).kept.b2;
      ok(JSON.stringify([keptAfterDelete, afterEdit, afterSame, afterPick]) === '[["b1",true],["b1",true],["b1",true],["0",false]]',
        'L-46: the name the app kept on Oct 22 when the session that began its machine was deleted stays one it kept through an edit of its reps, and through a tap on the machine it is on; a machine picked is the lifter\'s (L4-12)', { keptAfterDelete, afterEdit, afterSame, afterPick });
      await P.close();
    }

    /* Each machine keeps its own kg or lb (L4-5, the Guide's "Each machine keeps its own ... kg or lb"): the unit
       picked for the lift while on a machine is that machine's, and picking the machine again brings it, though the
       sets logged there before were entered in lb. The unit read is the one the lift's card says, as every screen reads it
       (EX, the lift as on the machine it is on). */
    {
      const P = await open(); const X = sw(P);
      const unitNow = () => P.ev(() => { const b = document.querySelector('#blk-0 .ubadge'); return b ? b.innerText.trim() : null; });
      await start(P);
      await X.sheet(); await X.pick('c1');
      const hammer0 = await unitNow();
      await toUnit(P, 0, 'kg');
      const hammerKg = await unitNow();
      await X.sheet(); await X.pick('0');
      const cybex = await unitNow();
      await X.sheet(); await X.pick('c1');
      const hammerAgain = await unitNow();
      await X.sheet(); await X.pick('b1');
      const second = await unitNow();
      const rec = await P.ev(() => { const e = window.__ironlog.state.exercises.find(x => x.id === 'machPress'); return e.machineU ? JSON.parse(JSON.stringify(e.machineU)) : null; });
      ok(hammer0 === 'lb' && hammerKg === 'kg' && cybex === 'lb' && hammerAgain === 'kg' && second === 'lb' && rec && rec.c1 === 'kg',
        'L-46: kg picked on Hammer, then Cybex picked: back in lb; Hammer picked again: kg, as it was set there, though its earlier sets were entered in lb; the second machine: lb (L4-5)', { hammer0, hammerKg, cybex, hammerAgain, second, rec });
      // Saved, closed and opened again: Hammer still brings kg.
      await X.sheet(); await X.pick('c1'); await X.sets(0, 30, [11]); await X.finish();
      await P.page.reload(); await wait(700);
      await start(P); await X.sheet(); await X.pick('0'); await X.sheet(); await X.pick('c1');
      const kept = await unitNow();
      ok(kept === 'kg', 'L-46: after a workout on Hammer in kg, the app opened again: Cybex then Hammer picked brings kg back', kept);
      await P.close();
    }

    /* A machine's unit is kept as its name is, whether or not a session is on it now: a workout on a machine added in it
       (Panatta), in kg, set aside for a past workout on Hammer whose unit is picked there, comes back in kg. */
    {
      const P = await open(); const X = sw(P);
      const badge = () => P.ev(() => { const b = document.querySelector('#blk-0 .ubadge'); return b ? b.innerText.trim() : null; });
      await start(P); await X.sheet(); await addMachine(P, 'Panatta'); if (await P.modal()) { await P.ev(() => window.__ironlog.ACT.mClose()); await wait(120); }
      await toUnit(P, 0, 'kg'); await X.sets(0, 40, [10]);
      const did = (await P.draft()).id, a = await badge();
      await X.past('2026-11-09'); await X.sheet(); await X.pick('c1'); await toUnit(P, 0, 'kg'); await toUnit(P, 0, 'lb'); const p = await badge();
      await X.sets(0, 60, [10, 10]); await X.finish();
      await P.tap('#tabs [data-tab="today"]', 200);
      if (!(await P.ev(() => !!document.querySelector('#view [data-act="sDone"]')))) await P.tap('#view .hero [data-act="startSession"], #view .hero [data-act="wkResume"], #view [data-act="parkBack"]', 300);
      const back = { id: (await P.draft()).id, u: await badge(), on: await P.ev(() => window.__ironlog.draftMachine('machPress')) };
      ok(a === 'kg' && p === 'lb' && back.id === did && back.on === 'new' && back.u === 'kg', 'L-46: a workout on a machine added in it, in kg, set aside for a past workout on Hammer whose unit is picked there, comes back in kg: each machine\'s unit is kept as its name is', { a, p, back });
      await P.close();
    }

    /* The unit of the machine the next workout is on, with nothing picked (NEW-257): kg picked on Hammer and the workout
       discarded, Today's card and the workout it starts are on Cybex, the machine last done on, in lb, asking what they
       asked before. */
    {
      const P = await open(); const X = sw(P);
      const card = () => P.ev(() => { const b = document.querySelector('#blk-0 .ubadge'); return { u: b ? b.innerText.trim() : null, grey: [...document.querySelectorAll('#blk-0 input[data-f="w"]')].map(i => i.value || i.placeholder), on: window.__ironlog.draftMachine('machPress') }; });
      const preview = async () => {
        await P.page.click('#tabs [data-tab="today"]'); await wait(200);
        // 3.0: Workout Preview is open on Today, a line a lift, its load on the right.
        return P.ev(() => { const el = document.querySelector('#view .pvw [data-act="liftOpen"][data-ex="machPress"] .v b'); const m = el && el.innerText.match(/^([\d.]+\s(?:lb|kg))$/); return m ? m[1] : null; });
      };
      const p0 = await preview();
      await start(P); const a = await card();
      await X.sheet(); await X.pick('c1'); await toUnit(P, 0, 'kg'); const b = await card();
      await P.tap('#view [data-act="discard"]', 250); if (await P.modal()) await mOk(P);
      const p1 = await preview();
      await start(P); const c = await card();
      ok(/\slb$/.test(p0 || '') && p1 === p0 && a.u === 'lb' && a.on === '0' && b.u === 'kg' && b.on === 'c1' && JSON.stringify(c) === JSON.stringify(a),
        'L-46: kg picked on Hammer and the workout discarded: Today\'s card and the next workout are on Cybex, the machine last done on, in lb, asking what they asked before (NEW-257)', { p0, p1, a, b, c });
      await P.close();
    }

    /* The lift as its sheets show it is the lift their Save keeps (REV42-9): on Cybex, in lb, with Hammer marked kg,
       Heaviest Available, Load Step and Goal ask in lb and keep what is typed in lb; Load Step saved with nothing typed
       changes nothing. */
    {
      const P = await open(); const X = sw(P);
      const rec = () => P.ev(() => { const e = window.__ironlog.state.exercises.find(x => x.id === 'machPress'); const lb = v => (v == null ? null : Math.round((v / 0.45359237) * 100) / 100); return { max: lb(e.maxLoad), maxU: e.maxLoadU || null, inc: e.inc ?? null, incU: e.incU || null, goal: e.goal ? [lb(e.goal.w), e.goal.r] : null, goalU: e.goalU || null }; });
      const menu = async op => { await P.tap('#view [data-act="bMenu"][data-b="0"]', 250); await P.tap(`#modal [data-act="bMenuDo"][data-op="${op}"]`, 300); };
      await start(P); await X.sheet(); await X.pick('c1'); await toUnit(P, 0, 'kg'); await X.sheet(); await X.pick('0');
      const on = await P.ev(() => { const b = document.querySelector('#blk-0 .ubadge'); return b ? b.innerText.trim() : null; });
      // 3.0: both are fields of "Weight and Equipment", kept as they are typed; Load Step is opened, entered and left
      // with nothing typed (2.98: a sheet each, with Save).
      const fieldLabel = k => P.ev(k => { const f = document.querySelector(`#modal input[data-lf="${k}"]`); const l = f && f.closest('label'); return l ? l.innerText.replace(/\s+/g, ' ').trim() : null; }, k);
      await menu('equipOpen'); const lMax = await fieldLabel('max'); await P.page.fill('#modal input[data-lf="max"]', '300'); await P.page.dispatchEvent('#modal input[data-lf="max"]', 'change'); await wait(250); await shutAll(P);
      const a = await rec();
      await menu('equipOpen'); await P.page.focus('#modal input[data-lf="inc"]'); await P.page.dispatchEvent('#modal input[data-lf="inc"]', 'change'); await wait(250); await shutAll(P);
      const b = await rec();
      await P.ev(() => window.__ironlog.ACT.goalOpen({ dataset: { ex: 'machPress' } })); await wait(200);
      await P.page.fill('#goalW', '250'); await P.page.fill('#goalR', '8'); await P.tap('#modal [data-act="goalSave"]', 350);
      const c = await rec();
      ok(on === 'lb' && /lb/.test(lMax || '') && a.max === 300 && a.maxU === 'lb' && b.inc === a.inc && b.incU === a.incU && JSON.stringify(c.goal) === '[250,8]' && c.goalU === 'lb',
        'L-46: on Cybex in lb with Hammer marked kg, Heaviest Available, Load Step and Goal keep what is typed in lb, as their sheets ask, and Load Step saved untouched changes nothing (REV42-9)', { on, lMax, a, b, c });
      await P.close();
    }

    /* A lift with no unit picked on any machine follows its own unit, the app's, on every machine, as a free weight does
       when the app's unit changes (tests/lifter.js steady): with the app switched to kg, the workout begun on Cybex and
       Cybex picked again read alike, in kg (REV42-11; r128 began in kg and brought lb on a pick). */
    {
      const P = await open(); const X = sw(P);
      const card = () => P.ev(() => { const b = document.querySelector('#blk-0 .ubadge'); return { u: b ? b.innerText.trim() : null, grey: [...document.querySelectorAll('#blk-0 input[data-f="w"]')].map(i => i.value || i.placeholder), on: window.__ironlog.draftMachine('machPress') }; });
      await P.ev(() => { const L = window.__ironlog; L.act(() => { L.state.settings.unit = 'kg'; }); L.invalidate(); L.render(); }); await wait(150);
      await start(P); const a = await card();
      await X.sheet(); await X.pick('b1'); await X.sheet(); await X.pick('0'); const b = await card();
      ok(a.on === '0' && a.u === 'kg' && b.u === 'kg' && JSON.stringify(a.grey) === JSON.stringify(b.grey), 'L-46: the app in kg, a lift with no unit picked on any machine reads kg on Cybex as the workout begins and when Cybex is picked again, asking the same (REV42-11)', { a, b });
      await P.close();
    }

    /* A machine added in a workout starts in the kg or lb the lift is in on the machine it is on (REV42-12): Hammer
       marked kg, then on Cybex in lb, a machine added reads lb. */
    {
      const P = await open(); const X = sw(P);
      const badge = () => P.ev(() => { const b = document.querySelector('#blk-0 .ubadge'); return b ? b.innerText.trim() : null; });
      await start(P); await X.sheet(); await X.pick('c1'); await toUnit(P, 0, 'kg'); await X.sheet(); await X.pick('0');
      const a = await badge();
      await X.sheet(); await addMachine(P, 'Panatta'); if (await P.modal()) { await P.ev(() => window.__ironlog.ACT.mClose()); await wait(120); }
      const b = { u: await badge(), on: await P.ev(() => window.__ironlog.draftMachine('machPress')) };
      ok(a === 'lb' && b.on === 'new' && b.u === 'lb', 'L-46: Hammer marked kg, a machine added while on Cybex in lb starts in lb (REV42-12)', { a, b });
      await P.close();
    }

    /* A past workout reads the machine of its own day, in its unit, as it opens (REV42-10): a workout on Hammer in kg set
       aside, a past workout for Nov 9, when the lift was on its second machine (in lb), reads it as opened as it does when
       its date is moved to Nov 8 and its cards are read again. */
    {
      const P = await open(); const X = sw(P);
      const card = () => P.ev(() => { const b = document.querySelector('#blk-0 .ubadge'); return { u: b ? b.innerText.trim() : null, grey: [...document.querySelectorAll('#blk-0 input[data-f="w"]')].map(i => i.value || i.placeholder), on: window.__ironlog.draftMachine('machPress') }; });
      await start(P); await X.sheet(); await X.pick('c1'); await toUnit(P, 0, 'kg'); await X.sets(0, 30, [12]);
      await X.past('2026-11-09'); const a = await card();
      await X.date('2026-11-08'); const b = await card();
      ok(a.on === 'b1' && a.u === 'lb' && JSON.stringify(a) === JSON.stringify(b), 'L-46: a workout on Hammer in kg set aside, a past workout for Nov 9 is on the second machine, in lb, as it reads when its cards are read again (REV42-10)', { a, b });
      await P.close();
    }
  }

  /* ---------- L-48: a machine is loaded with a stack or plates, each machine its own, one tap from the workout (2.80,
     2026-11-29: a plate-loaded machine read as a Stack column) ---------- */
  /* One lift on two machines: Cybex (last done Nov 8 at 80 x 12, 12, 12) and Hammer (60 lb), at a gym whose plates are
     listed with 2.5 lb ones (Your Gym). The lift's sheet says Loaded with, Stack or Plates, for the machine it is on: kept
     for that machine, as its kg or lb is (L-46), and read wherever that machine is in use (model.ts EXIn), never copied
     onto the lift; a machine with none picked reads the lift's own setting, Edit Exercise's. The number typed is what is
     on the machine either way, so nothing logged changes; what follows is the step, a stack's 10 lb or two 2.5 lb plates,
     as the library's pin machines and its Leg Press read. */
  if (run('L-48')) {
    const ok48 = okAs('L-48');
    const seed = `(S, L) => { const LB = ${LB}; const mk = (id, date, w, reps, x) => ({ id, date, dayIdx: 0, dayId: 'A', dayName: 'Push', routineId: 'R1', notes: '', ex: [{ exId: 'machPress', rr: [8, 12], ps: 3, sets: reps.map(r => ({ w: w * LB, r, rir: 2, done: true })), ...(x || {}) }] }); S.sessions = [mk('a1', '2026-10-22', 80, [12, 12, 11]), mk('c1', '2026-10-29', 60, [12, 12, 12], { nw: true, mc: 'c1' }), mk('a2', '2026-11-08', 80, [12, 12, 12], { mc: '0' })]; S.exercises.find(e => e.id === 'machPress').machines = { 0: 'Cybex', c1: 'Hammer' }; S.settings.gym = { u: 'lb', plates: [45, 25, 10, 5, 2.5] }; }`;
    const MP = [['machPress', 3, 8, 12, 120]];
    // A fresh lifter on that log; `more` runs last in the seed (a setting of the lift's own, a gym's plates).
    const open48 = (items = MP, more = '') => lifter({ items, fresh: true, seed: more ? `${seed.slice(0, -1)}${more} }` : seed, settings: { autoDone: false } });
    // What a lifter does and reads, on lifter P.
    const H48 = P => {
      const X = {
        // Exercise card b as the lifter reads it (its column word, the grey or typed loads, the badge's label), with the
        // lift's own two settings and its machines' kinds as stored.
        look: async (b = 0) => { await openIf(P, b); return P.ev(b => {
          const L = window.__ironlog, e = L.state.exercises.find(x => x.id === 'machPress'), q = s => document.querySelector(s);
          return { head: ((q(`#blk-${b} .sg.head .lh`) || {}).innerText || '').toUpperCase(), grey: [...document.querySelectorAll(`#blk-${b} input[data-f="w"]`)].map(i => i.value || i.placeholder), aria: (q(`#blk-${b} .ubadge`) || { getAttribute: () => '' }).getAttribute('aria-label'), machine: L.state.draft ? L.draftMachine('machPress') : null, load: e.load ?? null, plates: e.plates ?? null, kinds: e.machineKind ? JSON.parse(JSON.stringify(e.machineKind)) : null };
        }, b); },
        close: () => shutAll(P),
        // "Weight and Equipment" of card b, as it reads; `X.on` is the one of Stack and Plates it shows picked (3.0: the
        // sheet says which, where 2.98's badge said it to a screen reader).
        sheet: async (b = 0) => { await openIf(P, b); await P.tap(`#view [data-act="equipOpen"][data-b="${b}"]`, 250); const r = await P.ev(() => { const s = document.querySelector('#modal .sheet'), k = [...s.querySelectorAll('[data-act="liftKind"][aria-pressed="true"]')]; return { t: s.innerText.replace(/\s+/g, ' ').trim(), on: k.length === 1 ? k[0].innerText.trim() : null }; }); X.on = r.on; await X.close(); return r.t; },
        // Stack or Plates tapped in the lift's sheet; on a build with neither, the sheet closed, so each check after reads what that build does.
        kindTo: async (v, b = 0) => { await openIf(P, b); await P.tap(`#view [data-act="equipOpen"][data-b="${b}"]`, 250); if (await P.ev(v => !!document.querySelector(`#modal [data-act="liftKind"][data-v="${v}"]`), v)) await P.tap(`#modal [data-act="liftKind"][data-v="${v}"]`, 350); await X.close(); },
        machines: async (b = 0) => { await openIf(P, b); await P.tap(`#view [data-act="bMenu"][data-b="${b}"]`, 200); await P.tap('#modal [data-act="bMenuDo"][data-op="equipOpen"]', 250); await P.tap('#modal [data-act="machineOpen"]', 250); },
        pickM: async (k, b = 0) => { await X.machines(b); await P.tap(`#modal [data-act="machinePick"][data-k="${k}"]`, 300); await X.close(); },
        addM: async (name, b = 0) => { await X.machines(b); await addMachine(P, name); await X.close(); },
        // Sets typed and ticked on card b, wherever it moves to as it is ticked.
        sets: async (b, w, rs) => { const bid = await P.ev(b => window.__ironlog.state.draft.ex[b].bid, b); for (let i = 0; i < rs.length; i++) { await settled(P.page); b = await P.ev(id => window.__ironlog.state.draft.ex.findIndex(x => x.bid === id), bid); await P.page.fill(field('w', b, i), String(w)); await P.page.fill(field('r', b, i), String(rs[i])); await P.ev(() => { const a = document.activeElement; if (a && a.blur) a.blur(); }); await wait(60); if (!(await P.ev(([b, i]) => window.__ironlog.state.draft.ex[b].sets[i].done, [b, i]))) await P.tap(tick(b, i), 120); } await settled(P.page); },
        finish: async () => { await P.ev(() => { const t = document.getElementById('toast'); if (t) t.hidden = true; }); await P.tap('#view [data-act="finish"]', 300); for (let k = 0; k < 6; k++) { const m = await P.modal(); if (!m) break; if (asks(m)) await mOk(P); else await X.close(); } },
        discard: async () => { await P.tap('#view [data-act="discard"]', 250); if (await P.modal()) await mOk(P); },
        // The lift added to the open workout with + Add exercise.
        add: async () => { await P.tap('#view [data-act="pickSession"]', 300); await P.page.fill('#pickQ', 'Machine Chest Press'); await wait(250); await P.tap('#modal [data-act="pickDo"][data-ex="machPress"]', 300); const m = await P.modal(); if (asks(m)) await mOk(P); await X.close(); },
        // A past workout logged for a date (the open one set aside), on the routine's first day.
        past: async date => { await P.ev(() => { const L = window.__ironlog; L.ui.tab = 'history'; L.render(); }); await wait(150); await P.tap('#view [data-act="pastOpen"]', 250); await P.ev(d => { const el = document.querySelector('#modal input[data-pbind="date"]'); el.value = d; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, date); await wait(200); await P.tap('#modal [data-act="pastGo"][data-day="0"]', 350); },
        // The workout set aside, back on Today.
        resume: async () => { await P.tap('#tabs [data-tab="today"]', 200); if (!(await P.ev(() => !!document.querySelector('#view [data-act="sDone"]')))) await P.tap('#view .hero [data-act="startSession"], #view .hero [data-act="wkResume"], #view [data-act="parkBack"]', 300); },
        // Settings' Undo, and back to Today.
        undo: async () => { await P.tap('#tabs [data-tab="settings"]', 200); await toUndo(P); const label = await P.ev(() => (document.querySelector('#view [data-act="undo"]') || {}).innerText || ''); await P.tap('#view [data-act="undo"]', 350); await P.tap('#tabs [data-tab="today"]', 250); return label.replace(/\s+/g, ' ').trim(); },
        // Edit exercise opened from the workout's card, read, given a value in its load field, and saved.
        editor: async () => { await P.ev(() => window.__ironlog.ACT.exEdit({ dataset: { ex: 'machPress' } })); await wait(200); return P.ev(() => { const t = s => { const el = document.querySelector(`#modal [data-ebind="${s}"]`); return el ? el.options[el.selectedIndex].text : null; }; return { load: t('load'), plates: t('plates') }; }); },
        loadTo: async v => { await P.ev(v => { const el = document.querySelector('#modal [data-ebind="load"]'); el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); }, v); await wait(120); },
        save: async () => { await P.tap('#modal [data-act="exSave"]', 300); await X.close(); },
        // Today's Workout preview, opened as a lifter opens it, and the load the lift's line asks.
        preview: async () => {
          await P.page.click('#tabs [data-tab="today"]'); await wait(200);
          // 3.0: Workout Preview is open on Today, a line a lift, its load on the right.
          return P.ev(() => { const el = document.querySelector('#view .pvw [data-act="liftOpen"][data-ex="machPress"] .v b'); const m = el && el.innerText.match(/^(\d+)\slb$/); return m ? m[1] : null; });
        }
      };
      return X;
    };
    const all = (s, w) => s && s.grey.length > 0 && s.grey.every(x => x === w);

    // The switch, on the machine it is on.
    {
      const P = await open48([...MP, ['bench', 3, 6, 10, REST_BENCH]]); const X = H48(P);
      const logged = () => P.ev(() => { const L = window.__ironlog; return { sets: JSON.stringify(L.state.sessions.map(q => q.ex.map(b => b.sets.map(x => [x.w, x.r])))), vol: (L.IDX().byEx.machPress || []).map(x => Math.round(x.vol)) }; });
      const rec = () => P.ev(() => { const e = { ...window.__ironlog.state.exercises.find(x => x.id === 'machPress') }; delete e.machineKind; return JSON.stringify(e); });
      await start(P);
      const s0 = await X.look(), t0 = await X.sheet(), on0 = X.on;
      const log0 = await logged(), rec0 = await rec();
      ok48(s0.head === 'STACK' && all(s0, '90') && on0 === 'Stack' && t0 === 'Weight and Equipment ✕ Machine Chest Press, on every day it\'s planned. Machine Weight on the stack. Cybex Unit lb kg Loaded With Stack Plates Heaviest Available (lb) Load Step (lb) Load Jump % i Hold the Weight Stays at last time\'s weight on every day you do it. Next step up from 90 lb: 100 lb.',
        'a machine lift reads as a stack, as the library\'s pin machines do: its column says Stack, the target steps 10 lb (90 after 80 x 12 at the top of the range), and "Weight and Equipment" offers Loaded With, Stack picked', { s0, t0, on0 });
      await X.kindTo('plates');
      const toast1 = await P.toast();
      const s1 = await X.look(), t1 = await X.sheet(), on1 = X.on;
      ok48(s1.head === 'TOTAL' && all(s1, '85') && on1 === 'Plates' && t1 === 'Weight and Equipment ✕ Machine Chest Press, on every day it\'s planned. Machine Total of the plates on it. Cybex Unit lb kg Loaded With Stack Plates Heaviest Available (lb) Load Step (lb) Load Jump % i Hold the Weight Stays at last time\'s weight on every day you do it. Next step up from 85 lb: 90 lb.' && toast1 === 'Machine Chest Press on plates',
        'Plates picked: the column says Total, the target steps two 2.5 lb plates (85), "Weight and Equipment" says to type the plates\' total and shows Plates picked, and the message says what the tap did', { s1, t1, on1, toast1 });
      ok48(JSON.stringify(s1.kinds) === '{"0":"plates"}' && s1.load === null && s1.plates === null && (await rec()) === rec0,
        'kept for Cybex, the machine it is on, and nothing else of the lift: Edit Exercise\'s settings stay as they were', { s1, same: (await rec()) === rec0 });
      ok48(JSON.stringify(await logged()) === JSON.stringify(log0), 'nothing logged changes: every set as typed, every session\'s weight lifted the same', { before: log0, after: await logged() });
      await P.tap('#toast [data-act="undo"]', 300);
      const s2 = await X.look();
      ok48(s2.head === 'STACK' && all(s2, '90') && s2.kinds === null, 'the message\'s Undo puts Cybex back as it was', s2);
      // Each machine its own: Hammer, with none picked, reads the lift's own setting; Cybex picked again, its plates.
      await X.kindTo('plates');
      await X.pickM('c1'); const s3 = await X.look(); await X.sheet(); const on3 = X.on;
      await X.pickM('0'); const s4 = await X.look();
      const rec4 = await rec();
      ok48(s3.head === 'STACK' && all(s3, '70') && on3 === 'Stack' && s4.head === 'TOTAL' && all(s4, '85') && rec4 === rec0,
        'each machine keeps its own: Hammer, with none picked, reads the lift\'s own setting, a stack, 10 lb over its 60 lb x 12, and Cybex picked again is on plates (85); a pick copies nothing onto the lift', { s3, s4, same: rec4 === rec0 });
      // Hammer said to be plates, then a stack again: one the same as the lift's own setting is no entry.
      await X.pickM('c1'); await X.kindTo('plates'); const k1 = (await X.look()).kinds;
      await X.kindTo('stack'); const k2 = (await X.look()).kinds;
      ok48(JSON.stringify(k1) === '{"0":"plates","c1":"plates"}' && JSON.stringify(k2) === '{"0":"plates"}', 'Hammer said to be plates is kept beside Cybex; a stack again, as the lift\'s own setting is, keeps nothing for it', { k1, k2 });
      // The free weight in the same workout has no kind to pick.
      const bi = await P.ev(() => window.__ironlog.state.draft.ex.findIndex(b => b.exId === 'bench'));
      const tb = await X.sheet(bi);
      ok48(tb === 'Weight and Equipment ✕ Barbell Bench Press, on every day it\'s planned. Equipment Total weight, bar included. Barbell Unit lb kg Heaviest Available (lb) Load Step (lb) Load Jump % i Hold the Weight Stays at last time\'s weight on every day you do it.' && X.on === null && !/Loaded With|Stack|Plates/.test(tb), 'a free weight\'s "Weight and Equipment" has no Loaded With: no stack or plates to pick', tb);
      await P.close();
    }

    // Between workouts, with nothing picked: the machine the next one is on reads its own kind on every screen (REV42-4),
    // and so does the lift added once the workout began (REV42-1).
    {
      const P = await open48(); const X = H48(P);
      await start(P); await X.kindTo('plates'); await X.pickM('c1'); await X.discard();
      const today = await X.preview();
      await start(P); const s5 = await X.look();
      ok48(today === '85' && s5.machine === '0' && s5.head === 'TOTAL' && all(s5, '85'),
        'Cybex set to plates, Hammer picked, the workout discarded: Today\'s card asks 85, and the workout it starts is on Cybex, on plates, asking 85', { today, s5 });
      await P.close();
    }
    {
      const P = await open48([['bench', 3, 6, 10, REST_BENCH]]); const X = H48(P);
      await start(P); await X.add(); await X.kindTo('plates', 1); await X.pickM('c1', 1); await X.discard();
      await start(P); await X.add(); const b = await X.look(1);
      ok48(b.machine === '0' && b.head === 'TOTAL' && all(b, '85'), 'a day that plans the bench alone: the lift added by + Add Exercise, Cybex set to plates, Hammer picked, discarded; added to the next workout it is on Cybex, on plates, asking 85', b);
      await P.close();
    }

    // A workout coming back, or moving machine with no pick (REV42-3): each reads the kind of the machine it is on.
    {
      const P = await open48(); const X = H48(P);
      await start(P); await X.addM('Panatta'); await X.kindTo('plates'); await X.sets(0, 100, [10]);
      const did = (await P.draft()).id;
      await X.past('2026-11-09'); await X.pickM('c1'); await X.kindTo('plates'); await X.sets(0, 60, [10, 10, 10]); await X.finish();
      await X.resume(); const back = await X.look(); const id2 = (await P.draft()).id;
      ok48(id2 === did && back.machine === 'new' && back.head === 'TOTAL' && JSON.stringify(back.kinds) === JSON.stringify({ [did]: 'plates', c1: 'plates' }),
        'a workout on a machine added in it (Panatta), set to plates, set aside for a past workout on Hammer, set to plates there too, comes back on Panatta, on plates: each machine\'s kept as its name is', { did, id2, back });
      await P.close();
    }
    {
      const P = await open48(); const X = H48(P);
      await start(P); await X.kindTo('plates'); await X.pickM('c1'); await X.sets(0, 60, [12]); await X.discard();
      await start(P); const w2 = await X.look(); await X.discard();
      const label = await X.undo(); await X.resume(); const back = await X.look();
      const done = await P.ev(() => window.__ironlog.state.draft ? window.__ironlog.state.draft.ex[0].sets.filter(x => x.done).length : null);
      ok48(w2.head === 'TOTAL' && /Workout discarded/.test(label) && back.machine === 'c1' && done === 1 && back.head === 'STACK',
        'a workout on Hammer discarded, another begun on Cybex (plates) and discarded, the first brought back by Settings\' Undo: on Hammer, a stack', { w2, label, back, done });
      await P.close();
    }
    {
      const P = await open48(); const X = H48(P);
      await start(P); await X.kindTo('plates'); const a = await X.look();
      await P.ev(() => { const L0 = window.__ironlog; if (!document.querySelector('input[data-bind="draftDate"]')) L0.ACT.wkMenu(); const el = document.querySelector('input[data-bind="draftDate"]'); el.value = '2026-10-30'; el.dispatchEvent(new Event('change', { bubbles: true })); if (L0.ui.modal && L0.ui.modal.kind === 'wkmenu') L0.ACT.mClose(); }); await wait(400);
      if (await P.modal()) await mOk(P);
      const b = await X.look();
      ok48(a.head === 'TOTAL' && b.machine === 'c1' && b.head === 'STACK' && all(b, '70'), 'the workout\'s date set back to Oct 30, when the lift was on Hammer: on Hammer, a stack, asking 70', { a, b });
      await P.close();
    }
    {
      const P = await open48(); const X = H48(P);
      await start(P); await X.kindTo('plates'); await X.sets(0, 85, [10, 10, 10]); await X.finish();
      const sid = await P.ev(() => window.__ironlog.state.sessions.find(x => x.date === '2026-11-11').id);
      await P.ev(id => { const L = window.__ironlog; L.ui.tab = 'history'; L.ui.histOpen = id; L.render(); }, sid); await wait(200);
      await P.tap(`#view [data-act="histEdit"][data-id="${sid}"]`, 300);
      await X.addM('Panatta'); await X.finish();
      await P.ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); }); await wait(200);
      await start(P); const a = await X.look();
      await X.pickM('c1'); const b = await X.look();
      await X.pickM(sid); const c = await X.look();
      ok48(a.machine === sid && a.head === 'STACK' && b.head === 'STACK' && c.machine === sid && c.head === 'STACK' && JSON.stringify(c.kinds) === '{"0":"plates"}',
        'a session put on a machine added in its edit from History (Panatta): the next workout is on Panatta, which has none picked and reads the lift\'s own setting, a stack, and still does after Hammer and back', { sid, a, b, c });
      await P.close();
    }

    // An edit reads the machine its session is on: a session naming none (saved by a build or a file that names none),
    // Nov 9, after Hammer's start and a session back on Cybex by name, is on Hammer by its mark; Hammer kept as plates.
    {
      const P = await open48(MP, "S.sessions.push(mk('u1', '2026-11-09', 70, [12, 12, 12])); S.exercises.find(e => e.id === 'machPress').machineKind = { c1: 'plates' };"); const X = H48(P);
      const onOf = () => P.ev(() => { const x = (window.__ironlog.IDX().byEx.machPress || []).find(q => q.sid === 'u1'); return x ? x.mk : null; });
      const before = await onOf();
      await P.ev(() => { const L = window.__ironlog; L.ui.tab = 'history'; L.ui.histOpen = 'u1'; L.render(); }); await wait(200);
      await P.tap('#view [data-act="histEdit"][data-id="u1"]', 300);
      const a = await X.look();
      await P.page.fill(field('r', 0, 2), '11'); await P.ev(() => { const el = document.activeElement; if (el && el.blur) el.blur(); }); await wait(80);
      await X.finish();
      const after = await onOf();
      ok48(before === 'c1' && a.machine === 'c1' && a.head === 'TOTAL' && after === 'c1', 'an edit of a session naming no machine, on Hammer by its mark though the session before it was on Cybex by name: the edit is on Hammer, reads its plates, and is saved there', { before, a, after });
      await P.close();
    }

    // A past workout reads the machine of its own day (REV42-10): Cybex set to plates, the workout discarded, a past
    // workout for Oct 30, when the lift was on Hammer: on Hammer, a stack, asking 70.
    {
      const P = await open48(); const X = H48(P);
      await start(P); await X.kindTo('plates'); await X.discard();
      await X.past('2026-10-30'); const a = await X.look();
      ok48(a.machine === 'c1' && a.head === 'STACK' && all(a, '70'), 'Cybex set to plates and the workout discarded, a past workout for Oct 30 is on Hammer, a stack, asking 70', a);
      await P.close();
    }

    // Edit exercise shows the lift as on the machine it is on and saves the lift's own setting: left as shown, every
    // machine keeps its kind; how it is loaded changed there, every machine reads it (REV42-2).
    {
      const P = await open48(); const X = H48(P);
      await start(P); await X.kindTo('plates');
      const shown = await X.editor(); await X.save();
      const a = await X.look();
      ok48(shown.load === 'Total on the Implement' && shown.plates === 'Plates per Side, No Bar' && a.head === 'TOTAL' && all(a, '85') && a.load === null && a.plates === null && JSON.stringify(a.kinds) === '{"0":"plates"}',
        'Edit Exercise on Cybex, kept as plates, shows the total on plates a side; saved as shown, the lift keeps its own setting and Cybex its plates (85)', { shown, a });
      await X.editor(); await X.loadTo('stack'); await X.save();
      const b = await X.look(); const step = await P.ev(() => { const L = window.__ironlog; return Math.round((L.usualStep(L.EX('machPress'), L.state.draft.ex[0].plan) / 0.45359237) * 100) / 100; });
      await X.pickM('c1'); const c = await X.look();
      ok48(b.head === 'STACK' && all(b, '90') && step === 10 && b.load === 'stack' && b.kinds === null && c.head === 'STACK',
        '"Weight is entered as" set to the stack there: a stack on every machine, Cybex stepping 10 lb again (90) though Plate Helper still says plates a side, and Hammer a stack', { b, step, c });
      await P.close();
    }
    // A lift set in Edit exercise to the total on the implement, Plate helper left on Automatic, as a plate machine was set
    // before (REV42-5): Hammer said to be a stack leaves Cybex as it was.
    {
      const P = await open48(MP, "S.exercises.find(e => e.id === 'machPress').load = 'total'; S.settings.gym = { u: 'lb', plates: [45, 35, 25, 10, 5, 2.5] };"); const X = H48(P);
      const seedGym = await P.ev(() => window.__ironlog.state.settings.gym.plates.join());
      await start(P); const a = await X.look();
      await X.pickM('c1'); await X.kindTo('stack'); const b = await X.look();
      await X.pickM('0'); const c = await X.look();
      const read = x => JSON.stringify([x.machine, x.head, x.grey, x.aria, x.load, x.plates]);
      ok48(seedGym === '45,35,25,10,5,2.5' && a.head === 'TOTAL' && b.head === 'STACK' && read(c) === read(a), 'a lift set to the total on the implement: Hammer said to be a stack, Cybex picked again reads as it did', { a, b, c });
      await P.close();
    }

    /* Carried forward: a workout done on plates at the top of the range steps up by two 2.5 lb plates the next time,
       Today's preview and the card alike, and + steps by them; the same machine said to be a stack steps by its 10 lb. */
    {
      const P = await lifter({ items: MP, fresh: true, seed, settings: { autoDone: false }, movable: true }); const X = H48(P);
      await start(P); await X.kindTo('plates'); await X.sets(0, 85, [12, 12, 12]); await X.finish();
      // The next day, as a lifter comes back to the gym.
      await P.ev(() => window.__setClock('2026-11-13T10:00:00'));
      const asked = await X.preview();
      await start(P);
      const a = await X.look();
      const strip = () => P.ev(() => document.querySelector('#blk-0 .stepr-c .stepr-v').textContent.trim());
      const la = await strip();
      await X.kindTo('stack');
      const b = await X.look(), lb = await strip();
      ok48(la === asDrawn('5 lb') && lb === asDrawn('10 lb'), 'the pill says the machine\'s step: 5 lb on plates, 10 lb on a stack', { la, lb });
      await X.kindTo('plates');
      await P.tap('#view [data-act="sStep"][data-sf="w"][data-d="1"]', 200);
      const up = await P.ev(() => window.__ironlog.state.draft.ex[0].sets[0].w);
      ok48(asked === '90' && a.head === 'TOTAL' && all(a, '90') && Math.round(up / LB * 100) / 100 === 95 && b.head === 'STACK' && all(b, '95'),
        'done on plates at 85 x 12, 12, 12: the next workout asks 90 on Today and on the card, and + goes to 95; the machine said to be a stack asks 95, a 10 lb step', { asked, a, b, up: up / LB });
      await P.close();
    }

    // Saved and opened again; the switch in an edit of a saved session; what is stored.
    {
      const P = await open48(); const X = H48(P);
      await start(P); await X.kindTo('plates'); await X.sets(0, 85, [10, 10, 10]); await X.finish();
      await P.page.reload(); await wait(700);
      const kept = await P.ev(() => { const L = window.__ironlog, q = L.state.sessions.find(x => x.date === '2026-11-11'), e = L.state.exercises.find(x => x.id === 'machPress'); return { sets: q ? q.ex[0].sets.map(x => Math.round(x.w / 0.45359237)) : null, load: e.load || null, plates: e.plates || null, kinds: e.machineKind || null }; });
      ok48(kept.sets && kept.sets.join() === '85,85,85' && kept.load === null && kept.plates === null && JSON.stringify(kept.kinds) === '{"0":"plates"}', 'saved and opened again: the session holds 85 as typed, and Cybex is still on plates', kept);
      const qid = await P.ev(() => window.__ironlog.state.sessions.find(x => x.date === '2026-11-11').id);
      await P.ev(id => { const L = window.__ironlog; L.ui.tab = 'history'; L.ui.histOpen = id; L.render(); }, qid); await wait(200);
      await P.tap(`#view [data-act="histEdit"][data-id="${qid}"]`, 300);
      const te = await X.sheet(0); await X.kindTo('stack'); const se = await X.look();
      ok48(te === 'Weight and Equipment ✕ Machine Chest Press, on every day it\'s planned. Machine Total of the plates on it. Cybex Unit lb kg Loaded With Stack Plates Heaviest Available (lb) Load Step (lb) Load Jump % i Hold the Weight Stays at last time\'s weight on every day you do it. Next step up from 85 lb: 90 lb.' && se.head === 'STACK' && se.kinds === null, 'in an edit the sheet offers the switch too; Stack there puts Cybex back on the stack', { te, se });
      await X.discard();
      await P.close();
      const Q = await lifter({ items: MP });
      const st = await Q.ev(() => { const L = window.__ironlog; L.saveNow(); return { kind: /machineKind/.test(__stored()), keys: Object.keys(JSON.parse(JSON.stringify(L.state.exercises.find(x => x.id === 'machPress')))) }; });
      ok48(!st.kind && !st.keys.includes('machineKind'), 'a lift never switched is stored as it was, with no field for it', st);
      await Q.close();
    }
  }

  /* ---------- L-49: a load or reps far off, typed and not yet ticked, stays in its own row (2.80; V, 2026-11-30, NEW-263:
     2222 typed after a 100 lb set showed 2222 in every row under it and in the step strip on them). The rows under it
     show what they showed before, the strip on them too, and a tick there takes that; once it is fixed the rows follow
     the fix, and once it is logged as typed (Log it) it is the session's own and carried like any load. The same with
     Fill in loads on, and for reps far past the range. ---------- */
  if (run('L-49')) {
    const ok49 = okAs('L-49');
    const blur = P => P.ev(() => document.activeElement && document.activeElement.blur());
    const strip = P => P.ev(() => ((document.querySelector('#view .stepr') || {}).innerText || '').replace(/\s+/g, ' ').trim());
    const lbOf = kg => (kg == null ? null : Math.round(kg / LB * 100) / 100);
    {
      const P = await lifter({ items: [['bench', 4, 6, 10, REST_BENCH]], settings: { autoDone: false } });
      await start(P);
      await P.page.fill(field('w', 0, 0), '185'); await P.page.fill(field('r', 0, 0), '8'); await blur(P); await P.tap(tick(0, 0));
      await P.page.fill(field('w', 0, 1), '1855'); await blur(P); await wait(150);
      // Its tick asks about it, so no note says it first: one message, the question (V, 2026-11-10, Messages).
      const note = await P.page.evaluate(() => { const t = document.getElementById('toast'); return t && !t.hidden ? t.innerText : ''; });
      ok49(!/well above last time/.test(note), 'a slipped digit its tick will ask about is not also told in a note under the question', note);
      const a = await P.rows(0);
      ok49(a[1].w === '1855' && a[2].w === '~185' && a[3].w === '~185', 'a slipped digit (1855 after 185) stays in its own row: the rows under it still show 185 in grey', a);
      await P.page.fill(field('r', 0, 3), '8'); await wait(150);
      const st = await strip(P);
      ok49(/^SET 4 − 10\slb \+/.test(st), 'the step strip on a row under it says the bar\'s step, 10, nothing of 1855', st);
      await P.tap(tick(0, 3));
      const m0 = await P.modal(), s3 = (await P.draft()).ex[0].sets[3];
      ok49(!m0 && s3.done && lbOf(s3.w) === 185, 'a tick on that row takes 185 with no question', { m0, w: lbOf(s3.w), done: s3.done });
      // Where it was asked (the build before), Fix it, so the checks after it run on the screen as a lifter leaves it.
      if (m0) await mAlt(P);
      await P.page.fill(field('w', 0, 1), '190'); await blur(P); await wait(150);
      const b = await P.rows(0);
      ok49(b[2].w === '~190', 'fixed to 190, the row under it follows the fix', b);
      await P.page.fill(field('w', 0, 1), '1855'); await P.page.fill(field('r', 0, 1), '8'); await blur(P); await P.tap(tick(0, 1));
      const m1 = await P.modal();
      ok49(m1 && m1.kind === 'confirm' && /1855\slb is more than three times your heaviest set today, 185\slb/.test(m1.text), 'ticked, it is asked about first', m1);
      await mOk(P);
      const c = await P.rows(0), s1 = (await P.draft()).ex[0].sets[1];
      ok49(s1.done && lbOf(s1.w) === 1855 && c[2].w === '~1855', 'logged as typed, it is the session\'s own load: the row under it shows 1855', { c, w: lbOf(s1.w) });
      await P.close();
    }
    {
      // A lift with no suggestion yet: a load typed shows in grey on the empty rows under it.
      const P = await lifter({ items: [['bench', 4, 6, 10, REST_BENCH]], settings: { autoDone: false }, fresh: true });
      await start(P);
      await P.page.fill(field('w', 0, 0), '100'); await blur(P); await P.page.fill(field('r', 0, 0), '8'); await blur(P); await P.tap(tick(0, 0));
      const a0 = await P.rows(0);
      await P.page.fill(field('w', 0, 1), '1000'); await blur(P); await wait(150);
      const a = await P.rows(0);
      ok49(a0[2].w === '~100' && a[1].w === '1000' && a[2].w === '~100' && a[3].w === '~100', 'a lift with no suggestion: a slipped digit (1000 after 100) is not shown on the rows under it', { a0, a });
      await P.page.fill(field('r', 0, 1), '8'); await blur(P); await P.tap(tick(0, 1)); await mOk(P);
      const b = await P.rows(0);
      ok49(b[1].done && b[2].w === '~1000' && b[3].w === '~1000', 'a lift with no suggestion: logged as typed, the rows under it show it, as a load typed does', b);
      await P.close();
    }
    {
      /* A lift never done (NEW-269, V's preview, 2026-12-01: 20000 lb on Overhead Cable Triceps Extension ticked with no
         question). With nothing today and nothing on the lift, its load is read against what the log knows: its
         Heaviest Available, else the heaviest set logged on any lift (the bench's 185 lb here), as a slipped
         digit, an extra one typed (ten times). */
      const P = await lifter({ items: [['ohCableExt', 3, 8, 12, 75], ['bench', 3, 6, 10, REST_BENCH]], settings: { autoDone: false } });
      await start(P);
      await P.page.fill(field('w', 0, 0), '20000'); await P.page.fill(field('r', 0, 0), '8'); await blur(P); await P.tap(tick(0, 0));
      const m0 = await P.modal(), d0 = (await P.draft()).ex[0].sets[0].done;
      ok49(m0 && m0.kind === 'confirm' && /20000\slb is more than ten times your heaviest on any lift, 185\slb/.test(m0.text) && !d0, 'a lift never done: 20000 lb ticked is asked about first, against the heaviest set logged on any lift', { m0, d0 });
      if (m0) await mAlt(P);
      await P.page.fill(field('w', 0, 0), '60'); await blur(P); await P.tap(tick(0, 0));
      const m1 = await P.modal(), s0 = (await P.draft()).ex[0].sets[0];
      ok49(!m1 && s0.done && lbOf(s0.w) === 60, 'fixed to 60 lb, a first set no slip, it is ticked with no question', { m1, w: lbOf(s0.w) });
      await P.close();
    }
    {
      // The same lift with its Heaviest available set (150 lb): a first set past it is asked about, against it.
      const seed = `(S, L) => { const e = S.exercises.find(x => x.id === 'ohCableExt'); e.maxLoad = 150 * ${LB}; e.maxLoadU = 'lb'; }`;
      const P = await lifter({ items: [['ohCableExt', 3, 8, 12, 75]], seed, settings: { autoDone: false } });
      await start(P);
      await P.page.fill(field('w', 0, 0), '200'); await P.page.fill(field('r', 0, 0), '8'); await blur(P); await P.tap(tick(0, 0));
      const m0 = await P.modal();
      ok49(m0 && m0.kind === 'confirm' && /200\slb is more than the heaviest you have for this lift, 150\slb/.test(m0.text), 'a lift never done, with Heaviest Available 150 lb: 200 lb is asked about first, against it', m0);
      if (m0) await mAlt(P);
      await P.page.fill(field('w', 0, 0), '150'); await blur(P); await P.tap(tick(0, 0));
      const m1 = await P.modal();
      ok49(!m1 && (await P.draft()).ex[0].sets[0].done, 'at 150 lb, its heaviest available, it is ticked with no question', m1);
      await P.close();
    }
    {
      // Reps far past the range on a lift with no last time: the rows under it keep the range's bottom.
      const P = await lifter({ items: [['bench', 3, 6, 10, REST_BENCH]], settings: { autoDone: false }, fresh: true });
      await start(P);
      await P.page.fill(field('w', 0, 0), '100'); await P.page.fill(field('r', 0, 0), '105'); await blur(P); await wait(150);
      const a = await P.rows(0);
      ok49(a[0].r === '105' && a[1].r === '~6' && a[2].r === '~6', 'reps far past the range (105 on 6 to 10) stay in their own row: the rows under it keep 6', a);
      await P.page.fill(field('r', 0, 0), '10'); await blur(P); await wait(150);
      const b = await P.rows(0);
      ok49(b[1].r === '~10' && b[2].r === '~10', 'fixed to 10, the rows under it follow', b);
      await P.close();
    }
  }

  /* ---------- L-50: a load typed moves the rows under it that show the app's load in grey (the suggestion, a load carried
     down or the adjustment's), up to a row the lifter typed, whose own rows follow it; a load cleared gives them back what
     is above it (2.80, NEW-264; in grey alone since 2.97, when Fill In Suggested Loads went) ---------- */
  if (run('L-50')) {
    const ok50 = okAs('L-50');
    const blur = P => P.ev(() => document.activeElement && document.activeElement.blur());
    const P = await lifter({ items: [['bench', 4, 6, 10, REST_BENCH]], settings: { autoDone: false } });
    await start(P);
    const w = async () => (await P.rows(0)).map(x => x.w);
    const a = await w();
    await P.page.fill(field('w', 0, 0), '190'); await blur(P); await wait(150);
    const b = await w();
    ok50(a.every(x => x === a[0] && /^~\d+$/.test(x)) && b.join() === '190,~190,~190,~190', '190 typed in the first set moves the rows showing the suggestion under it', { a, b });
    await P.page.fill(field('w', 0, 2), '200'); await blur(P); await wait(150);
    await P.page.fill(field('w', 0, 0), '195'); await blur(P); await wait(150);
    const c = await w();
    ok50(c.join() === '195,~195,200,~200', 'a row the lifter typed keeps its load, and the row under it follows that row, not the first', c);
    await P.page.fill(field('w', 0, 0), ''); await blur(P); await wait(150);
    const d = await w();
    ok50(d[0] === a[0] && d[1] === a[0] && d[2] === '200' && d[3] === '~200', 'the first set\'s load cleared, the row under it takes the suggestion again', { d, a: a[0] });
    // + Set fills the new row from the one above it, as the app's: a load typed above moves it, and − Set takes it back with no question.
    await P.tap(btn('sAdd', 0), 250);
    const e = await w();
    await P.page.fill(field('w', 0, 2), '210'); await blur(P); await wait(150);
    const f = await w();
    await P.tap(btn('sDel', 0), 250);
    const m = await P.modal(), g = await w();
    ok50(e.length === 5 && e[4] === '~200' && f[3] === '~210' && f[4] === '~210' && !m && g.length === 4, '+ Set shows the new row at the row above it; a load typed above moves it, and − Set takes it back with no question', { e, f, m, g });
    await P.close();
    {
      /* A load the lifter typed is theirs whatever its number (REV43-F2): typed back down to the suggestion in set 3,
         it is not moved by a correction above, and − Set asks before taking it. */
      const Q = await lifter({ items: [['bench', 4, 6, 10, REST_BENCH]], settings: { autoDone: false } });
      await start(Q);
      const ww = async () => (await Q.rows(0)).map(x => x.w);
      const sw = (await ww())[0].replace('~', '');
      await Q.page.fill(field('w', 0, 0), String(+sw + 10)); await blur(Q); await wait(150);
      await Q.page.fill(field('w', 0, 2), sw); await blur(Q); await wait(150);
      await Q.page.fill(field('w', 0, 0), String(+sw + 15)); await blur(Q); await wait(150);
      const h = await ww();
      ok50(h.join() === [+sw + 15, '~' + (+sw + 15), sw, '~' + sw].join(), `a load typed equal to the suggestion (${sw} in set 3) is the lifter's: a correction above (to ${+sw + 15}) moves the rows above it, not it or the row under it`, h);
      await Q.close();
    }
  }

  /* ---------- L-18, with a set far off: Finish saves what each row showed when "Mark them done and save" was tapped
     (REV43-F1: a load far off logged as typed moved the rows under it to its load before they were
     ticked, so they were saved at a load they never showed) ---------- */
  if (run('L-18')) {
    const okF = okAs('L-18');
    const blur = P => P.ev(() => document.activeElement && document.activeElement.blur());
    {
      const seed = `(S, L) => { S.sessions = [{ id: 'l', date: '2026-11-07', dayIdx: 0, dayId: 'A', dayName: 'Push', routineId: 'R1', notes: '', ex: [{ exId: 'bench', rr: [6, 10], ps: 3, sets: [8, 8, 8].map(r => ({ w: 135 * ${LB}, r, rir: 2, done: true })) }] }]; }`;
      const P = await lifter({ items: [['bench', 3, 6, 10, REST_BENCH]], seed, settings: { autoDone: false } });
      await start(P);
      await P.page.fill(field('w', 0, 0), '285'); await P.page.fill(field('r', 0, 0), '5');
      await P.page.fill(field('r', 0, 1), '8'); await P.page.fill(field('r', 0, 2), '8'); await blur(P); await wait(200);
      const shown = (await P.rows(0)).map(x => x.w);
      await P.tap('#view [data-act="finish"]', 400);
      for (let k = 0; k < 6; k++) {
        const m = await P.modal(); if (!m) break;
        if (asks(m)) await mOk(P); else { await P.ev(() => window.__ironlog.ACT.mClose()); await wait(200); }
      }
      const saved = await P.ev(LB => { const S = window.__ironlog.state.sessions.find(x => x.id !== 'l'); return S ? S.ex[0].sets.map(x => `${Math.round(x.w / LB)}x${x.r}`) : null; }, LB);
      okF(saved && saved.join() === '285x5,135x8,135x8', '285 lb far off in set 1, sets 2 and 3 showing 135: Mark them done and save, then Log it, saves 285 x 5 and 135 x 8 twice, as the rows showed', { shown, saved });
      await P.close();
    }
  }

  /* ---------- L-51: the first screenful (V, 2026-12-02, option B on the canvas "Ironlog: workout screen options"): above
     the first lift, a workout in progress shows its name, its ? and one Workout button, the sheet of what a workout
     needs now and then; the target box says the target, then last time's date and the heaviest set on one line ---------- */
  if (run('L-51')) {
    const ok51 = okAs('L-51');
    const seed = `(S, L) => { const LB = ${LB}; const mk = (id, date, sets) => ({ id, date, dayIdx: 0, dayId: 'A', dayName: 'Push', routineId: 'R1', notes: '', ex: [{ exId: 'bench', rr: [6, 10], ps: 3, sets: sets.map(([w, r]) => ({ w: w * LB, r, rir: 2, done: true })) }] }); S.sessions = [mk('o', '2026-10-24', [[190, 8], [190, 7], [185, 7]]), mk('l', '2026-11-07', [[185, 8], [185, 8], [185, 7]])]; }`;
    const P = await lifter({ items: [['bench', 3, 6, 10, REST_BENCH], ['dbLateral', 2, 10, 15, REST_RAISE]], seed, settings: { autoDone: false } });
    await start(P);
    const top = await P.ev(() => {
      const ph = document.querySelector('#view .ph');
      const acts = [...ph.querySelectorAll('[data-act], input')].map(x => x.dataset.act || x.dataset.bind || x.tagName.toLowerCase());
      // 3.0: last time and the heaviest set are two cells of the strip over the sets, side by side.
      const cells = [...document.querySelectorAll('#strip-0 > .sp2 > div')];
      const box = cells.map(c => `${c.querySelector('.l').textContent.trim()}: ${c.querySelector('.v').textContent.trim()}`);
      const tops = cells.map(c => Math.round(c.getBoundingClientRect().top));
      const last = [...document.querySelectorAll('#blk-0 .sg:not(.head) .ls')].map(x => x.textContent.replace(/\s+/g, '').trim());
      const first = document.querySelector('#view input[data-f="w"][data-b="0"][data-s="0"]').getBoundingClientRect().top;
      const fin = [...document.querySelectorAll('#view .fin3 [data-act]')].map(x => x.dataset.act);
      return { acts, box, tops, last, first: Math.round(first), h: innerHeight, fin };
    });
    ok51(top.acts.join() === 'wkMenu' && top.fin.join() === 'discard,finish', 'a workout in progress shows one Workout button above the first lift; Discard stays beside Complete Workout', top);
    ok51(top.box.join(' | ') === 'Last, Nov 7: 23 reps | Heaviest, Oct 24: 190×8' && top.tops[0] === top.tops[1] && top.last.join() === '185×8,185×8,185×7', 'the strip says last time\'s date and the heaviest set side by side, the sets in the Last column', top);
    ok51(top.first < top.h * 0.56, `the first set's row starts in the top 56% of a 390 x 844 screen (at ${top.first})`, top);
    await P.tap('#view [data-act="wkMenu"]', 300);
    // 3.0: the sheet's rows by name, in order (tests/workout-menu.js reads them the same way).
    const sheet = await P.ev(() => { const m = document.querySelector('#modal .sheet'); return { kind: window.__ironlog.ui.modal && window.__ironlog.ui.modal.kind, items: [...m.querySelectorAll('.nav b, .stk b, .mg .btn')].map(x => x.textContent.trim()), date: !!m.querySelector('input[data-bind="draftDate"]'), focus: document.activeElement && document.activeElement.tagName.toLowerCase() }; });
    ok51(sheet.kind === 'wkmenu' && sheet.items.join() === 'Short on Time,Limited Equipment,How Do You Feel?,Same as Last Time,Date,Bodyweight,Reps in Reserve,Rest Timer,Save for Later,Discard' && sheet.date && sheet.focus !== 'input', 'Workout opens a sheet: Short on Time, Limited Equipment, How Do You Feel?, Same as Last Time, the date, Bodyweight, Reps in Reserve, Rest Timer, Save for Later and Discard, with no field taking the keyboard', sheet);
    const tips = await P.ev(() => ['bwOpen', 'wkAway'].map(o => (document.querySelector(`#modal [data-op="${o}"]`) || {}).dataset?.tip || ''));
    ok51(/without leaving the workout/.test(tips[0]) && /saved as you go/.test(tips[1]), 'Bodyweight and Save for Later keep their tips in the sheet', tips);
    await P.tap('#modal [data-op="chkOpen"]', 300);
    ok51(((await P.modal()) || {}).kind === 'checkin', 'Check-in there opens the check-in', await P.modal());
    await P.ev(() => window.__ironlog.ACT.mClose()); await wait(150);
    await P.tap(tick(0, 0), 250);
    await P.tap('#view [data-act="wkMenu"]', 300); await P.tap('#modal [data-op="discard"]', 300);
    const ask = await P.modal();
    ok51(ask && ask.kind === 'confirm' && ask.title === 'Discard This Workout?' && /^Discard This Workout\? 1 set goes with it\. /.test(ask.text), 'Discard there, with a set logged, asks first', ask);
    if (ask) await P.ev(() => window.__ironlog.ACT.mClose()); await wait(150);
    await P.tap('#view [data-act="wkMenu"]', 300);
    await P.page.fill('#modal input[data-bind="draftDate"]', '2026-11-10'); await P.ev(() => document.activeElement.blur()); await wait(250);
    ok51((await P.draft()).date === '2026-11-10', 'the date changed there is the workout\'s', (await P.draft()).date);
    await P.ev(() => window.__ironlog.ACT.mClose()); await wait(150);
    await P.tap('#view [data-act="wkMenu"]', 300); await P.tap('#modal [data-op="wkAway"]', 300);
    ok51(!(await P.draft()) || (await P.toast()) === 'Saved. Resume it from Today.', 'Save for Later there sets the workout aside', await P.toast());
    await P.close();
    // A past workout keeps its date and minutes on the screen, which is what it records, and its sheet has no date.
    const Q = await lifter({ settings: { autoDone: false } });
    await Q.ev(() => { const L = window.__ironlog; L.ui.tab = 'history'; L.render(); }); await wait(150);
    await Q.tap('#view [data-act="pastOpen"]', 250);
    await Q.tap('#modal [data-act="pastGo"][data-day="0"]', 300);
    const pa = await Q.ev(() => [...document.querySelectorAll('#view .ph [data-act], #view .ph input')].map(x => x.dataset.act || x.dataset.bind));
    await Q.tap('#view [data-act="wkMenu"]', 300);
    const ps = await Q.ev(() => [...document.querySelectorAll('#modal .sheet input[data-bind], #modal .sheet .nav b, #modal .sheet .stk b, #modal .sheet .mg .btn')].map(x => x.dataset.bind || x.textContent.trim()));
    ok51(pa.join() === 'wkMenu,draftDate,draftMin' && !ps.includes('draftDate') && !ps.includes('Date') && ps.includes('Discard'), 'a past workout shows its date and minutes on the screen; its Workout sheet holds the rest', { pa, ps });
    await Q.close();
    /* Last time and the heaviest set too long for one line (NEW-272: last time below usual, the heaviest set older): each
       whole on its own line, the second starting its line with no dot, as they read before they were joined; never
       "Oct" on one line and "24" on the next. */
    const seed3 = `(S, L) => { const LB = ${LB}; const mk = (id, date, sets) => ({ id, date, dayIdx: 0, dayId: 'A', dayName: 'Push', routineId: 'R1', notes: '', ex: [{ exId: 'bench', rr: [6, 10], ps: 3, sets: sets.map(([w, r]) => ({ w: w * LB, r, rir: 2, done: true })) }] }); S.sessions = [mk('o', '2026-10-24', [[235, 10], [235, 10], [235, 9]]), mk('l', '2026-11-07', [[225, 8], [225, 8], [225, 7]])]; }`;
    const R = await lifter({ items: [['bench', 3, 6, 10, REST_BENCH]], seed: seed3, settings: { autoDone: false } });
    await start(R);
    /* 3.0: the two are cells of the strip over the sets, side by side, each with its date over its sets, where 2.98
       wrapped one line of two facts with a dot between them. */
    const line = async () => R.ev(() => {
      const st = document.getElementById('strip-0'), sr = st.getBoundingClientRect();
      const one = el => { const Rg = document.createRange(); Rg.selectNodeContents(el); const rs = [...Rg.getClientRects()].filter(r => r.width > 0); return { text: el.textContent.trim(), lines: new Set(rs.map(r => Math.round(r.top))).size, top: Math.round(rs[0].top), left: Math.min(...rs.map(r => r.left)), right: Math.max(...rs.map(r => r.right)) }; };
      const facts = [...st.querySelectorAll(':scope > .sp2 > div')].map(c => { const l = one(c.querySelector('.l')), v = one(c.querySelector('.v')); return { text: `${l.text}: ${v.text}`, lines: l.lines, vlines: v.lines, top: l.top, left: Math.min(l.left, v.left), right: Math.max(l.right, v.right) }; });
      return { text: facts.map(f => f.text).join(' · '), facts, fits: st.scrollWidth <= st.clientWidth && facts.every(f => f.left >= sr.left && f.right <= sr.right + 0.5), dots: st.querySelectorAll('.fdot').length };
    });
    for (const w of [393, 375, 430]) {
      await R.page.setViewportSize({ width: w, height: 852 }); await wait(200);
      const l = await line();
      ok51(l.text === 'Last, Nov 7: 23 reps · Heaviest, Oct 24: 235×10' && l.facts.length === 2 && l.facts.every(f => f.lines === 1 && f.vlines === 1) && l.facts[1].top === l.facts[0].top && l.facts[1].left > l.facts[0].right && l.fits && !l.dots,
        `at ${w} px last time and the heaviest set are a cell each, side by side, each date whole on its line and each set whole under it, nothing cut off and no dot (NEW-272)`, l);
    }
    await R.close();
  }

  /* ---------- L-52: the line under a lift's name (UAT-15, V 2026-12-02): the plan's muscle, sets and range, and effort,
     on one line on the row of the unit badge, from under the name to the badge, at every phone width from 375 px, on
     every library lift at the plan a new lift is given; no rest seconds (the timer says them as it starts, L-14); at
     320 px each fact whole; a pill (an injury, a new machine) with no dot before it ---------- */
  if (run('L-52')) {
    const ok52 = okAs('L-52');
    const seed = `(S, L) => { S.routines[0].days[0].items = L.libExercises().map((e, k) => ({ uid: 'q' + k, exId: e.id, ...L.defPlan(e.id), ss: null })); }`;
    const P = await lifter({ fresh: true, seed, settings: { autoDone: false } });
    await start(P);
    await openEvery(P);
    const read = () => P.ev(() => {
      const d = window.__ironlog.state.draft;
      return [...document.querySelectorAll('#view section.block:not(.folded)')].map(sec => {
        const bi = +sec.id.slice(4), p = sec.querySelector('.bh-sub p.small.muted'), u = sec.querySelector('[data-act="equipOpen"]'), h = sec.querySelector('.bh h3');
        const pr = p.getBoundingClientRect(), ur = u.getBoundingClientRect(), hr = h.getBoundingClientRect();
        const text = p.textContent.replace(/\s+/g, ' ').trim();
        const pieces = [...p.querySelectorAll('.bmus, .u-wsnw, .tag, .sslbl')];
        return {
          name: h.textContent.trim(), text, lines: Math.round(pr.height / parseFloat(getComputedStyle(p).lineHeight)),
          row: Math.abs((pr.top + pr.bottom) / 2 - (ur.top + ur.bottom) / 2) <= 3 && pr.top >= hr.bottom, left: Math.abs(pr.left - hr.left) <= 1, beside: pr.right <= ur.left,
          rest: text.includes(' · ' + d.ex[bi].plan.rest + 's'), whole: pieces.length >= 2 && pieces.every(x => new Set([...x.getClientRects()].map(r => Math.round(r.top))).size === 1)
        };
      });
    });
    const n = await P.ev(() => window.__ironlog.libExercises().length);
    for (const w of [375, 390, 393, 414, 430]) {
      await P.page.setViewportSize({ width: w, height: 844 }); await wait(250);
      const rows = await read();
      const bad = rows.filter(r => r.lines !== 1 || !r.row || !r.left || !r.beside || r.rest);
      ok52(rows.length === n && n > 150 && !bad.length, `at ${w} px each of the ${n} library lifts says its muscle, sets and range, and effort on one line, on the badge's row from under its name to the badge, with no rest seconds`, { n: rows.length, bad: bad.slice(0, 6), of: bad.length });
    }
    await P.page.setViewportSize({ width: 320, height: 844 }); await wait(250);
    const narrow = await read();
    const broken = narrow.filter(r => !r.whole || r.lines > 2 || !r.row || r.rest);
    ok52(narrow.length === n && !broken.length, `at 320 px each fact on each line stays whole (the muscle, the sets and range, the effort), on two lines at most, on the badge's row`, { bad: broken.slice(0, 6), of: broken.length, twoLines: narrow.filter(r => r.lines === 2).length });
    await P.close();
    // An injury the lift loads and a superset: each pill stands on its own, whole, with no dot before it.
    const seed2 = `(S) => { S.injuries = [{ id: 'j1', m: 'chest', note: '', date: '${DAY}' }]; S.routines[0].days[0].items.forEach(it => { if (it.exId === 'dbLateral') it.ss = 'A'; }); S.routines[0].days[0].items.push({ uid: 'z1', exId: 'reversePecDeck', sets: 3, repMin: 12, repMax: 20, rir: 1, rest: 60, ss: 'A' }); }`;
    const Q = await lifter({ seed: seed2, settings: { autoDone: false } });
    await start(Q); await openEvery(Q);
    await Q.page.setViewportSize({ width: 393, height: 852 }); await wait(250);
    const tags = await Q.ev(() => [...document.querySelectorAll('#view section.block .bh-sub p.small.muted')].map(p => {
      const pill = p.querySelector('.tag, .sslbl');
      return { text: p.textContent.replace(/\s+/g, ' ').trim(), pill: !!pill && pill.getClientRects().length === 1, lines: Math.round(p.getBoundingClientRect().height / parseFloat(getComputedStyle(p).lineHeight)) };
    }));
    // 3.0: the injury is said on the strip over the sets ("Chest: go easy" over the load, then its line), not by a pill on the line under the name.
    const inj = await Q.ev(() => ({ cell: window.__target(0), line: [...document.querySelectorAll('#strip-0 > p.x')].map(p => p.innerText.replace(/\s+/g, ' ').trim()).join(' | '), whole: new Set([...document.querySelector('#strip-0 > div .l').getClientRects()].map(r => Math.round(r.top))).size === 1 }));
    ok52(tags.length === 3 && /^Chest · 3 × 6-10 @3\+ RIR$/.test(tags[0].text) && tags[0].lines === 1 && inj.cell === 'Chest: go easy: 185 lb' && inj.whole && inj.line === 'Chest injury: go no heavier than 185 lb, keep 3 or more reps in reserve, and stop if it hurts.' && /^A1 Side Delts · 2 × 10-15 @2 RIR$/.test(tags[1].text) && /^A2 Rear Delts · 3 × 12-20 @1 RIR$/.test(tags[2].text) && tags.every(t => !/·\s*(Injury|New machine)/i.test(t.text)) && tags.slice(1).every(t => t.pill && t.lines === 1),
      'a bench with a flagged chest says "Chest: go easy" on its strip, whole, with the injury\'s line under it, and the line under its name stays one line; a superset\'s lines start with A1 and A2 and fit on one line at 393 px', { tags, inj });
    await Q.close();
  }

  /* ---------- L-54: an exercise's name keeps to two lines beside the card's three round buttons (NEW-274, V 2026-12-03,
     "All of mine": a smaller title for a name past two lines). A name that runs past two lines at the title's size is
     drawn a size smaller, then the smallest; one that fits keeps the title's size. Every library lift at 375, 390, 393,
     414 and 430 px fits two lines; at 320 px, where the buttons take half the row, the longest keep three ---------- */
  if (run('L-54')) {
    const ok54 = okAs('L-54');
    const P = await lifter({ fresh: true, settings: { autoDone: false } });
    await start(P);
    // Every library lift a card of its own in the workout, as Add exercise puts it there.
    const total = await P.ev(() => { const L = window.__ironlog, d = L.state.draft; const lib = L.libExercises(); d.ex = lib.map(e => ({ exId: e.id, plan: { ...d.ex[0].plan }, sets: [{ w: '', r: '', done: false }] })); L.saveNow(); L.render(); return lib.length; });
    // The lines the name's own words take (its note's i beside it is a button, not the name).
    const read = () => P.ev(() => [...document.querySelectorAll('#view .bh h3')].map(h => {
      const nm = h.querySelector('span[id^="bhn-"]') || h, tops = [];
      for (const n of nm.childNodes) if (n.nodeType === 3 && n.textContent.trim()) { const r = document.createRange(); r.selectNodeContents(n); for (const x of r.getClientRects()) if (x.width > 1 && !tops.some(t => Math.abs(t - x.top) < 6)) tops.push(x.top); }
      return { name: nm.textContent.trim(), lines: tops.length, size: parseFloat(getComputedStyle(h).fontSize) };
    }));
    const base = await P.ev(() => { const h = document.createElement('h3'); const b = document.querySelector('#view .bh'); b.appendChild(h); const v = parseFloat(getComputedStyle(h).fontSize); h.remove(); return v; });
    for (const w of [375, 390, 393, 414, 430, 320]) {
      await P.page.setViewportSize({ width: w, height: 844 }); await wait(250);
      const t = await read();
      const over = t.filter(x => x.lines > 2), small = t.filter(x => x.size < base);
      if (w !== 320) ok54(t.length === total && !over.length, `at ${w} px every library lift's name takes at most two lines (${small.length} drawn smaller)`, over.slice(0, 6));
      /* A name's note i sits on the last line of its words (NEW-344: 45° Hyperextension at 390 px), for at most one size
         below what the name's lines need: past that the i takes a line of its own, as on the drawings V saw, rather than
         the name dropping to the smallest size (the design check-in's F1, NEW-370: 15 px at 375 px beside 24 px titles). */
      if (w !== 320) {
        const fit = await P.ev(() => {
          const STEPS = ['fit1', 'fit2', 'fit3'];
          const rowsOf = h => { const nm = h.querySelector('span[id^="bhn-"]') || h, rows = []; for (const n of nm.childNodes) if (n.nodeType === 3 && n.textContent.trim()) { const r = document.createRange(); r.selectNodeContents(n); for (const x of r.getClientRects()) if (x.width > 1) rows.push(x); } return rows; };
          const linesOf = h => { const tops = []; for (const x of rowsOf(h)) if (!tops.some(t => Math.abs(t - x.top) < 6)) tops.push(x.top); return tops.length; };
          const alone = h => { const b = h.querySelector('button'); if (!b) return false; const r = b.getBoundingClientRect(), mid = r.top + r.height / 2, rows = rowsOf(h); return rows.length > 0 && rows.every(x => mid > x.bottom); };
          const level = h => STEPS.findIndex(c => h.classList.contains(c)) + 1;
          const set = (h, n) => { h.classList.remove(...STEPS); if (n) h.classList.add(STEPS[n - 1]); };
          const out = { tooSmall: [], aloneButFits: [] };
          for (const h of document.querySelectorAll('#view .bh h3')) {
            if (!h.querySelector('button')) continue;
            const drawn = level(h), wasAlone = alone(h);
            let need = 0; set(h, 0); while (need < 3 && linesOf(h) > 2) set(h, ++need);
            const nextAlone = need < 3 ? (set(h, need + 1), alone(h)) : true;
            set(h, drawn);
            const name = h.textContent.trim();
            if (drawn > need + 1) out.tooSmall.push({ name, drawn, need });
            if (wasAlone && !nextAlone && drawn === need) out.aloneButFits.push(name);
          }
          return out;
        });
        ok54(!fit.tooSmall.length, `at ${w} px no name is drawn more than one size below what its lines need to keep its i beside it`, fit.tooSmall.slice(0, 6));
        ok54(!fit.aloneButFits.length, `at ${w} px a name's i is on a line of its own only where one size smaller would not bring it beside the name`, fit.aloneButFits.slice(0, 6));
      }
      // At 320 px the buttons take half the row: the longest names keep three lines at the smallest size, never more
      // (on 2.81, 91 took three to five at the title's size).
      else ok54(t.length === total && over.every(x => x.lines <= 3 && x.size < base), `at 320 px a name past two lines is drawn smallest and takes three lines at most (${over.length})`, over.filter(x => x.lines > 3 || x.size === base).slice(0, 12));
      // A name is drawn smaller only where it, or its i on a line of its own, would run past two lines at the title's size.
      const needless = await P.ev(() => [...document.querySelectorAll('#view .bh h3.fit1, #view .bh h3.fit2, #view .bh h3.fit3')].filter(h => {
        const was = h.className; h.classList.remove('fit1', 'fit2', 'fit3');
        const nm = h.querySelector('span[id^="bhn-"]') || h, tops = [], rows = [];
        for (const n of nm.childNodes) if (n.nodeType === 3 && n.textContent.trim()) { const r = document.createRange(); r.selectNodeContents(n); for (const x of r.getClientRects()) if (x.width > 1) { rows.push(x); if (!tops.some(q => Math.abs(q - x.top) < 6)) tops.push(x.top); } }
        const b = h.querySelector('button'), br = b && b.getBoundingClientRect();
        const iAlone = !!br && rows.length > 0 && rows.every(x => br.top + br.height / 2 > x.bottom);
        h.className = was; return tops.length <= 2 && !iAlone;
      }).map(h => h.textContent.trim()));
      ok54(!needless.length && t.some(x => x.size === base), `at ${w} px a name is drawn smaller only where it would take three lines, or leave its i on a line of its own, at the title's size (${base} px)`, needless.slice(0, 6));
    }
    await P.close();
  }

  /* ---------- L-55: a number and its unit stay on one line (NEW-273: at 320 px "Today: 31+ reps over 3 sets at 185" then
     "lb" on the next, 142 times across the library's lifts). Every lift's card with a last session, at 320 to 430 px:
     no load, distance or time is split from its unit at the end of a line ---------- */
  if (run('L-55')) {
    const ok55 = okAs('L-55');
    const P = await lifter({ settings: { autoDone: false } });
    // Every library lift on the day's plan and done once last week, so each card opens with its target line: a load and
    // its unit ("Today: 31+ reps over 3 sets at 185 lb").
    await P.ev(() => { const L = window.__ironlog; const lib = L.libExercises().filter(e => !e.timed);
      const day = L.state.routines[0].days[0]; day.items = lib.map((e, k) => ({ uid: 'u' + k, exId: e.id, sets: 3, repMin: 8, repMax: 12, rir: 2, rest: 90, ss: null }));
      L.state.sessions = [{ id: 'all', date: '2026-11-04', dayIdx: 0, dayId: day.id, dayName: day.name, routineId: L.state.routines[0].id, notes: '', ex: lib.map(e => ({ exId: e.id, rr: [8, 12], ps: 3, sets: [10, 10, 9].map(r => ({ w: e.bw ? 11.34 : 83.91, r, rir: 2, done: true })) })) }];
      L.state = L.normalize(L.state); L.invalidate(); L.saveNow(); L.render(); });
    await start(P);
    const split = () => P.ev(() => {
      const out = []; const w = document.createTreeWalker(document.getElementById('view'), NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) for (const m of n.textContent.matchAll(/\d[\s ](lb|kg|km|mi|cm|min|sec)\b/g)) {
        const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
        const tops = new Set([...r.getClientRects()].filter(x => x.width > 0).map(x => Math.round(x.top)));
        if (tops.size > 1) out.push(n.textContent.replace(/\s+/g, ' ').trim().slice(0, 90));
      }
      return out;
    });
    for (const w of [320, 375, 393, 430]) {
      await P.page.setViewportSize({ width: w, height: 844 }); await wait(250);
      const bad = await split();
      ok55(!bad.length, `at ${w} px no number is split from its unit at the end of a line`, [bad.length, ...bad.slice(0, 4)]);
    }
    await P.close();
  }

  /* ---------- L-56: a field's text is the lifter's (REV44-1, the independent review of 2.82 and 2.83): the no-break space
     L-55's rule puts between a number and its unit where text is drawn is never put into a field the app reads back. A
     note typed in a workout, opened again and saved with nothing typed; the backup text to copy, pasted back in; a
     lift's Notes and Cues with a word added: each saved as typed. Fails on 2.82 (a note saved with two no-break
     spaces) ---------- */
  if (run('L-56')) {
    const ok56 = okAs('L-56');
    const P = await lifter({ settings: { autoDone: false } });
    const NOTE = 'Seat 4, 20 kg plates a side, rest 2 min';
    const nbsp = t => [...(t || '')].filter(c => c === '\u00a0').length;
    await P.ev(() => { const L = window.__ironlog; L.act(() => { L.state.sessions[0].notes = 'Felt good, added 5 lb, 90 sec rests'; L.state.exercises.find(e => e.id === 'bench').note = 'Use the 20 kg bar'; }); });
    await start(P);
    const openNote = async () => { await P.tap('#view [data-act="bMenu"][data-b="0"]', 200); await P.tap('#modal [data-op="bNote"]', 250); };
    await openNote(); await P.page.fill('#mNote', NOTE); await P.tap('#modal [data-act="noteSave"]', 250);
    await openNote(); await P.tap('#modal [data-act="noteSave"]', 250);
    const n2 = await P.ev(() => window.__ironlog.state.draft.ex[0].note);
    ok56(n2 === NOTE, 'a note opened again and saved with nothing typed is the note as typed', { saved: JSON.stringify(n2), nbsp: nbsp(n2) });
    await P.ev(() => { const L = window.__ironlog; L.act(() => { L.state.draft = null; }); L.ui.tab = 'settings'; L.render(); }); await wait(150);
    const before = await P.ev(() => JSON.stringify(window.__ironlog.state.sessions.map(x => x.notes)));
    await P.ev(() => window.__ironlog.ACT.showBackup({ dataset: {} })); await wait(250);
    const text = await P.ev(() => document.getElementById('mText').value);
    await P.ev(() => window.__ironlog.ACT.mClose()); await wait(100);
    await P.ev(() => window.__ironlog.ACT.pasteImport({ dataset: {} })); await wait(200);
    await P.page.fill('#mText', text); await P.tap('#modal [data-act="importText"]', 400);
    if (await P.ev(() => { const m = window.__ironlog.ui.modal; return !!m && m.kind === 'confirm'; })) await P.tap('#modal [data-act="mOk"]', 400);
    const after = await P.ev(() => JSON.stringify(window.__ironlog.state.sessions.map(x => x.notes)));
    ok56(nbsp(text) === 0 && after === before, 'the backup text to copy is the log, and pasted back its notes are as typed', { nbsp: nbsp(text), same: after === before });
    await P.ev(() => window.__ironlog.ACT.exEdit({ dataset: { ex: 'bench' } })); await wait(250);
    await P.ev(() => { const d = document.querySelector('#modal details.more'); if (d) d.open = true; }); await wait(80);
    await P.page.click('#modal textarea[data-ebind="note"]'); await P.page.keyboard.press('End'); await P.page.keyboard.type(' today'); await wait(80);
    await P.tap('#modal [data-act="exSave"]', 300);
    const en = await P.ev(() => window.__ironlog.state.exercises.find(e => e.id === 'bench').note);
    ok56(en === 'Use the 20 kg bar today', "a lift's Notes and Cues with a word added is saved as typed", JSON.stringify(en));
    ok56(!P.errors.length, 'no page errors', P.errors);
    await P.close();
  }

  /* ---------- L-53: a new install starts with reps in reserve off and auto-mark on (V, 2026-12-03: "No wonder new users
     with less gym knowledge are overwhelmed if rir is being forced onto them"); a phone in use keeps its own. Where a
     lifter meets it, it can be switched either way, by its name as Settings says it (V, 19:15: "Your lack of
     capitalization ... can be confusing", NEW-277), with Undo: the workout's ? ends with **Turn On** **Reps in Reserve**
     while it is off and **Turn Off** **Reps in Reserve** while it is on, and the recap after the next workout says once on
     the phone that it can be turned on, or that it is optional and can be turned off (V: "existing phones can keep rir
     but maybe add a one time ... on how to simply disable rir and or that its not mandatory", NEW-278). A switch in
     the ? counts as said ---------- */
  if (run('L-53')) {
    const ok53 = okAs('L-53');
    const N = await open(FILE, { w: 390, h: 844, realStarter: true, clock: DAY + 'T10:00:00' });
    const shipped = await N.page.evaluate(() => { const s = window.__ironlog.state.settings; return { rirMode: s.rirMode, autoDone: s.autoDone }; });
    ok53(shipped.rirMode === 'off' && shipped.autoDone === true, 'a new install starts with reps in reserve off and auto-mark on', shipped);
    await N.browser.close();
    /* 3.0: the workout has no ?. Where a lifter meets Reps in Reserve in a workout is the "Workout" menu's switch, by
       the setting's name (tests/workout-menu.js "Reps in Reserve turns on in place"): the menu opened, the switch as it
       reads, and the switch tapped. */
    const swOf = async X => { if (!(await X.modal())) await X.tap('#view [data-act="wkMenu"]', 250); return X.ev(() => { const b = document.querySelector('#modal .sheet .swt[data-act="wkRir"]'), row = b && b.closest('.nav'); return b ? { name: row.querySelector('.a b').textContent.trim(), sub: (row.querySelector('.a span') || {}).textContent || '', on: b.getAttribute('aria-checked'), label: b.getAttribute('aria-label'), kind: window.__ironlog.ui.modal.kind } : null; }); };
    const swTap = async X => { if (!(await X.modal())) await X.tap('#view [data-act="wkMenu"]', 250); await X.tap('#modal .sheet .swt[data-act="wkRir"]', 300); };
    const rirShown = X => X.ev(() => document.querySelectorAll('#view [data-f="rir"]').length);
    const toastOf = X => X.ev(() => { const t = document.getElementById('toast'); return { text: t && !t.hidden ? t.innerText.replace(/\s+/g, ' ').trim() : '', undo: !!(t && t.querySelector('[data-act="undo"]')), bold: t ? [...t.querySelectorAll('b')].map(x => x.textContent) : [] }; });
    const finishAll = async X => { for (const [b, n] of [[0, 3], [1, 2]]) { await openIf(X, b); for (let k = 0; k < n; k++) await X.tap(tick(b, k), 150); } await X.tap('#view [data-act="finish"]', 400); };
    const recapOf = X => X.ev(() => { const m = window.__ironlog.ui.modal, t = document.getElementById('rirTip'), b = document.querySelector('#modal [data-act="rirSwitch"]');
      return { kind: m && m.kind, tip: t ? t.textContent.replace(/\s+/g, ' ').trim() : null, bold: t ? [...t.querySelectorAll('b')].map(x => x.textContent) : [], btn: b ? b.textContent.trim() : null, v: b ? b.dataset.v : null, mode: window.__ironlog.state.settings.rirMode }; });

    // A new phone, in the workout: nothing of RIR, and the ? turns it on.
    const P = await lifter({ newInstall: true, settings: { autoDone: false } });
    await start(P); await openAll(P);
    const shown = await P.ev(() => ({
      heads: [...document.querySelectorAll('#view .sg.head')].map(h => h.classList.contains('norir')),
      fields: document.querySelectorAll('#view [data-f="rir"], #view .rirstrip').length,
      lines: [...document.querySelectorAll('#view section.block .bh-sub p.small')].map(p => p.textContent.replace(/\s+/g, ' ').trim())
    }));
    ok53(shown.heads.length === 2 && shown.heads.every(Boolean) && shown.fields === 0 && shown.lines.every(l => !/RIR|RPE/.test(l)), 'the workout has no RIR column, no RIR box and no "@2 RIR" under a name', shown);
    const help = await swOf(P);
    ok53(help && help.kind === 'wkmenu' && help.name === 'Reps in Reserve' && help.label === 'Reps in Reserve' && help.sub === 'Rate how many reps you had left' && help.on === 'false', 'its Workout menu has a switch by the setting\'s name as Settings says it, Reps in Reserve, off, saying what it is for: to rate many reps you had left', help);
    await swTap(P);
    const sw1 = await swOf(P); await shutAll(P);
    const turned = { mode: await P.ev(() => window.__ironlog.state.settings.rirMode), sw: sw1, boxes: await rirShown(P) };
    ok53(turned.mode === 'on' && turned.sw.kind === 'wkmenu' && turned.sw.on === 'true' && turned.boxes === 5, 'the switch turns it on there and then, the menu still open and the switch on: the workout shows an RIR box on each set', turned);
    await swTap(P); const sw2 = await swOf(P); await shutAll(P);
    const back = { mode: await P.ev(() => window.__ironlog.state.settings.rirMode), sw: sw2, boxes: await rirShown(P) };
    ok53(back.mode === 'off' && back.sw.on === 'false' && back.boxes === 0, 'the switch tapped again puts it off, the boxes gone', back);
    await finishAll(P);
    const afterHelp = await recapOf(P);
    ok53(afterHelp.kind === 'recap' && afterHelp.tip === null, 'the recap then says nothing of it: switched in the ?, the lifter has chosen', afterHelp);
    await P.close();

    // A new phone's first recap: it can be turned on, once.
    const P2 = await lifter({ newInstall: true, settings: { autoDone: false } });
    await start(P2);
    await finishAll(P2);
    const rec = await recapOf(P2);
    ok53(rec.kind === 'recap' && rec.tip === 'Want to log how many reps you had left in each set? Turn on Reps in Reserve.' && rec.bold.join() === 'Reps in Reserve' && rec.btn === 'Turn On' && rec.v === 'on', 'the first workout\'s recap says reps in reserve can be turned on, with Turn on', rec);
    await P2.tap('#modal [data-act="rirSwitch"]', 300);
    const on = { ...(await recapOf(P2)), toast: await toastOf(P2) };
    ok53(on.mode === 'on' && /^Reps in Reserve is on. Rate each set in its RIR box/.test(on.toast.text) && on.toast.undo && on.tip === null && on.kind === 'recap', 'Turn on: reps in reserve on, said with Undo; the recap stays open without the line', on);
    await P2.tap('#toast [data-act="undo"]', 300);
    ok53((await P2.ev(() => window.__ironlog.state.settings.rirMode)) === 'off', 'Undo puts it off again', await P2.ev(() => window.__ironlog.state.settings.rirMode));
    await P2.ev(() => window.__ironlog.ACT.mClose()); await wait(150);
    // The next workout's recap, RIR still off: said once on this phone, so not again.
    await start(P2);
    await finishAll(P2);
    const again = await recapOf(P2);
    ok53(again.kind === 'recap' && again.tip === null && again.mode === 'off', 'the next recap says nothing of it: once on this phone', again);
    await P2.close();

    // A phone in use, rating its sets: told once that it is optional, and how to stop.
    const Q = await lifter({ settings: { autoDone: false } });
    await start(Q);
    const qHelp = await swOf(Q); await shutAll(Q);
    ok53(qHelp && qHelp.name === 'Reps in Reserve' && qHelp.label === 'Reps in Reserve' && qHelp.sub === 'Rate how many reps you had left' && qHelp.on === 'true', 'with it on, the Workout menu\'s switch reads on, by the same name: rating sets is optional, and it turns off there', qHelp);
    await finishAll(Q);
    const rated = await recapOf(Q);
    ok53(rated.kind === 'recap' && rated.tip === 'Logging how many reps you had left in each set is optional. Turn off Reps in Reserve if you\'d rather not.' && rated.bold.join() === 'Reps in Reserve' && rated.btn === 'Turn Off' && rated.v === 'off', 'a phone in use with it on: its next recap says once that it is optional, with Turn off', rated);
    await Q.tap('#modal [data-act="rirSwitch"]', 300);
    const off = { ...(await recapOf(Q)), toast: await toastOf(Q) };
    ok53(off.mode === 'off' && off.toast.text === 'Reps in Reserve is off. Every working set counts. Undo' && off.toast.undo && off.tip === null && off.kind === 'recap', 'Turn off: reps in reserve off, said with Undo; the recap stays open without the line', off);
    await Q.tap('#toast [data-act="undo"]', 300);
    ok53((await Q.ev(() => window.__ironlog.state.settings.rirMode)) === 'on', 'Undo puts it on again', await Q.ev(() => window.__ironlog.state.settings.rirMode));
    await Q.ev(() => window.__ironlog.ACT.mClose()); await wait(150);
    await start(Q);
    await finishAll(Q);
    const qAgain = await recapOf(Q);
    ok53(qAgain.kind === 'recap' && qAgain.tip === null && qAgain.mode === 'on', 'its next recap says nothing of it: once on this phone', qAgain);
    await Q.close();
  }

  /* ---------- L-61: one equipment idea for every lift whose equipment can differ (2.95, item 171; V 2026-12-21: the
     word by what lifters say). A bench or station lift, here 45° Hyperextension, has "Equipment" in its ⋯ menu where a
     machine lift has "Machine": the same sheet, the equipment it was done on listed by its last workout, its pencil to
     name it and say how it is set, and "Add Equipment". Naming the one in use keeps its numbers; adding one starts the
     lift there ("First time on Home Gym: ..."), with Undo; saved, the lift is on it next time, read from it alone; the
     first one picked again reads its own history. "New Machine or Gym" goes (on 45° Hyperextension it gave no way to put
     the machine in) ---------- */
  if (run('L-61')) {
    const ok61 = okAs('L-61');
    const seed = `(S, L) => { const mk = (id, date, rs) => ({ id, date, dayIdx: 0, dayId: 'A', dayName: 'Push', routineId: 'R1', notes: '', ex: [{ exId: 'hyperext', rr: [10, 15], ps: 3, sets: rs.map(r => ({ w: 0, r, rir: 2, done: true })) }] });
      S.sessions = [mk('h1', '2026-10-31', [14, 13, 12]), mk('h2', '2026-11-07', [15, 14, 13])]; }`;
    const P = await lifter({ items: [['hyperext', 3, 10, 15, 90], ['machPress', 3, 8, 12, 120]], fresh: true, seed, movable: true, settings: { autoDone: false } });
    // 3.0: the ⋯ menu's "Weight and Equipment" holds the row, named Machine or Equipment; `menu` gives that sheet's rows by name.
    const menu = b => equipRows(P, b);
    const sheet = async () => { await P.tap('#view [data-act="bMenu"][data-b="0"]', 200); await P.tap('#modal [data-act="bMenuDo"][data-op="equipOpen"]', 250); await P.tap('#modal [data-act="machineOpen"]', 250); return P.modal(); };
    const block = () => P.ev(() => { const e = document.getElementById('blk-0'); return { hint: window.__strip(0), line: ((e.querySelector('.mcline') || {}).innerText || '').replace(/\s+/g, ' ').trim() }; });
    const saved = date => P.ev(date => { const s = window.__ironlog.state.sessions.find(x => x.date === date); const b = s && s.ex.find(x => x.exId === 'hyperext'); return b ? { nw: b.nw || null, mc: b.mc || null, sid: s.id } : null; }, date);
    const doSets = async rs => { for (let i = 0; i < rs.length; i++) { await P.page.fill(field('r', 0, i), String(rs[i])); await P.ev(() => { const a = document.activeElement; if (a && a.blur) a.blur(); }); await P.tap(tick(0, i), 150); } };
    const finish = async () => { await P.ev(() => { const t = document.getElementById('toast'); if (t) t.hidden = true; }); await P.tap('#view [data-act="finish"]', 300); for (let k = 0; k < 6; k++) { const m = await P.modal(); if (!m) break; if (asks(m)) await mOk(P); else await P.ev(() => window.__ironlog.ACT.mClose()); await wait(200); } };
    const nextWeek = async t => { await P.ev(t => window.__setClock(t), t); await P.ev(() => { const L = window.__ironlog; L.invalidate(); L.ui.tab = 'today'; L.render(); }); await wait(150); await start(P); };

    await start(P);
    const menus = [await menu(0), await menu(1)];
    ok61(menus[0].includes('Equipment') && !menus[0].some(t => /New Machine|Same Machine/.test(t)) && menus[1].includes('Machine') && !menus[1].includes('Equipment'), 'the hyperextension\'s ⋯ menu has Equipment, no New Machine or Gym; the chest press\'s keeps Machine', menus);
    let m = await sheet();
    ok61(m && m.kind === 'machine' && /Equipment Nov 7 · BW × 15\s*✎\s*Add Equipment/.test(m.text) && !/Machine/.test(m.text), 'its sheet lists the equipment by its last workout, "Nov 7 · BW × 15", and Add Equipment', m && m.text);
    const before = (await block()).hint;
    // The pencil names the one in use and says how it is set: its numbers carry on.
    await P.tap('#modal [data-act="machineNaming"][data-k="0"]', 250);
    m = await P.modal();
    const ph = await P.ev(() => (document.getElementById('mcName') || {}).placeholder || null);
    ok61(m && /^This Equipment/.test(m.text) && /How You Set It/.test(m.text) && !/\(Optional\)/.test(m.text) && ph === 'Home Gym', 'its pencil opens This Equipment: a name, Home Gym as the example, and How You Set It', { text: m && m.text, ph });
    await P.page.fill('#mcName', '45° Bench'); await P.page.fill('#mcSet', 'Pad at hip');
    await P.tap('#modal [data-act="machineNameSave"]', 300);
    await P.ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); }); await wait(150);
    let b = await block();
    ok61(b.line === 'Equipment: 45° Bench · Pad at hip' && b.hint === before && /^Target, BW: \d+\+ total reps · /.test(b.hint), 'named, the card says "Equipment: 45° Bench · Pad at hip" and its target is the one it had', { b, before });
    // Add Equipment: a new one, named, starts the lift there, with Undo.
    m = await sheet();
    await addMachine(P, 'Home Gym');
    b = await block();
    ok61(/^45° Hyperextension: Home Gym$/.test(await P.toast()) && b.hint === 'First time: 10+ reps a set First time on Home Gym: bodyweight only, 10 to 15 reps. Stop with about 2 reps to spare.' && b.line === 'Equipment: Home Gym', 'Add Equipment, named Home Gym: "First time on Home Gym: bodyweight only, 10 to 15 reps. Stop with about 2 reps to spare."', { t: await P.toast(), b });
    await P.tap('#toast [data-act="undo"]', 250);
    b = await block();
    ok61(b.hint === before && b.line === 'Equipment: 45° Bench · Pad at hip', 'Undo puts it back on the 45° bench, its target as it was', b);
    m = await sheet(); await addMachine(P, 'Home Gym');
    await P.ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); }); await wait(150);
    await doSets([12, 12, 11]);
    await finish();
    const day1 = await saved('2026-11-11');
    ok61(day1 && day1.nw === true && day1.mc === day1.sid, 'saved, the workout marks the lift on new equipment, named by its own id as every machine\'s is', day1);
    // A week later: on Home Gym, read from it alone; the 45° bench picked again reads its own history.
    await nextWeek('2026-11-18T10:00:00');
    b = await block();
    m = await sheet();
    ok61(b.line === 'Equipment: Home Gym' && /^Target, BW: 3\d\+ total reps · /.test(b.hint) && /Home Gym\s*Nov 11 · BW × 12\s*✎\s*45° Bench\s*Pad at hip · Nov 7 · BW × 15\s*✎\s*Add Equipment/.test(m.text), 'a week later the lift is on Home Gym, read from it alone; the sheet lists it first, then the 45° bench', { b, m: m && m.text });
    await P.tap('#modal [data-act="machinePick"][data-k="0"]', 300); await shutAll(P);
    await P.ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); }); await wait(150);
    b = await block();
    ok61(b.line === 'Equipment: 45° Bench · Pad at hip' && /^Target, BW: 4\d\+ total reps · /.test(b.hint) && /BW×15/.test(b.hint), 'the 45° bench picked again reads its own history (its best BW × 15)', b);
    await doSets([15, 15, 14]);
    await finish();
    const day2 = await saved('2026-11-18');
    ok61(day2 && day2.mc === '0' && !day2.nw, 'saved on the 45° bench by its key', day2);
    ok61(!P.errors.length, 'no page errors', P.errors);
    await P.close();
  }

  /* ---------- L-62: Make a Variation (2.95, item 147; V 2026-12-21: "Make and Swap In" in a workout, "Make Variation"
     from Edit Exercise, "Separate" picked when the sheet opens, no overexplaining). In the ⋯ menu after Swap Exercise, and
     under Edit Exercise's Save: a name (the original's to start from) and how it counts. Separate is a lift of its own,
     its first load based on the original ("Based on your Barbell Bench Press: about ..."). Counts with is the
     original under another name: its workouts are the original's history, targets and PRs, shown by the variation's
     name. The app never decides on its own that two lifts are alike ---------- */
  if (run('L-62')) {
    const ok62 = okAs('L-62');
    const P = await lifter({ movable: true, settings: { autoDone: false } });
    // A card's name as its head says it (3.0: the name is the button that folds the card; a lift ahead is opened first).
    const title = async b => { await openIf(P, b); return P.ev(b => { const e = document.querySelector(`#blk-${b} .bh h3 .nm`); return e ? e.textContent.replace(/\s+/g, ' ').trim() : null; }, b); };
    const blk = async b => { await openIf(P, b); return P.ev(b => { const L = window.__ironlog; const x = L.state.draft.ex[b]; const el = document.getElementById('blk-' + b); return { exId: x.exId, vr: x.vr || null, hint: x.hint, sw: x.sw, grey: [...el.querySelectorAll('input[data-f="w"]')].map(i => i.value || i.placeholder) }; }, b); };
    const rec = name => P.ev(name => { const e = window.__ironlog.state.exercises.find(x => x.name === name); return e ? { id: e.id, of: e.of || null, from: e.from || null, custom: e.custom, primary: e.primary, equip: e.equip } : null; }, name);
    const menuOp = async (b, op) => { await P.tap(`#view [data-act="bMenu"][data-b="${b}"]`, 200); await P.tap(`#modal [data-act="bMenuDo"][data-op="${op}"]`, 250); };
    const finish = async () => { await P.ev(() => { const t = document.getElementById('toast'); if (t) t.hidden = true; }); await P.tap('#view [data-act="finish"]', 300); for (let k = 0; k < 6; k++) { const m = await P.modal(); if (!m) break; if (asks(m)) await mOk(P); else await P.ev(() => window.__ironlog.ACT.mClose()); await wait(200); } };

    await start(P);
    await P.tap('#view [data-act="bMenu"][data-b="0"]', 200);
    // 3.0: a row of the menu is its name over a line of what it holds.
    const menu = (await P.modal()).buttons.map(x => x.split('\n')[0]);
    const at = menu.indexOf('Sets, Reps, and Rest');
    ok62(at > 0 && menu[at + 1] === 'Make a Variation' && menu.indexOf('Another Lift') === 4 && menu.filter(x => /Equipment/.test(x)).join() === 'Weight and Equipment', 'the ⋯ menu has Make a Variation after Swap, and one row for its equipment, Weight and Equipment', menu);
    await P.tap('#modal [data-act="bMenuDo"][data-op="varOpen"]', 250);
    let m = await P.modal();
    const typed = await P.ev(() => (document.getElementById('varName') || {}).value);
    const picked = await P.ev(() => [...document.querySelectorAll('#modal [data-act="varKind"]')].map(x => x.dataset.v + ':' + x.getAttribute('aria-pressed')));
    ok62(m && m.kind === 'variation' && /^Make a Variation ✕ Name/.test(m.text) && /Counts With Barbell Bench Press Shares history, targets, and PRs Separate Own history, targets, and PRs/.test(m.text) && typed === 'Barbell Bench Press' && JSON.stringify(picked) === '["with:false","own:true"]' && m.buttons.includes('Make and Swap In') && m.buttons.includes('Cancel'), 'its sheet: a name to start from, Counts with or Separate (Separate picked), Make and Swap In', { m, typed, picked });
    // The original's own name is not a variation.
    await P.tap('#modal [data-act="varMake"]', 250);
    ok62((await P.modal() || {}).kind === 'variation' && /^An exercise already has that name\. Pick another\.$/.test(await P.toast()), 'its own name unchanged: "An exercise already has that name. Pick another.", nothing made', await P.toast());
    // A library lift's name is taken too, and the message says so (the design check-in's F3, NEW-372: "Give the variation a
    // name of its own" did not say why "Paused Bench Press" was refused).
    await P.page.fill('#varName', 'Paused Bench Press');
    await P.tap('#modal [data-act="varMake"]', 250);
    ok62((await P.modal() || {}).kind === 'variation' && /^An exercise already has that name\. Pick another\.$/.test(await P.toast()) && (await P.ev(() => window.__ironlog.state.exercises.filter(e => e.name === 'Paused Bench Press').length)) === 1, 'a library lift\'s name ("Paused Bench Press"): "An exercise already has that name. Pick another.", nothing made', await P.toast());
    // Separate: a lift of its own, swapped in, its first load a guess from the bench.
    await P.page.fill('#varName', 'Pin Press');
    await P.tap('#modal [data-act="varMake"]', 400);
    let r = await rec('Pin Press');
    let b0 = await blk(0);
    const w0 = (b0.hint.match(/about (\d+)\slb/) || [])[1];
    ok62(r && r.custom && r.from === 'bench' && !r.of && r.primary === 'chest' && r.equip === 'barbell', 'Separate makes a lift of its own, from the bench: its muscles and equipment', r);
    ok62(r && b0.exId === r.id && !b0.vr && /^Based on your Barbell Bench Press: about \d+\slb for 6 to 10 reps. Stop with about 2 reps to spare\.$/.test(b0.hint) && w0 && b0.grey.every(g => g === w0) && /^Swapped to Pin Press/.test(await P.toast()) && (await title(0)) === 'Pin Press', 'swapped in, its first load "Based on your Barbell Bench Press: about ... lb", every set at it', { b0, t: await P.toast(), title: await title(0) });
    // Counts with, on the lateral raise: the same lift under another name, its target as it was.
    const lat0 = await blk(1);
    await menuOp(1, 'varOpen');
    await P.tap('#modal [data-act="varKind"][data-v="with"]', 150);
    await P.page.fill('#varName', 'Lean Lateral Raise');
    await P.tap('#modal [data-act="varMake"]', 400);
    r = await rec('Lean Lateral Raise');
    let b1 = await blk(1);
    ok62(r && r.of === 'dbLateral' && !r.from && b1.exId === 'dbLateral' && b1.vr === r.id && b1.hint === lat0.hint && JSON.stringify(b1.grey) === JSON.stringify(lat0.grey) && /^Swapped to Lean Lateral Raise/.test(await P.toast()) && (await title(1)) === 'Lean Lateral Raise', 'Counts with: the lateral raise under its new name, its target and loads as they were', { r, b1, lat0, title: await title(1) });
    await P.tap('#toast [data-act="undo"]', 250);
    b1 = await blk(1);
    ok62(!b1.vr && (await title(1)) === 'DB Lateral Raise', 'Undo puts the lateral raise back under its own name', b1);
    await P.tap('#view [data-act="bMenu"][data-b="1"]', 200); await P.tap('#modal [data-act="bMenuDo"][data-op="bSwap"]', 300);
    await P.page.fill('#pickQ', 'Lean');
    await wait(250);
    await P.tap('#modal [data-act="pickDo"][data-ex="' + r.id + '"]', 400);
    b1 = await blk(1);
    ok62(b1.exId === 'dbLateral' && b1.vr === r.id && b1.hint === lat0.hint && (await title(1)) === 'Lean Lateral Raise', 'picked in Swap Exercise, it is the lateral raise again under the variation\'s name', b1);
    // Logged and saved: the lateral raise's history, shown by the variation's name.
    for (let i = 0; i < 2; i++) { await P.page.fill(field('w', 1, i), '20'); await P.page.fill(field('r', 1, i), '15'); await P.ev(() => { const a = document.activeElement; if (a && a.blur) a.blur(); }); await P.tap(tick(1, i), 150); }
    /* The recap names the lift as it was done, the variation, in every line: its records too (the lifter walkthrough's
       F2, NEW-365: "Seated Cable Row: Weight PR" in the same sheet as "Target beaten: Wide-Grip Cable Row"). Records
       across time, in Stats, keep the lift's own name, since the lift holds them. */
    let recap = '';
    await P.ev(() => { const t = document.getElementById('toast'); if (t) t.hidden = true; });
    await P.tap('#view [data-act="finish"]', 300);
    for (let k = 0; k < 6; k++) { const mm = await P.modal(); if (!mm) break; if (asks(mm)) { await mOk(P); continue; } recap += ' ' + mm.text; await P.ev(() => window.__ironlog.ACT.mClose()); await wait(150); }
    ok62(/ NEW PR Lean Lateral Raise was 12 reps Rep PR, 20×15 /.test(recap) && (recap.match(/Lean Lateral Raise/g) || []).length === 1 && !/DB Lateral Raise/.test(recap), 'the recap names the lift as done, once, with the most it won: "Lean Lateral Raise", "Rep PR, 20×15", never "DB Lateral Raise"', recap);
    const sv = await P.ev(() => { const s = window.__ironlog.state.sessions.find(x => x.date === '2026-11-11'); return s ? s.ex.map(b => ({ exId: b.exId, vr: b.vr || null })) : null; });
    ok62(sv && sv.some(b => b.exId === 'dbLateral' && b.vr === r.id), 'saved as the lateral raise, named Lean', sv);
    await P.tap('#tabs [data-tab="history"]', 300);
    const sid = await P.ev(() => window.__ironlog.state.sessions.find(x => x.date === '2026-11-11').id);
    await P.tap(`#view [data-act="histToggle"][data-id="${sid}"]`, 250);
    const hist = await P.ev(() => document.getElementById('view').textContent);
    ok62(/Lean Lateral Raise/.test(hist), 'History shows the workout by the variation\'s name', hist.slice(0, 600));
    await P.ev(() => window.__setClock('2026-11-18T10:00:00'));
    await P.ev(() => { const L = window.__ironlog; L.invalidate(); L.ui.tab = 'today'; L.render(); }); await wait(150);
    await start(P);
    const nx = await P.ev(() => { const L = window.__ironlog; const I = L.IDX().byEx.dbLateral || []; const b = L.state.draft.ex.find(x => x.exId === 'dbLateral'); return { last: I.length ? I[I.length - 1].date : null, sw: b && b.sw, hint: b && b.hint }; });
    ok62(nx.last === '2026-11-11' && /^Last \(Nov 11\): 20×15, 20×15\./.test(nx.hint || ''), 'next week the lateral raise reads the Lean workout as its own: "Last (Nov 11): 20×15, 20×15"', nx);
    // Edit Exercise on a counted variation: its name, and what it counts with.
    await P.ev(id => window.__ironlog.ACT.exEdit({ dataset: { ex: id } }), r.id); await wait(200);
    m = await P.modal();
    ok62(m && m.kind === 'variation' && /^Edit Variation/.test(m.text) && /Counts With DB Lateral Raise/.test(m.text) && !/Load Step|Plate Helper/.test(m.text), 'Edit Exercise on it opens the variation: its name and what it counts with, none of the lift\'s settings', m && m.text);
    await P.page.fill('#varName', 'Side Raise Lean'); await P.tap('#modal [data-act="varMake"]', 300);
    ok62((await rec('Side Raise Lean') || {}).of === 'dbLateral', 'renamed there, it still counts with the lateral raise', await rec('Side Raise Lean'));
    // From Edit Exercise: Make Variation saves it, nothing swapped.
    await P.ev(() => window.__ironlog.ACT.exEdit({ dataset: { ex: 'bench' } })); await wait(200);
    await P.tap('#modal [data-act="varOpen"]', 250);
    m = await P.modal();
    ok62(m && m.kind === 'variation' && m.buttons.includes('Make Variation') && !m.buttons.includes('Make and Swap In'), 'from Edit Exercise the sheet says Make Variation', m && m.buttons);
    await P.page.fill('#varName', 'Spoto Press'); await P.tap('#modal [data-act="varMake"]', 300);
    r = await rec('Spoto Press');
    m = await P.modal();
    ok62(r && r.from === 'bench' && m && m.kind === 'exEdit' && /^Spoto Press made$/.test(await P.toast()) && !(await P.draft()).ex.some(b => b.exId === r.id), 'made from Edit Exercise: "Spoto Press made", in the library, nothing swapped, and back on the edit it was opened from (2.95.6)', { r, t: await P.toast(), kind: m && m.kind });
    await P.tap('#modal [data-act="mCancel"]', 200);
    // Planned: added to the day from Plan's picker, it is the lateral raise on the plan, named by the variation.
    const lean = await rec('Side Raise Lean');
    await P.ev(() => { const L = window.__ironlog; L.ui.tab = 'program'; L.render(); L.openModal({ kind: 'picker', mode: 'addDay', day: 0, title: 'Add to Day 1', q: '', m: '' }); }); await wait(250);
    await P.page.fill('#pickQ', 'Side Raise'); await wait(250);
    await P.tap(`#modal [data-act="pickDo"][data-ex="${lean.id}"]`, 400);
    const it = await P.ev(() => { const L = window.__ironlog; const d = L.state.routines[0].days[0]; const x = d.items[d.items.length - 1]; return { exId: x.exId, vr: x.vr || null, text: document.getElementById('view').textContent }; });
    ok62(it.exId === 'dbLateral' && it.vr === lean.id && /Side Raise Lean/.test(it.text), 'added to the plan, it is the lateral raise named Side Raise Lean, and Plan says so', { exId: it.exId, vr: it.vr });
    ok62(!P.errors.length, 'no page errors', P.errors);
    await P.close();
  }

  /* ---------- L-63: a message never covers the next lift the app brings up (2.95.2, NEW-364; the Stack 1 lifter
     walkthrough's F1). After "Done" with sets left, either answer: the message shows under the top bar, the done lift
     folds and the next one glides up to the top of the screen. Its head (▴, the note, ⋯) landed under the message, and a
     thumb on ▴ hit Undo and took back the sets just logged. Once the next lift is in place, no button of its head is
     under the message. ---------- */
  if (run('L-63')) {
    const ok63 = okAs('L-63');
    for (const answer of ['Skip', 'Log']) {
      const P = await lifter({ settings: { autoDone: false } });
      await start(P);
      await P.tap('#view [data-act="sDone"][data-b="0"][data-s="0"]', 400);
      // 3.0: the two answers of 2.98's "Done" are two buttons under the sets, "Skip" and "Mark All Done", with no question.
      await P.tap(`#view [data-act="${answer === 'Skip' ? 'skipLeft' : 'markAll'}"][data-b="0"]`, 2600);
      const r = await P.ev(() => {
        const t = document.getElementById('toast'), box = e => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; };
        const shown = !!t && !t.hidden && getComputedStyle(t).visibility !== 'hidden' && t.getBoundingClientRect().height > 0;
        const tb = shown ? box(t) : null;
        const head = [...document.querySelectorAll('#blk-1 .bh button')].filter(b => b.getBoundingClientRect().height > 0).map(b => ({ act: b.dataset.act, r: box(b) }));
        const under = tb ? head.filter(h => h.r[0] < tb[2] && h.r[2] > tb[0] && h.r[1] < tb[3] && h.r[3] > tb[1]).map(h => h.act) : [];
        return { said: t ? t.innerText.replace(/\s+/g, ' ').trim() : '', toast: tb, head, under };
      });
      ok63(!!r.toast && r.head.length > 0 && !r.under.length, `after Done, "${answer}...": the message (${r.said}) covers no button of the next lift's head`, r);
      ok63(!P.errors.length, `no page errors (${answer})`, P.errors);
      await P.close();
    }
  }

  /* ---------- L-64: − Set takes back quietly a row the app made and the lifter never touched (NEW-367): a drop set or a
     warm-up added holds only the app's load, so nothing of the lifter's is asked about; one whose load the lifter typed
     is asked about, as any typed set is ---------- */
  if (run('L-64')) {
    const ok64 = okAs('L-64');
    const P = await lifter({ settings: { autoDone: false } });
    await start(P);
    const sets = () => P.ev(() => window.__ironlog.state.draft.ex[0].sets.map(x => (x.warm ? 'w' : x.drop ? 'd' : 's') + (x.done ? '+' : '')).join(' '));
    for (const s of [0, 1, 2]) await P.tap(`#view [data-act="sDone"][data-b="0"][data-s="${s}"]`, 300);
    if (await P.page.$('#view [data-act="bOpen"][data-b="0"]')) await P.tap('#view [data-act="bOpen"][data-b="0"]', 300);
    await P.tap('#view [data-act="dropAdd"][data-b="0"]', 300);
    const added = await sets();
    await P.tap('#view [data-act="sDel"][data-b="0"]', 300);
    ok64(added === 's+ s+ s+ d' && (await sets()) === 's+ s+ s+' && !(await P.modal()), 'a drop set just added goes on one tap, nothing asked', { added, now: await sets(), modal: await P.modal() });
    if (await P.modal()) await P.ev(() => window.__ironlog.ACT.mClose());
    await P.ev(() => window.__ironlog.ACT.wAdd({ dataset: { b: '0' } })); await wait(250);
    const warm = await sets();
    await P.ev(() => window.__ironlog.ACT.sDel({ dataset: { b: '0' } })); await wait(300);
    ok64(/^w s\+ s\+ s\+$/.test(warm) && (await sets()) === 's+ s+ s+' && !(await P.modal()), 'a warm-up just added goes the same way', { warm, now: await sets(), modal: await P.modal() });
    if (await P.modal()) await P.ev(() => window.__ironlog.ACT.mClose());
    await P.ev(() => window.__ironlog.ACT.dropAdd({ dataset: { b: '0' } })); await wait(250);
    if (await P.page.$('#view [data-act="bOpen"][data-b="0"]')) await P.tap('#view [data-act="bOpen"][data-b="0"]', 300);
    const at = (await sets()).split(' ').indexOf('d');
    await P.page.fill(`#view input[data-f="w"][data-b="0"][data-s="${at}"]`, '10'); await P.ev(() => document.activeElement && document.activeElement.blur()); await wait(150);
    await P.ev(() => window.__ironlog.ACT.sDel({ dataset: { b: '0' } })); await wait(300);
    // 3.0: "− Set" asks nothing. What is the lifter's goes with a message and Undo; what is only the app's goes quietly, as above.
    const said64 = () => P.ev(() => { const t = document.getElementById('toast'), on = !!t && !t.hidden; return { text: on ? [...t.childNodes].filter(n => n.nodeType === 3 || !n.matches('button')).map(n => n.textContent).join('').replace(/\s+/g, ' ').trim() : '', undo: on && !!t.querySelector('[data-act="undo"]') }; });
    const m = { modal: await P.modal(), now: await sets(), said: await said64() };
    ok64(!m.modal && m.now === 's+ s+ s+' && m.said.text === 'Set removed' && m.said.undo, 'a drop set whose load the lifter typed is the lifter\'s: it goes with "Set removed" and Undo, not quietly', m);
    if (m.modal) await P.ev(() => window.__ironlog.ACT.mClose());
    // Whose load it is, is kept with the row (2.95.9), so a reload changes nothing: the app's goes quietly, a typed one is asked about.
    await P.ev(() => { const L = window.__ironlog, b = L.state.draft.ex[0]; b.sets = b.sets.filter(x => !x.drop); L.ACT.dropAdd({ dataset: { b: '0' } }); }); await wait(700);
    await P.page.reload(); await wait(900);
    await P.ev(() => window.__ironlog.ACT.sDel({ dataset: { b: '0' } })); await wait(250);
    ok64((await sets()) === 's+ s+ s+' && !(await P.modal()), 'after a reload the app\'s own drop set still goes on one tap, nothing asked', { now: await sets(), modal: await P.modal() });
    if (await P.modal()) await P.ev(() => window.__ironlog.ACT.mClose());
    await P.ev(() => window.__ironlog.ACT.dropAdd({ dataset: { b: '0' } })); await wait(250);
    if (await P.page.$('#view [data-act="bOpen"][data-b="0"]')) await P.tap('#view [data-act="bOpen"][data-b="0"]', 300);
    await P.page.fill(`#view input[data-f="w"][data-b="0"][data-s="${(await sets()).split(' ').indexOf('d')}"]`, '10'); await P.ev(() => document.activeElement && document.activeElement.blur()); await wait(700);
    await P.page.reload(); await wait(900);
    await P.ev(() => window.__ironlog.ACT.sDel({ dataset: { b: '0' } })); await wait(250);
    const m2 = { modal: await P.modal(), now: await sets(), said: await said64() };
    ok64(!m2.modal && m2.now === 's+ s+ s+' && m2.said.text === 'Set removed' && m2.said.undo, 'after a reload a drop set whose load the lifter typed still goes with "Set removed" and Undo, as typed', m2);
    if (m2.modal) await P.ev(() => window.__ironlog.ACT.mClose());
    // A drop set added and never done is a set left as Finish counts them; it leaves no lift short of its usual sets, so nothing is said of the next target.
    await P.ev(() => { const L = window.__ironlog, d = L.state.draft; d.ex.splice(1); d.ex[0].sets = d.ex[0].sets.filter(x => !x.drop); L.ACT.dropAdd({ dataset: { b: '0' } }); }); await wait(300);
    await P.ev(() => window.__ironlog.ACT.finish()); await wait(300);
    const m3 = await P.modal();
    ok64(m3 && m3.kind === 'finish' && /^Complete Workout ✕ 3 of 4 sets done /.test(m3.text) && / 3 of 4 sets done\. /.test(m3.text) && / Save 3 Sets$/.test(m3.text) && !/target/i.test(m3.text), 'Complete Workout with only that drop set left: "3 of 4 sets done", "Save 3 Sets", with nothing said of the next target', m3 && { kind: m3.kind, text: m3.text });
    ok64(!P.errors.length, 'no page errors', P.errors);
    await P.close();
  }

  /* ---------- L-65: a superset is two lifts or more (NEW-368): with one of a pair removed, the one left is no longer
     labelled or rested as a superset, and Undo gives both back as the pair they were ---------- */
  if (run('L-65')) {
    const ok65 = okAs('L-65');
    const P = await lifter({ settings: { autoDone: false }, seed: S => { for (const it of S.routines[0].days[0].items) it.ss = 'A'; } });
    await start(P);
    const look = () => P.ev(() => ({ ss: window.__ironlog.state.draft.ex.map(b => b.plan.ss), said: (document.getElementById('view').innerText.match(/Superset|\bA1\b|\bA2\b/gi) || []).length }));
    const was = await look();
    await P.ev(() => window.__ironlog.ACT.bDel({ dataset: { b: '1' } })); await wait(300);
    const one = await look();
    await P.tap('#toast [data-act="undo"]', 300);
    const back = await look();
    ok65(was.ss.join() === 'A,A' && was.said > 0, 'the pair opens as a superset', was);
    ok65(one.ss.length === 1 && !one.ss[0] && one.said === 0, 'one of the pair removed, the other is a lift on its own: no Superset, no A1', one);
    ok65(back.ss.length === 2 && back.ss[0] && back.ss[0] === back.ss[1] && back.said === was.said, 'Undo gives both back, a superset again', back);
    // Short on time and a swap onto the partner take a lift of the pair away too, and their Undo gives the pair back.
    await P.ev(() => window.__ironlog.ACT.shortOpen()); await wait(150);
    await P.ev(() => { const L = window.__ironlog; L.ui.modal.mins = 5; L.ACT.shortApply(); }); await wait(300);
    const short = await look();
    await P.tap('#toast [data-act="undo"]', 300);
    const back2 = await look();
    ok65(short.ss.length === 1 && !short.ss[0] && short.said === 0, 'Short on time leaves one of the pair: a lift on its own', short);
    ok65(back2.ss.length === 2 && back2.ss[0] && back2.ss[0] === back2.ss[1], 'its Undo gives the pair back', back2);
    ok65(!P.errors.length, 'no page errors', P.errors);
    await P.close();
  }

  /* ---------- L-66: the rest timer names what is next as the workout stands (NEW-373): after a set, "next set 2"; with
     that lift removed while the rest runs, the lift that is next now; with Undo, the set again ---------- */
  if (run('L-66')) {
    const ok66 = okAs('L-66');
    const P = await lifter({ settings: { autoDone: false } });
    await start(P);
    const line = () => P.ev(() => { const e = document.querySelector('[data-t="l"]'); return e ? e.textContent.replace(/\s+/g, ' ') : null; });
    await P.tap('#view [data-act="sDone"][data-b="0"][data-s="0"]', 500);
    const a = await line();
    await P.ev(() => window.__ironlog.ACT.bDel({ dataset: { b: '0' } })); await wait(200);
    if ((await P.modal() || {}).kind === 'confirm') await P.tap('#modal [data-act="mOk"]', 400);
    const b = await line();
    await P.tap('#toast [data-act="undo"]', 400);
    const c = await line();
    // 3.0: the timer names the set to do next by its load and reps ("Next 185×8") where 2.98 gave its number.
    ok66(a === 'Next 185×8', 'after the first set: "Next 185×8", the bench\'s second set', a);
    ok66(b === 'Next: DB Lateral Raise', 'the bench removed while the rest runs: "Next: DB Lateral Raise"', b);
    ok66(c === 'Next 185×8', 'Undo: "Next 185×8" again', c);
    ok66(!P.errors.length, 'no page errors', P.errors);
    await P.close();
  }

  /* ---------- L-67: a workout's or a plan's exercise is named as it is done, everywhere (NEW-377; the class of NEW-365):
     a variation that counts with another lift by its own name in every question, message and sheet about it, and, with
     the lift itself in the same workout, a record under the one whose set made it ---------- */
  if (run('L-67')) {
    const ok67 = okAs('L-67');
    const LEAN = 'Lean Lateral Raise', RAISE = 'DB Lateral Raise';
    const text = P => P.ev(() => { const m = document.getElementById('modal'); return m && !m.hidden ? m.innerText.replace(/\s+/g, ' ').trim() : ''; });
    const line = P => P.ev(() => { const e = document.querySelector('[data-t="l"]'); return e ? e.textContent.replace(/\s+/g, ' ') : null; });
    const call = async (P, act, data, ms = 300) => { await P.ev(([a, d]) => window.__ironlog.ACT[a]({ dataset: d }), [act, data]); await wait(ms); };
    const shut = async P => { if (await P.modal()) await call(P, 'mClose', {}, 150); };
    {
      const P = await lifter({ settings: { autoDone: false }, seed: S => { const o = S.exercises.find(e => e.id === 'dbLateral'); S.exercises.push({ ...o, id: 'x-lean', name: 'Lean Lateral Raise', of: 'dbLateral', custom: true }); S.routines[0].days[0].items[1].vr = 'x-lean'; } });
      await start(P);
      const said = {};
      for (const i of [0, 1, 2]) await P.tap(tick(0, i), 350);
      said.timer = await line(P);
      await openIf(P, 1);
      await P.page.fill(field('r', 1, 0), '12'); await P.page.fill(field('r', 1, 1), '12'); await P.ev(() => document.activeElement && document.activeElement.blur()); await wait(150);
      await call(P, 'bDel', { b: '1' }); said.removeExercise = await text(P); await shut(P);
      // 3.0: the unit is picked in "Weight and Equipment", which the badge opens and which stays open.
      await P.tap('#view [data-act="equipOpen"][data-b="1"]', 250); said.unit = await text(P);
      await P.tap('#modal [data-act="liftUnit"][data-v="kg"]', 300); said.unitPicked = await P.toast(); await P.tap('#modal [data-act="liftUnit"][data-v="lb"]', 300); await shutAll(P);
      await call(P, 'bQuick', { b: '1' }); said.typeSets = await text(P); await shut(P);
      await P.tap(tick(1, 0), 350);
      await call(P, 'bSwap', { b: '1' }); await P.page.fill('#pickQ', 'Cable Lateral'); await wait(250);
      await P.tap('#modal [data-act="pickDo"]', 400); if ((await P.modal() || {}).kind === 'confirm') await mAlt(P);
      said.swap = await P.toast();
      ok67(said.timer === `Next: ${LEAN}`, `the rest timer after the bench: "Next: ${LEAN}"`, said.timer);
      // "− Set" asks nothing in 3.0 (L-9, L-64), so it has no question left to name the lift in.
      ok67(said.removeExercise.startsWith(`Remove ${LEAN}?`), '"Remove Exercise" too', said.removeExercise);
      ok67(said.unit.startsWith(`Weight and Equipment ✕ ${LEAN}, on every day`) && said.unitPicked.includes(LEAN) && !said.unitPicked.includes(RAISE), 'its unit sheet is titled by it, and the message of a unit picked says it', { sheet: said.unit.slice(0, 60), msg: said.unitPicked });
      ok67(said.typeSets.startsWith(`Type or Dictate ✕ ${LEAN}, in lb per dumbbell.`), '"Type or Dictate" names it under its title, with what its weights are in', said.typeSets.slice(0, 60));
      ok67(said.swap.includes(LEAN) && !said.swap.includes(RAISE + ' '), 'swapped with a set done, the message names it as what the sets stay on', said.swap);
      ok67(!P.errors.length, 'no page errors (the variation alone)', P.errors);
      await P.close();
    }
    {
      const P = await lifter({ settings: { autoDone: false }, seed: S => { const o = S.exercises.find(e => e.id === 'dbLateral'); S.exercises.push({ ...o, id: 'x-lean', name: 'Lean Lateral Raise', of: 'dbLateral', custom: true }); S.routines[0].days[0].items[1].vr = 'x-lean'; } });
      await start(P);
      await P.ev(() => window.__ironlog.openModal({ kind: 'short', mins: 10 })); await wait(250);
      const short = await text(P); await shut(P);
      ok67(short.includes(LEAN) && !short.includes(RAISE), '"Short on Time" says what it cuts by that name', short);
      await P.ev(() => { window.__ironlog.openModal({ kind: 'eq', day: 0, equip: ['barbell', 'cable', 'machine'] }); }); await wait(200);
      const eq = await text(P); await shut(P);
      ok67(eq.includes(LEAN + ' →') && !eq.includes(RAISE + ' →'), '"Limited Equipment" names what it swaps the same way', eq);
      await P.ev(() => { const L = window.__ironlog; L.ui.tab = 'program'; L.render(); }); await wait(250);
      await call(P, 'iDel', { day: '0', i: '1' }); const gone = await P.toast();
      ok67(gone.includes(LEAN), 'taken off a day in Plan, the message names it', gone);
      ok67(!P.errors.length, 'no page errors (Short on Time, Limited Equipment and Plan)', P.errors);
      await P.close();
    }
    // Both in one workout, each order, the record made on one of them: the recap and History's PR tag name that one.
    for (const [first, made] of [['lean', 'raise'], ['raise', 'lean'], ['lean', 'lean'], ['raise', 'raise']]) {
      const P = await lifter({ settings: { autoDone: false }, seed: S => { const x = S.exercises.find(e => e.id === 'dbLateral'); S.exercises.push({ ...x, id: 'x-lean', name: 'Lean Lateral Raise', of: 'dbLateral', custom: true }); } });
      await P.ev(f => { const L = window.__ironlog, it = L.state.routines[0].days[0].items, a = it[1], b = { ...a, uid: a.uid + 'b' }; (f === 'lean' ? a : b).vr = 'x-lean'; L.state.routines[0].days[0].items = [a, b]; L.invalidate(); L.saveNow(); L.render(); }, first); await wait(100);
      await start(P);
      const at = first === made ? 0 : 1;
      for (const b of [0, 1]) for (const i of [0, 1]) { await P.page.fill(field('w', b, i), b === at && i === 0 ? '30' : '15'); await P.page.fill(field('r', b, i), b === at && i === 0 ? '12' : '10'); await P.ev(() => document.activeElement && document.activeElement.blur()); await P.tap(tick(b, i), 200); if (await P.page.$(`#view [data-act="bOpen"][data-b="${b}"]`)) await P.tap(`#view [data-act="bOpen"][data-b="${b}"]`, 200); }
      let recap = '';
      await P.ev(() => { const t = document.getElementById('toast'); if (t) t.hidden = true; });
      await call(P, 'finish', {});
      // 3.0: the recap's "New PR" block names each lift that won one, once, over what it won.
      let prs = [];
      for (let k = 0; k < 6; k++) { const m = await P.modal(); if (!m) break; if (asks(m)) { await mOk(P); continue; } recap += ' ' + m.text; if (m.kind === 'recap') prs = await P.ev(() => [...document.querySelectorAll('#recapPR .p')].map(p => ({ name: p.querySelector('.l b').textContent.trim(), won: p.querySelector('.n').textContent.replace(/\s+/g, ' ').trim() }))); await call(P, 'mClose', {}, 150); }
      const want = made === 'lean' ? LEAN : RAISE, not = made === 'lean' ? RAISE : LEAN;
      await P.tap('#tabs [data-tab="history"]', 300);
      const sid = await P.ev(() => window.__ironlog.state.sessions.find(x => x.date === '2026-11-11').id);
      await P.tap(`#view [data-act="histToggle"][data-id="${sid}"]`, 250);
      const tags = await P.ev(() => [...document.querySelectorAll('#view .hpr')].map(e => e.querySelector('.n').textContent));
      ok67(prs.length === 1 && prs[0].name === want && prs[0].won === 'Weight PR, 30×12' && recap.includes(`NEW PR ${want} was`) && !recap.includes(`NEW PR ${not}`), `${first === 'lean' ? LEAN : RAISE} first, 30×12 on ${want}: the recap's New PR is ${want}'s alone, "Weight PR, 30×12"`, { prs, recap });
      ok67(tags.length === 1 && tags[0] === want, `and History's PR tag is on ${want} alone`, tags);
      ok67(!P.errors.length, `no page errors (${first}, ${made})`, P.errors);
      await P.close();
    }
  }

  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
};

/* The whole suite is two halves at the same time, every other rule in each: one after another it took 806 of its 15 minutes in
   WebKit on 2.98 and ran out of them on 3.0. The first half prints as it goes, the second once the first is done. */
async function halves() {
  const rules = [...new Set([...require('fs').readFileSync(__filename, 'utf8').matchAll(/\brun\('(L-\d+)'\)/g)].map(m => m[1]))];
  const half = k => {
    const p = spawn(process.execPath, [__filename, ...process.argv.slice(2)], { env: { ...process.env, SESSION_ONLY: rules.filter((_, i) => i % 2 === k).join(',') }, stdio: ['ignore', 'pipe', 'inherit'] });
    let held = '', live = k === 0;
    p.stdout.setEncoding('utf8').on('data', d => { if (live) process.stdout.write(d); else held += d; });
    return { p, show: () => { live = true; process.stdout.write(held); held = ''; }, done: new Promise(r => p.on('close', code => r(code))) };
  };
  const both = [half(0), half(1)];
  process.on('SIGTERM', () => { both[1].show(); both.forEach(h => h.p.kill()); process.exit(1); });
  const first = await both[0].done; both[1].show();
  const second = await both[1].done;
  console.log(`${rules.length} rules, in two halves`);
  [first, second].forEach((c, i) => { if (c !== 0) console.log(`FAIL half ${i + 1} ended with ${c}`); });
  process.exit(first || second ? 1 : 0);
}

(ONLY ? main() : halves()).catch(e => { console.log('FAIL the suite stopped:', (e && e.stack) || e); process.exit(1); });
