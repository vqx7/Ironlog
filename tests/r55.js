// r55: V's answers of 2026-10-19 (PENDING 323), each reported by V on the r54
// preview and reproduced on r54 with the real buttons before it was put to V.
// Each case fails on r54 (`node tests/r55.js baselines/r54.html` once r54 is a
// baseline; until then the r54 build on its branch) unless it says it guards
// what r54 already did:
//   - a missed set (a): reps typed as 0 and ticked are kept as 0, a missed
//     set, never replaced by the grey reps; auto-mark ticks a typed 0 as
//     missed; a ticked set corrected to 0 stays ticked, and one whose reps are
//     cleared is unticked (a guard); the next row's grey load is the last set
//     completed, not the missed one; Finish saves it, and asks about a typed 0
//     left unticked as it asks about any reps left unticked; saved, it counts
//     toward no hard set, PR, estimate or target, and History and the next
//     Last line say "missed", the Last column leaving it out;
//   - + Set after a set well under the range (b): the new row takes the
//     adjustment a planned row under it would have had (r54 copied 300 x 1),
//     and after a set in range it copies the load as before (a guard);
//   - a load far off (b): a set more than three times, or under a third of,
//     the heaviest set ticked before it in the session, or more than twice the
//     heaviest ever logged on the lift, asks before it is logged, Log it or
//     Fix it, Fix it going back to the load; an unmarked ramp of warm-ups, a
//     step past the old best and a bodyweight lift's first added load do not
//     ask (guards);
//   - Settings > More (c): one demo button, Load or Clear once loaded, and
//     the version alone until an error is logged, then the count, the errors,
//     Copy diagnostics and Clear log;
//   - a lift trained in two rep ranges (d, PENDING 319) reads falling only
//     when it falls in each, its line naming the range it is down in and the
//     range it is not, the coach and the muscle reading following; the
//     range is named whenever it trains in two; its history line reads the
//     trend's range only; falling in both still falls (a guard).
// Then the journey audit of r54 (PENDING 324), each reproduced on r54 with
// the real buttons first: logging (e), swaps and lighter days (g), the
// sessions after (f), and Plan, the weeks and the screens (h); tests/SUITES.md
// lists every case.
const { open, savedCsv } = require('./h');
const fails = []; const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('ok  ', m); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const FILE = process.argv[2] || 'index.html';
const LB = 0.45359237;

(async () => {
  const P = await open(FILE, { clock: '2026-10-15T10:00:00', realStarter: true, rir: 'on' });
  const { page } = P; const ev = (f, a) => page.evaluate(f, a);
  await ev(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.state.settings.unit = 'lb'; L.saveNow(); localStorage.setItem('ironlog.v1.tipWake', '1'); L.render(); });
  // A log of these sessions only, nothing in progress, of a lifter who rates reps in reserve (a new install, and one
  // after Erase everything, starts with it off).
  const log = sessions => ev(sessions => { const L = window.__ironlog; const s = L.state; s.sessions = sessions; s.draft = null; s.deloadWeek = null; s.injuries = []; s.settings.rirMode = 'on'; L.state = L.normalize(s); L.invalidate(); L.saveNow(); L.render(); }, sessions);
  const ses = (id, date, exId, rr, sets) => ({ id, date, dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', free: true, notes: '', ex: [{ exId, rr, sets: sets.map(([w, r]) => ({ w, r, rir: 1, warm: false, drop: false })) }] });
  // The starter's first day with only this lift, its rows cut to n when given.
  const start = (exId, n) => ev(([exId, n]) => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.ACT.startSession({ dataset: { day: '0', light: '0' } }); const d = L.state.draft; d.ex = d.ex.filter(b => b.exId === exId); if (n) d.ex[0].sets.length = n; d._rampAsked = true; L.ui.tab = 'today'; L.saveNow(); L.render(); }, [exId, n || 0]);
  const W = s => `.sg input[data-f="w"][data-b="0"][data-s="${s}"]`, R = s => `.sg input[data-f="r"][data-b="0"][data-s="${s}"]`;
  const typ = async (sel, v) => { await page.fill(sel, String(v)); await page.dispatchEvent(sel, 'input'); await page.dispatchEvent(sel, 'change'); await wait(60); };
  const row = s => ev(s => { const L = window.__ironlog; const b = L.state.draft.ex[0]; const x = b.sets[s]; return { w: x.w, r: x.r, done: !!x.done, greyW: L.greyW(b, s), greyR: L.greyR(b, s), adj: b.adj || null }; }, s);
  const modal = () => ev(() => { const m = window.__ironlog.ui.modal; const el = document.querySelector('#modal .sheet'); return m ? { kind: m.kind, title: m.title || '', text: el ? el.innerText : '', buttons: el ? [...el.querySelectorAll('button')].map(b => b.innerText.trim()) : [] } : null; });
  const toastText = () => ev(() => { const el = document.getElementById('toast'); return el && !el.hidden ? el.innerText : ''; });
  // Ticks a row with its checkmark unless auto-mark already did; a question about the load is answered Log it.
  // Auto-mark ticks a set as its reps field is left, so the question may already be open.
  const tick = async (s, answer) => {
    if (!(await ev(s => window.__ironlog.state.draft.ex[0].sets[s].done || !!window.__ironlog.ui.modal, s))) await page.click(`[data-act="sDone"][data-b="0"][data-s="${s}"]`);
    await wait(120); const m = await modal();
    if (m && m.kind === 'confirm' && answer !== false) { await page.click('#modal [data-act="mOk"]'); await wait(150); }
    return m;
  };
  const finish = async () => { await ev(() => window.__ironlog.ACT.finish()); await wait(150); };
  const near = (a, b) => a != null && b != null && Math.abs(a - b) < 1e-6;

  // ---- (a) Missed sets.
  {
    await log([ses('h1', '2026-10-08', 'bench', [6, 10], [[100 * LB, 8], [100 * LB, 8], [100 * LB, 8], [100 * LB, 8]])]);
    await start('bench');
    await typ(W(0), 100); await typ(R(0), 8); await tick(0);
    await typ(W(1), 120); await typ(R(1), 0);
    const left = await row(1);
    await tick(1); const r1 = await row(1); const t1 = await toastText(); const r2 = await row(2);
    ok(r1.done && r1.r === 0, 'bench 100 x 8, then 120 typed with 0 reps and the checkmark tapped: the set is ticked as missed, 0 reps kept (r54 put the grey 8 in)', { left, r1 });
    ok(/missed/i.test(t1), 'and the app says it was logged as missed: ' + t1, t1);
    ok(near(r2.greyW, 100 * LB) && r2.greyR === 8, 'the next row shows the last set completed in grey, 100 lb for 8, not the missed 120', r2);
    // Auto-mark is on (new installs): a typed 0 is ticked as missed on leaving the field, at the grey load.
    await typ(R(2), 7);
    await typ(R(3), 0); const a3 = await row(3);
    ok(a3.done && a3.r === 0 && near(a3.w, 100 * LB), 'with auto-mark on, typing 0 and leaving the field ticks the set as missed, at the grey load (100 lb)', a3);
    // Corrections: a ticked set changed to 0 stays ticked, as missed; cleared, it is unticked (a guard: r54 unticked a cleared set too).
    await typ(R(3), 6); await typ(R(3), 0); const c0 = await row(3);
    await typ(R(3), ''); const cl = await row(3);
    ok(c0.done && c0.r === 0, 'a ticked 100 x 6 corrected to 0 reps stays ticked, as missed (r54 unticked it, so Finish dropped it)', c0);
    ok(!cl.done && cl.r == null, 'its reps cleared, it is unticked (a guard)', cl);
    await typ(R(3), 0); await wait(1500);
    const folded = await ev(() => { const el = document.querySelector('[data-act="bOpen"][data-b="0"]'); return el ? el.innerText : ''; });
    ok(/120×0 missed/.test(folded) && /100×0 missed/.test(folded), 'every set ticked, the exercise folds to one line that marks the missed sets: ' + folded.replace(/\n/g, ' '), folded);
    await finish();
    const saved = await ev(() => { const L = window.__ironlog; const s = L.state.sessions.find(q => q.date === '2026-10-15'); return s ? s.ex[0].sets.map(x => [Math.round(x.w / 0.45359237), x.r]) : null; });
    ok(JSON.stringify(saved) === '[[100,8],[120,0],[100,7],[100,0]]', 'Finish saves every set as logged, the two missed ones with 0 reps: ' + JSON.stringify(saved), saved);
    const rd = await ev(() => { const L = window.__ironlog; const I = L.IDX(); const x = I.byEx.bench.find(e => e.date === '2026-10-15'); const wk = L.weekStart ? L.weekStart('2026-10-15') : null; return { pts: x ? x.pts.map(p => [Math.round(p.w / 0.45359237), p.r]) : null, hard: wk ? I.weekHard[wk] : null, prs: I.prs.filter(p => p.date === '2026-10-15').map(p => p.type) }; });
    ok(JSON.stringify(rd.pts) === '[[100,8],[100,7]]' && rd.hard === 2 && rd.prs.length === 0, 'the missed sets count toward nothing: two working sets read, two hard sets in the week, and no PR (r54 logged 120 x 8 and called it one)', rd);
    // History says which sets were missed.
    const hist = await ev(() => { const L = window.__ironlog; L.ui.tab = 'history'; const s = L.state.sessions.find(q => q.date === '2026-10-15'); L.ui.histOpen = s.id; L.render(); return document.getElementById('view').innerText; });
    ok(/120×0 missed/.test(hist) && /100×0 missed/.test(hist), 'History lists them as "120×0 missed" and "100×0 missed"', hist.slice(0, 600));
    // The next session's Last line names them; the Last column, which the grey reps follow, leaves them out.
    await ev(() => { window.__ironlog.ui.tab = 'today'; });
    await start('bench');
    const nx = await ev(() => { const b = window.__ironlog.state.draft.ex[0]; return { last: b.last || '', prev: b.prev || null }; });
    ok(/100×8, 120×0 missed, 100×7, 100×0 missed/.test(nx.last), 'the next session\'s Last line lists every set in order, the missed ones marked: ' + nx.last, nx);
    ok(JSON.stringify(nx.prev) === '["100×8","100×7"]', 'and the Last column shows the sets completed, row by row', nx.prev);
    await ev(() => { const L = window.__ironlog; L.state.draft = null; L.saveNow(); L.render(); });
  }
  // A typed 0 left unticked with auto-mark off is asked about at Finish, as any reps left unticked are, and kept when marked done.
  {
    await log([]);
    await ev(() => { const L = window.__ironlog; L.state.settings.autoDone = false; L.saveNow(); });
    await start('bench', 2);
    await typ(W(0), 100); await typ(R(0), 8); await tick(0);
    await typ(W(1), 110); await typ(R(1), 0);
    await finish(); const m = await modal();
    ok(m && m.kind === 'finish' && /Barbell Bench Press\s+100×8, missed\s+1 set filled in but not marked done/i.test(m.text) && m.buttons.includes('Save 2 Sets') && m.buttons.includes("Save Only What's Done"), 'auto-mark off, 100 x 8 ticked and 110 x 0 typed but not ticked: Finish asks about the set not marked done (r54 dropped it without a word)', m);
    if (m && m.kind === 'finish') { await page.click('#modal [data-act="finSave"]'); await wait(200); }
    const saved = await ev(() => { const s = window.__ironlog.state.sessions.find(q => q.date === '2026-10-15'); return s ? s.ex[0].sets.map(x => [Math.round(x.w / 0.45359237), x.r]) : null; });
    ok(JSON.stringify(saved) === '[[100,8],[110,0]]', 'marked done and saved, the missed set is kept: ' + JSON.stringify(saved), saved);
    await ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.state.settings.autoDone = true; L.saveNow(); });
  }

  // ---- (b) + Set after a set well under the range takes the adjustment; and a load far off asks first.
  {
    await log([]);
    await start('bbRow');
    await typ(W(0), 50); await typ(R(0), 6); await tick(0);
    await typ(R(1), 6); await tick(1);
    await typ(W(2), 300); await typ(R(2), 1);
    const m = await tick(2, false); const r2 = await row(2);
    ok(m && m.kind === 'confirm' && /300/.test(m.text) && /50/.test(m.text), 'barbell row 50 x 6 twice, then 300 x 1 ticked: the app asks before logging a load six times the session\'s sets (r54 logged it)', m);
    ok(m && m.buttons.join('|') === 'Log It|Fix It' && !r2.done, 'the question offers Log it and Fix it, and the set waits unticked', { buttons: m && m.buttons, r2 });
    if (m) { await page.click('#modal [data-act="mAlt"]'); await wait(150); }
    const fx = await ev(() => { const a = document.activeElement; return { focus: a && a.matches ? a.matches('.sg input[data-f="w"][data-b="0"][data-s="2"]') : false, done: window.__ironlog.state.draft.ex[0].sets[2].done, modal: !!window.__ironlog.ui.modal }; });
    ok(fx.focus && !fx.done && !fx.modal, 'Fix it closes the question and puts the cursor in that set\'s load, the set still unticked', fx);
    await tick(2);
    const r2b = await row(2);
    ok(r2b.done && r2b.r === 1 && near(r2b.w, 300 * LB), 'Log it logs 300 x 1 as typed (a guard: r54 logged it without asking)', r2b);
    // The exercise folds once every set is ticked; it is opened again for + Set.
    await wait(1500); if (await page.$('[data-act="bOpen"][data-b="0"]')) { await page.click('[data-act="bOpen"][data-b="0"]'); await wait(150); }
    await page.click('[data-act="sAdd"][data-b="0"]'); await wait(150);
    const r3 = await row(3); const line = await ev(() => { const el = document.getElementById('adj-0'); return el ? el.innerText : ''; });
    ok(r3.greyW != null && r3.greyW < 300 * LB - 1e-6 && r3.adj && r3.adj.at === 2 && !r3.adj.up, '+ Set after 300 x 1 on a 6 to 10 range: the new row takes a lighter load, as a planned row would have (r54 copied 300)', r3);
    ok(/Next sets: \d+\slb, down because set 3 stopped at 1, under your 6-10 range/.test(line), 'and says why: ' + line, line);
    await ev(() => { const L = window.__ironlog; L.state.draft = null; L.saveNow(); L.render(); });
  }
  // Keep after it puts back the load above.
  {
    await start('bbRow');
    await typ(W(0), 50); await typ(R(0), 6); await tick(0);
    await typ(R(1), 6); await tick(1);
    await typ(W(2), 300); await typ(R(2), 1); await tick(2);
    await wait(1500); if (await page.$('[data-act="bOpen"][data-b="0"]')) { await page.click('[data-act="bOpen"][data-b="0"]'); await wait(150); }
    await page.click('[data-act="sAdd"][data-b="0"]'); await wait(150);
    const r3 = await row(3);
    ok(r3.adj && near(r3.greyW, r3.adj.w) && r3.greyW < 300 * LB, '+ Set after 300 x 1 shows the new row at the lighter load the next sets go to (r54 showed 300)', r3);
    if (await page.$('[data-act="adjKeep"][data-b="0"]')) { await page.click('[data-act="adjKeep"][data-b="0"]'); await wait(120); }
    const k3 = await row(3);
    ok(near(k3.greyW, 300 * LB) && !k3.adj, 'Keep puts the row back on 300 lb (a guard: on r54 it was never moved)', k3);
    await ev(() => { const L = window.__ironlog; L.state.draft = null; L.saveNow(); L.render(); });
  }
  // A guard: + Set after sets in range copies the load above, as r54 did.
  {
    await start('bench', 2);
    await typ(W(0), 100); await typ(R(0), 8); await tick(0);
    await typ(R(1), 8); await tick(1);
    await wait(1500); if (await page.$('[data-act="bOpen"][data-b="0"]')) { await page.click('[data-act="bOpen"][data-b="0"]'); await wait(150); }
    await page.click('[data-act="sAdd"][data-b="0"]'); await wait(150);
    const r2 = await row(2);
    ok(near(r2.greyW, 100 * LB) && !r2.adj, '+ Set after bench 100 x 8 twice copies 100 lb (a guard)', r2);
    await ev(() => { const L = window.__ironlog; L.state.draft = null; L.saveNow(); L.render(); });
  }
  // Far off the lift's history: more than twice the heaviest ever logged asks; a step past the old best does not (a guard).
  {
    await log([ses('hh1', '2026-10-08', 'bench', [6, 10], [[225 * LB, 8], [225 * LB, 8]])]);
    await start('bench', 2);
    await typ(W(0), 500); await typ(R(0), 5); const m = await tick(0, false);
    ok(m && m.kind === 'confirm' && /225/.test(m.text), 'bench with 225 lb the heaviest ever logged, 500 x 5 as the first set: the app asks first (r54 logged it)', m);
    if (m) { await page.click('#modal [data-act="mAlt"]'); await wait(120); }
    await typ(W(0), 245); await typ(R(0), 5); const m2 = await tick(0);
    ok(!m2 && (await row(0)).done, 'typed again as 245 x 5, a step past the old best, it is logged without a question (a guard)', m2);
    await ev(() => { const L = window.__ironlog; L.state.draft = null; L.saveNow(); L.render(); });
  }
  // Far under the session's sets: under a third of the heaviest set before it asks (a 30 typed for 300).
  {
    await log([]);
    await start('bench', 2);
    await typ(W(0), 300); await typ(R(0), 5); await tick(0);
    await typ(W(1), 30); await typ(R(1), 5); const m = await tick(1, false);
    ok(m && m.kind === 'confirm' && /30\slb/.test(m.text), 'bench 300 x 5, then 30 x 5: the app asks first (r54 logged it)', m);
    await ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.state.draft = null; L.saveNow(); L.render(); });
  }
  // Guards: an unmarked ramp of warm-ups up to the working load, and a bodyweight lift's first added load, ask nothing.
  {
    await start('bench', 4);
    const asked = [];
    for (const [s, w, r] of [[0, 45, 10], [1, 95, 5], [2, 135, 3], [3, 185, 5]]) { await typ(W(s), w); await typ(R(s), r); const m = await tick(s); if (m) asked.push([w, m.title]); }
    ok(asked.length === 0, 'bench 45 x 10, 95 x 5, 135 x 3 and 185 x 5 with nothing marked as a warm-up: no question (a guard)', asked);
    await ev(() => { const L = window.__ironlog; L.state.draft = null; L.saveNow(); L.render(); });
    await ev(() => { const L = window.__ironlog; L.ACT.startSession({ dataset: { day: '0', light: '0' } }); const d = L.state.draft; const b = L.newBlock('dips', L.planFor('dips', L.activeRoutine(), null), {}); d.ex = [b]; b.sets.length = 2; d._rampAsked = true; L.saveNow(); L.render(); });
    await typ(R(0), 10); const m0 = await tick(0);
    await typ(W(1), 20); await typ(R(1), 8); const m1 = await tick(1);
    ok(!m0 && !m1, 'dips at bodyweight x 10, then +20 lb x 8 with no weigh-in logged: no question (a guard)', { m0, m1 });
    await ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.state.draft = null; L.saveNow(); L.render(); });
  }

  // ---- (c) Settings > More: one demo button, and the version alone until an error is logged.
  {
    await log([]);
    // What More shows: since 2.93 the version alone, with the rest behind its Diagnostics fold, opened only where a
    // check reads it (diag); a button inside the fold while it is closed is not on show.
    const more = (diag = false, page = 'more') => ev(([diag, page]) => { const L = window.__ironlog; L.ui.pages = []; L.ui.tab = 'settings'; L.render(); L.ACT.setOpen({ dataset: { g: page } }); const g = document.getElementById('setPage'); const f = g.querySelector('#diag'); if (f) f.open = diag; const acts = [...g.querySelectorAll('[data-act]')].filter(b => !b.closest('details:not([open])')).map(b => b.dataset.act); return { acts, text: g.innerText }; }, [diag, page]);
    const help = await more(false, 'help'), a = await more();
    ok(help.acts.includes('demoLoad') && !help.acts.includes('demoClear') && !a.acts.some(x => /^demo/.test(x)), 'Settings > Help with no demo data: Load Demo Data, and no Clear (r54 showed Clear, disabled)', a.acts);
    ok(/Version \d/.test(a.text) && !/logged error|cloud|account off|Build r/i.test(a.text) && !a.acts.includes('diagCopy') && !a.acts.includes('diagClear'), 'no error logged: the version alone, with no cloud or error count and no Copy Diagnostics or Clear Log (r54 showed them all)', a);
    await ev(() => { const L = window.__ironlog; L.makeDemo(); L.saveNow(); });
    const b = await more(false, 'help');
    ok(b.acts.includes('demoClear') && !b.acts.includes('demoLoad') && /Clear Demo Data/.test(b.text) && !/Load Demo Data/.test(b.text), 'demo data loaded: Clear demo data in its place, and no Load (r54 kept Load beside it)', b);
    await page.click('#view [data-act="demoClear"]'); await wait(200);
    const c = await more(false, 'help');
    ok(c.acts.includes('demoLoad') && !c.acts.includes('demoClear'), 'cleared, Load Demo Data is back', c.acts);
    await ev(() => { window.__ironlog.log('test', new Error('A planted error')); });
    const d = await more(true);
    ok(/1 logged error/.test(d.text) && /A planted error/.test(d.text) && d.acts.includes('diagCopy') && d.acts.includes('diagClear'), 'once an error is logged, Diagnostics shows the count, the error, Copy Diagnostics and Clear Log (a guard: r54 showed them)', d);
    await page.click('#view [data-act="diagClear"]'); await wait(150);
    const e = await more();
    ok(!/logged error/.test(e.text) && !e.acts.includes('diagCopy'), 'Clear Log goes back to the version alone', e);
    await ev(() => { window.__ironlog.ui.tab = 'today'; window.__ironlog.render(); });
  }

  // ---- (d) PENDING 319: a lift trained in two rep ranges has one line and one word: down only when the whole of it is.
  {
    // Bench on a heavy day (3 to 5, 5 sets) and a light day (8 to 12, 4 sets), each session [days from today, load, reps].
    const hl = (heavy, light) => ev(([heavy, light]) => {
      const L = window.__ironlog; const s = L.state; s.settings.unit = 'kg';
      const it = (uid, sets, lo, hi) => ({ uid, exId: 'bench', sets, repMin: lo, repMax: hi, rir: 1, rest: 150, inc: 2.5, ss: null });
      const rest = n => ({ id: 'hlr' + n, name: 'Rest', rest: true, items: [] });
      const Rt = { id: 'hl2', name: 'Heavy and light', schedule: 'cycle', days: [{ id: 'hlH', name: 'Heavy', rest: false, items: [it('h1', 5, 3, 5)] }, rest(1), rest(2), { id: 'hlL', name: 'Light', rest: false, items: [it('l1', 4, 8, 12)] }, rest(3), rest(4), rest(5)] };
      const one = (id, di, rr, k) => ([n, w, r]) => ({ id: id + n, date: L.addDays('2026-10-15', n), dayIdx: di, dayId: Rt.days[di].id, dayName: Rt.days[di].name, routineId: Rt.id, notes: '', ex: [{ exId: 'bench', rr, sets: Array.from({ length: k }, () => ({ w, r, rir: 1, done: true })) }] });
      s.sessions = [...heavy.map(one('hv', 0, [3, 5], 5)), ...light.map(one('lt', 3, [8, 12], 4))].sort((a, b) => (a.date < b.date ? -1 : 1));
      s.routines = [...s.routines.filter(r => r.id !== Rt.id), Rt]; s.activeRoutineId = Rt.id; s.draft = null; s.injuries = []; s.deloadWeek = null;
      L.state = L.normalize(s); L.invalidate(); L.saveNow();
      const st = L.IDX().exStats.bench; const d = window.__t.lift('bench'); /* the lift's page, 3.0: its trend after the estimate's own words, behind the i of its number; what to do under its next target */ const sc = L.IDX().scores.find(x => x.m === 'chest');
      return { word: st.trend.word, stand: d.stand, next: d.next, head: (d.tip.split('Not a tested max. ')[1] || '').split(/(?<=\.) /)[0], tip: d.tip, coach: L.coach().text, chest: sc ? sc.word : null };
    }, [heavy, light]);
    const weeks = (f, g) => [0, 1, 2, 3, 4, 5].map(i => [-1 - 7 * (5 - i) - f, ...g(i)]);
    const up = i => [100 + 2.5 * i, 5], fall = i => [70, [12, 11, 10, 9, 8, 8][i]], flat = () => [70, 10];
    // Six weeks: the heavy day a step heavier each week, the light day's reps falling, the light day last.
    const a = await hl(weeks(3, up), weeks(0, fall));
    ok(a.word === 'unclear' && /^About [+-][\d.]+% a week, give or take [\d.]+%/.test(a.head) && a.chest === 'unclear' && !/down|lighter week|deload/i.test(a.coach) && !/\b(up|down|no gain)\b/i.test(a.stand + ' ' + a.next), 'bench up a step a week on its heavy day (3 to 5) and its light day\'s reps falling (8 to 12), the light day last: no clear change, and the coach says nothing of it: ' + a.head + ' (r54: falling, "Look at recovery")', a);
    ok(/ by weight and reps over 12 workouts\./.test(a.tip), 'its tip says it read the twelve workouts of both days', a.tip);
    const b = await hl(weeks(0, up), weeks(3, fall));
    ok(b.word === a.word && b.head === a.head, 'the heavy day last instead: the same word, since no one day decides it: ' + b.head, b);
    // Up on the heavy day with the light day steady is up; down in both is down, with the sets that show it.
    const u = await hl(weeks(3, up), weeks(0, flat));
    ok(u.word === 'up' && /^Up over 5 weeks: 100×5 to 112\.5×5\.$/.test(u.head), 'the heavy day up and the light day steady: up: ' + u.head, u);
    const c = await hl(weeks(3, i => [112.5 - 2.5 * i, 5]), weeks(0, fall));
    ok(c.word === 'down' && c.chest === 'down' && /^Down over 5 weeks: 112\.5×5 to 100×5\.$/.test(c.head) && / Down over 5 weeks\. Back off about 10% next time and build back up\.$/.test(c.next) && /^Barbell Bench Press: down over 5 weeks\. 112\.5×5 to 100×5\. /.test(c.coach), 'down in both: down, with the advice: ' + c.head, c);
    // A few weeks of either say nothing yet.
    const q = await hl([[-11, 100, 5]], [[-15, 70, 12], [-8, 70, 10], [-1, 70, 8]]);
    ok(q.word === 'early' && q.head === 'You get an arrow after 7 workouts over 4 weeks or more, if the change is clear.' && !/\bdown\b/i.test(q.stand + ' ' + q.tip + ' ' + q.next), 'four workouts over two weeks, the light day\'s reps falling: too early to tell, not down: ' + q.head, q);
  }

  // ---- (e) Logging, from the journey audit of r54 (each the same on r53 unless it says so).
  {
    await ev(() => { const L = window.__ironlog; L.state.activeRoutineId = L.state.routines[0].id; L.state.settings.unit = 'lb'; L.saveNow(); });
    await log([ses('e1', '2026-10-08', 'bench', [6, 10], [[100 * LB, 8], [100 * LB, 8]]), ses('e2', '2026-10-08', 'bbRow', [6, 10], [[135 * LB, 8], [135 * LB, 8]])]);
    const two = (n) => ev(n => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.ACT.startSession({ dataset: { day: '0', light: '0' } }); const d = L.state.draft; d.ex = d.ex.filter(b => b.exId === 'bench' || b.exId === 'bbRow'); for (const b of d.ex) b.sets.length = n; d._rampAsked = true; L.saveNow(); L.render(); }, n);
    const Wb = (b, s) => `.sg input[data-f="w"][data-b="${b}"][data-s="${s}"]`, Rb = (b, s) => `.sg input[data-f="r"][data-b="${b}"][data-s="${s}"]`;
    const blank = async () => { const pt = await ev(() => { const r = document.querySelector('.ph .meta').getBoundingClientRect(); return { x: r.right - 5, y: r.top + r.height / 2 }; }); await page.mouse.click(pt.x, pt.y); await wait(250); };
    const set = (b, s) => ev(([b, s]) => { const x = window.__ironlog.state.draft.ex[b].sets[s]; return { w: x.w, r: x.r, done: !!x.done, warm: !!x.warm }; }, [b, s]);
    const fields = (b, s) => ev(([b, s]) => { const w = document.querySelector(`.sg input[data-f="w"][data-b="${b}"][data-s="${s}"]`), r = document.querySelector(`.sg input[data-f="r"][data-b="${b}"][data-s="${s}"]`); return { w: w && w.value, r: r && r.value, wph: w && w.placeholder, rph: r && r.placeholder }; }, [b, s]);
    // A decimal load typed while the exercise above folds (1.2 s after its last tick) keeps its decimal (r54 stored 1525 for 152.5).
    await two(2);
    await page.click('[data-act="sDone"][data-b="0"][data-s="0"]'); await wait(150); await page.click('[data-act="sDone"][data-b="0"][data-s="1"]');
    await page.click(Wb(1, 0)); await page.keyboard.type('152.'); await wait(1700); await page.keyboard.type('5'); await wait(200);
    const fold = await ev(() => !!document.querySelector('#blk-0.folded'));
    const dec = await fields(1, 0); const decS = await set(1, 0);
    ok(fold && dec.w === '152.5' && near(decS.w, 152.5 * LB), 'typing 152.5 into the next exercise\'s load while the one above folds: the field and the log keep 152.5 (r54 made it 1525)', { fold, dec, decS });
    // Clearing a ticked set's reps unticks it, and leaving the field does not tick it again at the grey reps.
    await page.click(Rb(1, 0)); await page.keyboard.type('9'); await blank();
    const t1 = await set(1, 0);
    await page.click(Rb(1, 0)); await page.keyboard.press('Control+A'); await page.keyboard.press('Backspace'); await blank();
    const t2 = await set(1, 0);
    ok(t1.done && t1.r === 9 && !t2.done && t2.r == null, 'barbell row 152.5 x 9 ticked, then its reps cleared and the field left: unticked and empty (r54 ticked it again at the grey 8)', { t1, t2 });
    await ev(() => { const L = window.__ironlog; L.state.draft = null; L.saveNow(); L.render(); });
    // A checkmark tapped by mistake and tapped again: the row goes back to grey, and Finish does not offer to save it.
    await two(3);
    const g0 = await fields(0, 1);
    await page.click('[data-act="sDone"][data-b="0"][data-s="1"]'); await wait(200); await page.click('[data-act="sDone"][data-b="0"][data-s="1"]'); await wait(200);
    const g1 = await fields(0, 1); const gs = await set(0, 1);
    ok(!gs.done && gs.w == null && gs.r == null && g1.w === '' && g1.r === '' && g1.wph === g0.wph && g1.rph === g0.rph, 'bench set 2 ticked from its grey numbers and unticked: back to grey, nothing typed (r54 left 100 and 8 typed in)', { g0, g1, gs });
    await page.click('[data-act="sDone"][data-b="0"][data-s="0"]'); await wait(150);
    await finish(); const fms = [];
    for (let k = 0; k < 3; k++) { const m = await modal(); if (!m || (m.kind !== 'confirm' && m.kind !== 'finish')) break; fms.push(m.title || m.text); if (/not marked done/.test(m.title + m.text) || m.kind === 'finish') break; await page.click('#modal [data-act="mOk"]'); await wait(200); }
    ok(fms.length === 1 && /100×8, 100×8, 100×8\s+1 of 3 sets done\./.test(fms[0]) && !fms.some(t => /not marked done/.test(t)), 'Finish then asks nothing about that set (r54 offered to mark it done and save it)', fms);
    await ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.state.draft = null; L.saveNow(); L.render(); });
    // The same on the exercise below untouched ones: ticked by mistake it moves up; unticked within half a minute it goes back.
    await two(2);
    const order = () => ev(() => window.__ironlog.state.draft.ex.map(b => b.exId).join(','));
    const o0 = await order();
    await page.click('[data-act="sDone"][data-b="1"][data-s="0"]'); await wait(1600);
    const o1 = await order();
    await page.click('[data-act="sDone"][data-b="0"][data-s="0"]'); await wait(1600);
    const o2 = await order();
    ok(o0 === 'bench,bbRow' && o1 === 'bbRow,bench' && o2 === 'bench,bbRow', 'barbell row\'s first set ticked by mistake moves it above the untouched bench; unticked, it goes back below (r54 left it moved): ' + [o0, o1, o2].join(' then '), { o0, o1, o2 });
    await ev(() => { const L = window.__ironlog; L.state.draft = null; L.saveNow(); L.render(); });
    // Reps far past anything, put off with Cancel: Finish's offer to mark sets done asks about them again rather than saving them.
    await two(2);
    await ev(() => { const d = window.__ironlog.state.draft; d.ex = d.ex.slice(0, 1); window.__ironlog.render(); });
    await typ(Wb(0, 0), 100); await typ(Rb(0, 0), 8); await tick(0);
    await typ(Rb(0, 1), 80); const q1 = await modal();
    if (q1) await ev(() => window.__ironlog.ACT.mClose());
    await finish(); const q2 = await modal();
    if (q2 && q2.kind === 'finish' && /1 set filled in but not marked done/.test(q2.text)) { await page.click('#modal [data-act="finSave"]'); await wait(200); }
    const q3 = await modal(); const kept = await ev(() => !!window.__ironlog.state.draft);
    ok(q1 && /way past/.test(q1.text) && q3 && q3.kind === 'confirm' && /80 reps is way past/.test(q3.text) && kept, 'bench 100 x 80 typed (for 8): asked, put off with Cancel, then Finish\'s Mark it done asks about the 80 reps again, nothing saved yet (r54 saved 80 reps with a Rep PR)', { q1, q2, q3, kept });
    await ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.state.draft = null; L.saveNow(); L.render(); });
    // Half reps: the field shows the whole reps stored (8 for 8.5, a partial rep is not a rep).
    await two(1);
    await typ(Wb(0, 0), 100); await typ(Rb(0, 0), '8.5');
    const hr = await fields(0, 0); const hs = await set(0, 0);
    ok(hs.r === 8 && hr.r === '8', '8.5 typed as reps: 8 stored and shown (r54 stored 9 and showed 8.5)', { hr, hs });
    await ev(() => { const L = window.__ironlog; L.state.draft = null; L.saveNow(); L.render(); });
    // Warm-ups with reps typed but not ticked are asked about at Finish, as the Guide says, and kept when marked done.
    await ev(() => { const L = window.__ironlog; L.state.settings.autoDone = false; L.saveNow(); });
    await two(2);
    await ev(() => { const L = window.__ironlog; L.ACT.wAdd({ dataset: { b: '0' } }); });
    await typ(Rb(0, 0), 10);
    await page.click('[data-act="sDone"][data-b="0"][data-s="1"]'); await wait(120); await page.click('[data-act="sDone"][data-b="0"][data-s="2"]'); await wait(120);
    await ev(() => { const d = window.__ironlog.state.draft; d.ex = d.ex.slice(0, 1); });
    await finish(); const wq = await modal();
    ok(wq && wq.kind === 'finish' && /Barbell Bench Press\s+45×10, 100×8, 100×8\s+1 set filled in but not marked done/i.test(wq.text), 'auto-mark off, a warm-up with 10 reps typed and not ticked: Finish asks about it (r54 dropped it without a word)', wq);
    if (wq && wq.kind === 'finish') { await page.click('#modal [data-act="finSave"]'); await wait(200); }
    const ws = await ev(() => { const s = window.__ironlog.state.sessions.filter(q => q.date === '2026-10-15').pop(); return s ? s.ex[0].sets.map(x => [x.warm ? 'W' : '', x.r]) : null; });
    ok(JSON.stringify(ws) === '[["W",10],["",8],["",8]]', 'marked done, the warm-up is saved with the working sets: ' + JSON.stringify(ws), ws);
    await ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.state.settings.autoDone = true; L.state.sessions = L.state.sessions.filter(q => q.date !== '2026-10-15'); L.invalidate(); L.saveNow(); });
    // A warm-up with no load is not called a hard set at Finish.
    await two(2);
    await page.click('[data-act="sWarm"][data-b="0"][data-s="0"]'); await wait(150);
    await ev(() => { const x = window.__ironlog.state.draft.ex[0].sets[0]; x.w = null; });
    await typ(Rb(0, 0), 10); await tick(0); await tick(1);
    await ev(() => { const d = window.__ironlog.state.draft; d.ex = d.ex.slice(0, 1); });
    await finish(); const hq = await modal();
    ok(hq && hq.kind === 'finish' && /10 reps(, 100×8)+\s+1 set filled in but not marked done/.test(hq.text) && !/hard sets?\b|No weight|Add Weight/i.test(hq.text), 'a warm-up of 10 reps with no load: Finish does not say it counts as a hard set (r54 asked for its load, saying so)', hq);
    await ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.state.draft = null; L.state.sessions = L.state.sessions.filter(q => q.date !== '2026-10-15'); L.invalidate(); L.saveNow(); L.render(); });
    // A long timed hold is asked about in seconds.
    await ev(() => { const L = window.__ironlog; L.ACT.startSession({ dataset: { day: '0', light: '0' } }); const d = L.state.draft; const b = L.newBlock('plank', L.planFor('plank', L.activeRoutine(), null), {}); d.ex = [b]; b.sets.length = 1; d._rampAsked = true; L.saveNow(); L.render(); });
    await typ(Rb(0, 0), 150); const pq = await modal();
    ok(pq && /150 seconds is way past/.test(pq.text) && !/reps/.test(pq.text), 'a plank of 150 s typed: the question speaks of seconds (r54: "150 reps")', pq);
    await ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.state.draft = null; L.saveNow(); L.render(); });
  }

  // ---- After Erase everything the first page is all there is, so it carries the Undo (r54 had it only in Settings, out of reach).
  {
    await log([ses('er1', '2026-10-08', 'bench', [6, 10], [[100 * LB, 8]])]);
    await ev(() => window.__ironlog.ACT.resetAll()); await wait(150); await page.click('#modal [data-act="mOk"]'); await wait(6800);
    const ob = await ev(() => { const p = document.getElementById('obPage'); return { page: !!p, undo: !!(p && p.querySelector('[data-act="undo"]')) }; });
    ok(ob.page && ob.undo, 'Erase Everything, and 6.5 s later (the toast gone): the first page offers Undo last delete or reset (r54 offered it nowhere on that page)', ob);
    if (ob.undo) { await page.click('#obPage [data-act="undo"]'); await wait(400); }
    const back = await ev(() => window.__ironlog.state.sessions.map(s => s.id));
    ok(JSON.stringify(back) === '["er1"]', 'and tapping it brings the log back', back);
  }
  // ---- Back on a sheet with something typed in it keeps it open, as a tap outside it does (r54 closed it and lost the text).
  {
    await ev(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.ui.tab = 'today'; L.saveNow(); L.render(); });
    await ev(() => window.__ironlog.ACT.cardioNew()); await wait(300);
    await page.fill('#modal input[inputmode="numeric"], #modal input[inputmode="decimal"]', '35'); await wait(150);
    await page.goBack(); await wait(400);
    const b1 = await ev(() => ({ open: !!window.__ironlog.ui.modal, toast: document.getElementById('toast').hidden ? '' : document.getElementById('toast').innerText }));
    ok(b1.open && /Your changes are still here/.test(b1.toast), 'the cardio sheet with 35 typed, then Back: it stays open and says why (r54 closed it)', b1);
    await ev(() => window.__ironlog.ACT.mCancel()); await wait(200);
    const b2 = await ev(() => !!window.__ironlog.ui.modal);
    ok(!b2, 'Cancel still closes it', b2);
  }
  // ---- The rest timer stops when the session is gone: erased, or a backup restored over it (r54 left it running).
  {
    const timerOn = () => ev(() => !document.getElementById('timer').hidden);
    await log([]);
    await ev(() => { const L = window.__ironlog; L.state.settings.timerMode = 'auto'; L.saveNow(); });
    await start('bench', 2);
    await typ(W(0), 100); await typ(R(0), 8); await tick(0);
    const t0 = await timerOn();
    await ev(() => window.__ironlog.ACT.resetAll()); await wait(150); await page.click('#modal [data-act="mOk"]'); await wait(300);
    const t1 = await timerOn();
    ok(t0 && !t1, 'a set ticked starts the rest timer; Erase Everything stops it (r54 kept it running on the first page)', { t0, t1 });
    await ev(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.state.settings.unit = 'lb'; L.state.settings.timerMode = 'auto'; L.saveNow(); L.render(); });
    await start('bench', 2);
    await typ(W(0), 100); await typ(R(0), 8); await tick(0);
    const t2 = await timerOn();
    const backup = await ev(() => { const L = window.__ironlog; const s = JSON.parse(JSON.stringify(L.state)); s.draft = null; return JSON.stringify({ app: 'ironlog', state: s }); });
    await ev(b => window.__ironlog.importData(b), backup); await wait(200);
    for (let k = 0; k < 2; k++) { const m = await modal(); if (m && m.kind === 'confirm') { await page.click('#modal [data-act="mOk"]'); await wait(300); } }
    const t3 = await timerOn(); const dr = await ev(() => !!window.__ironlog.state.draft);
    ok(t2 && !dr && !t3, 'a backup restored over a session in progress stops the timer too (r54 kept it running)', { t2, dr, t3 });
    await ev(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.saveNow(); L.render(); });
  }

  // ---- The app's own CSV read back through Import keeps session notes, minutes, missed sets and cardio (r54 lost them).
  {
    await log([{ ...ses('cv1', '2026-10-08', 'bench', [6, 10], [[100 * LB, 8], [120 * LB, 0], [100 * LB, 7]]), notes: 'felt strong', durMin: 61 }]);
    await ev(() => { const L = window.__ironlog; L.state.cardio = [{ id: 'k1', date: '2026-10-09', kind: 'run', min: 30, hr: 150, when: 'post', dist: 5, note: 'easy' }]; L.state = L.normalize(L.state); L.invalidate(); L.saveNow(); });
    const keep = await ev(() => JSON.stringify({ r: window.__ironlog.state.routines, a: window.__ironlog.state.activeRoutineId }));
    const csv = await savedCsv(page);
    await ev(() => { const L = window.__ironlog; L.state.sessions = []; L.state.cardio = []; L.invalidate(); L.saveNow(); L.render(); });
    await ev(t => window.__ironlog.impStart({ text: t }), csv); await wait(300);
    await page.click('#modal [data-act="impGo"]'); await wait(500);
    const back = await ev(() => { const L = window.__ironlog; const s = L.state.sessions[0]; const c = L.state.cardio[0]; return { s: s ? { note: s.notes, dur: s.durMin, sets: s.ex[0].sets.map(x => [Math.round(x.w / 0.45359237), x.r]) } : null, c: c ? { kind: c.kind, min: c.min, hr: c.hr, when: c.when, dist: c.dist, note: c.note } : null }; });
    ok(back.s && back.s.note === 'felt strong' && back.s.dur === 61 && JSON.stringify(back.s.sets) === '[[100,8],[120,0],[100,7]]', 'a session exported to CSV and imported back keeps its note, its 61 minutes and its missed set (r54: no note, no minutes, the missed set dropped)', back.s);
    ok(back.c && back.c.kind === 'run' && back.c.min === 30 && back.c.hr === 150 && back.c.when === 'post' && Math.abs(back.c.dist - 5) < 0.01 && back.c.note === 'easy', 'and the run keeps its 30 minutes, heart rate, when, 5 km and note (r54 left it out, "minutes are needed")', back.c);
    await ev(k => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); const o = JSON.parse(k); L.state.routines = o.r; L.state.activeRoutineId = o.a; L.state.cardio = []; L.saveNow(); }, keep);
  }

  // ---- (g) Swaps and lighter days on the session screen, from the journey audit of r54.
  {
    await log([ses('sw1', '2026-10-08', 'incDb', [8, 12], [[50 * LB, 10], [50 * LB, 10], [50 * LB, 10]]), ses('sw2', '2026-10-08', 'bbRow', [6, 10], [[135 * LB, 8], [135 * LB, 8], [135 * LB, 8]])]);
    await ev(() => { const L = window.__ironlog; L.state.settings.unit = 'lb'; L.saveNow(); });
    const dayOf = id => ev(id => String(window.__ironlog.activeRoutine().days.findIndex(d => d.items.some(i => i.exId === id))), id);
    const startDay = (di, keep) => ev(([di, keep]) => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.ACT.startSession({ dataset: { day: di, light: '0' } }); const d = L.state.draft; d.ex = d.ex.filter(b => b.exId === keep); d._rampAsked = true; L.ui.tab = 'today'; L.saveNow(); L.render(); }, [di, keep]);
    const swapTo = async (bi, id) => { await page.click(`#blk-${bi} [data-act="bMenu"]`); await wait(150); await page.click('#modal [data-act="bMenuDo"][data-op="bSwap"]'); await wait(200); await page.selectOption('#modal select[data-mbind="m"]', ''); await wait(200); await page.fill('#pickQ', await ev(id => window.__ironlog.EX(id).name, id)); await wait(200); await page.click(`#pickList [data-act="pickDo"][data-ex="${id}"]`); await wait(250); };
    // Update the routine after a swap: the day takes the plan the new lift was done at (r54 kept the old lift's).
    await startDay(await dayOf('incDb'), 'incDb');
    await swapTo(0, 'cableFly');
    const inS = await ev(() => { const p = window.__ironlog.state.draft.ex[0].plan; return { id: window.__ironlog.state.draft.ex[0].exId, range: p.repMin + '-' + p.repMax, rir: p.rir, rest: p.rest }; });
    const n = await ev(() => window.__ironlog.state.draft.ex[0].sets.length);
    for (let si = 0; si < n; si++) { await typ(W(si), 30); await typ(R(si), 12); await tick(si); }
    await finish(); for (let k = 0; k < 3; k++) { const m = await modal(); if (!m || m.kind !== 'confirm') break; await page.click('#modal [data-act="mOk"]'); await wait(200); }
    // In 3.0 the recap asks of each change by its own two buttons: the swap goes in the plan, or stays for today only.
    const hasUpd = await ev(() => { const a = [...document.querySelectorAll('#modal .ask3')].find(e => /^Swapped Incline DB Press for Cable Fly/.test(e.querySelector('p').textContent)), b = a && a.querySelector('button'); if (b && b.textContent === 'Swap in Plan') b.setAttribute('data-here', '1'); return !!(b && b.dataset.here); });
    if (hasUpd) { await page.click('#modal [data-here]'); await wait(250); }
    const it = await ev(() => { const R = window.__ironlog.activeRoutine(); for (const d of R.days) { const i = d.items.find(x => x.exId === 'cableFly' && d.items.some(y => y.exId !== 'cableFly') && !d.items.some(y => y.exId === 'incDb')); if (i && d.name === 'Upper B') return { range: i.repMin + '-' + i.repMax, rir: i.rir, rest: i.rest }; } return null; });
    ok(inS.id === 'cableFly' && hasUpd && it && it.range === inS.range && it.rir === inS.rir && it.rest === inS.rest, 'incline press swapped for cable fly (done at ' + inS.range + '), then Update the day at Finish: the day plans cable fly as it was done (r54 kept the incline press\'s 8-12, 2 RIR and 120 s)', { inS, it });
    await ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); });
    // A swap on an exercise with every set logged asks: move the sets (logged on the wrong lift) or add the new one after it.
    await startDay(await dayOf('bbRow'), 'bbRow');
    const nr = await ev(() => window.__ironlog.state.draft.ex[0].sets.length);
    for (let si = 0; si < nr; si++) { await typ(W(si), 135); await typ(R(si), 8); await tick(si); }
    await wait(1500); if (await page.$('[data-act="bOpen"][data-b="0"]')) { await page.click('[data-act="bOpen"][data-b="0"]'); await wait(150); }
    await swapTo(0, 'dbRow');
    const q = await modal();
    ok(q && q.kind === 'confirm' && /Every set of Barbell Row is logged/.test(q.title) && q.buttons.join('|') === 'Move the Sets|Add One-Arm DB Row|Cancel', 'barbell row with every set ticked, then Swap to dumbbell row: asked whether to move the sets or add it (r54 added it with one set "for the sets left")', q);
    if (q) { await page.click('#modal [data-act="mOk"]'); await wait(250); }
    const mv = await ev(() => window.__ironlog.state.draft.ex.map(b => [b.exId, b.sets.filter(x => x.done).length]));
    ok(JSON.stringify(mv) === `[["dbRow",${nr}]]`, 'Move the sets: the ' + nr + ' sets are on dumbbell row now, and nothing is left on barbell row', mv);
    await ev(() => window.__ironlog.ACT.undo()); await wait(200);
    const un = await ev(() => window.__ironlog.state.draft.ex.map(b => [b.exId, b.sets.filter(x => x.done).length]));
    ok(JSON.stringify(un) === `[["bbRow",${nr}]]`, 'and Undo puts them back on barbell row', un);
    await ev(() => { const L = window.__ironlog; L.state.draft = null; L.saveNow(); L.render(); });
    // Two sets removed with − Set, both beaten: the screen and the recap do not call the target beaten, since the target repeats.
    await log([ses('ms1', '2026-10-01', 'bench', [6, 10], [[100 * LB, 8], [100 * LB, 8], [100 * LB, 8], [100 * LB, 8]]), ses('ms2', '2026-10-08', 'bench', [6, 10], [[100 * LB, 8], [100 * LB, 8], [100 * LB, 8], [100 * LB, 8]])]);
    await start('bench');
    const tg0 = await ev(() => window.__ironlog.state.draft.ex[0].target);
    for (let k = 0; k < 2; k++) { await page.click('[data-act="sDel"][data-b="0"]'); await wait(150); }
    for (let si = 0; si < 2; si++) { await typ(W(si), 100); await typ(R(si), 10); await tick(si); }
    // In 3.0 the strip over the sets is that line: its first cell says "Beaten" where it is, and a line under it says the target stays.
    const pr = await ev(() => { const el = document.getElementById('strip-0'); return el ? { text: el.innerText.replace(/\s+/g, ' ').trim(), beat: /beaten/i.test(el.innerText) } : null; });
    await finish(); let rc2 = null;
    for (let k = 0; k < 3; k++) { const m = await modal(); if (!m) break; if (m.kind === 'recap') { rc2 = m.text; break; } await page.click('#modal [data-act="mOk"]'); await wait(200); }
    await ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); });
    const nx2 = await ev(() => window.__ironlog.suggest('bench', { sets: 4, repMin: 6, repMax: 10, rir: 2, rest: 120, inc: 2.5 }, {}).target);
    ok(pr && !pr.beat && /Fewer sets than usual, so this target carries/.test(pr.text) && /100×10, 100×10/.test(rc2 || '') && !/targets? beaten/i.test(rc2 || '') && nx2 === tg0, 'bench 100 x 8 x 4 twice, then two sets removed and 100 x 10 x 2 done: the screen says the target stays, the recap counts nothing beaten, and the next target is the same ' + tg0 + ' (r54 said "Beaten" and "1 of 1 exercise target beaten")', { pr, rc2, tg0, nx2 });
    // A lighter day's header says the effort the day asks for, as the target line does, in the lifter's scale.
    await log([ses('lt1', '2026-10-08', 'bbRow', [6, 10], [[135 * LB, 8], [135 * LB, 8], [135 * LB, 8]])]);
    for (const sc of [undefined, 'rpe']) {
      await ev(sc => { const L = window.__ironlog; if (sc) L.state.settings.rirScale = sc; else delete L.state.settings.rirScale; L.saveNow(); }, sc);
      await ev(di => { const L = window.__ironlog; L.ACT.startSession({ dataset: { day: di, light: '1' } }); const d = L.state.draft; d.ex = d.ex.filter(b => b.exId === 'bbRow'); L.ui.tab = 'today'; L.saveNow(); L.render(); }, await dayOf('bbRow'));
      const hd = await ev(() => { const b = document.getElementById('blk-0'); return { head: b.querySelector('.bh-sub .small').innerText, hint: document.getElementById('strip-0').innerText.replace(/\s+/g, ' ') }; });
      const want = sc === 'rpe' ? 'RPE 7 or less' : '3+ RIR';
      const said = sc === 'rpe' ? 'RPE 7 or less' : '3 or more reps in reserve';
      ok(hd.head.includes('@' + want) && hd.hint.includes(said), 'a Lighter Day' + (sc ? ' on the RPE scale' : '') + ': the header says @' + want + ' and the line under it ' + said + ' (r54: the plan\'s effort in the header' + (sc ? ', and "reps in reserve" on the RPE scale' : '') + ')', hd);
      await ev(() => { const L = window.__ironlog; L.state.draft = null; delete L.state.settings.rirScale; L.saveNow(); L.render(); });
    }
  }

  // ---- (f) The sessions after, from the journey audit of r54.
  {
    await ev(() => { const L = window.__ironlog; L.state.settings.unit = 'kg'; L.saveNow(); });
    const sx = (id, date, exId, rr, sets) => ses(id, date, exId, rr, sets.map(([w, r]) => [w, r]));
    const xs = (w, reps) => reps.map(r => [w, r]);
    const next = (exId, plan) => ev(([exId, plan]) => { const g = window.__ironlog.suggest(exId, plan, {}); return { target: g.target, text: g.text, lastR: g.lastR }; }, [exId, plan]);
    const P4 = { sets: 4, repMin: 6, repMax: 10, rir: 2, rest: 120, inc: 2.5 }, P3 = { ...P4, sets: 3, rir: 1 };
    const greys = () => ev(() => { const L = window.__ironlog; const b = L.state.draft.ex[0]; return b.sets.map((x, i) => L.greyR(b, i)); });
    // A session stopped short at another load: the target goes back to the last full session's load, and so do the grey reps (new in r54).
    await log([sx('f1', '2026-10-01', 'bench', [6, 10], xs(80, [9, 9, 9, 8])), sx('f2', '2026-10-05', 'bench', [6, 10], xs(80, [9, 9, 9, 9])), sx('f3', '2026-10-08', 'bench', [6, 10], xs(85, [6, 6]))]);
    await start('bench');
    const g1 = await greys(); const tg1 = await ev(() => window.__ironlog.state.draft.ex[0].target || '');
    ok(JSON.stringify(g1) === '[9,9,9,9]' && /37\+ reps over 4 sets at 80\skg/.test(tg1), 'bench 80 x 9 x 4, then 85 x 6 and 6 stopped short: the target is at 80 kg again, and the grey reps are the 9s done there (r54 greyed the 6s done at 85)', { g1, tg1 });
    await ev(() => { const L = window.__ironlog; L.state.draft = null; L.saveNow(); });
    // A guard: stopped short at the same load, its reps are the grey ones.
    await log([sx('f1', '2026-10-01', 'bench', [6, 10], xs(80, [9, 9, 9, 8])), sx('f2', '2026-10-05', 'bench', [6, 10], xs(80, [9, 9, 9, 9])), sx('f3', '2026-10-08', 'bench', [6, 10], xs(80, [10, 10]))]);
    await start('bench'); const g2 = await greys();
    ok(g2[0] === 10 && g2[1] === 10, 'stopped short at the same load (80 x 10 and 10), its 10s are the grey reps (a guard)', g2);
    await ev(() => { const L = window.__ironlog; L.state.draft = null; L.saveNow(); });
    // An extra set past the plan's four does not hold the step back. A 2.5 kg step set on the bench for these, as
    // written (the default by equipment is 5 kg since r68).
    const benchStep = kg => ev(kg => { const e = window.__ironlog.state.exercises.find(x => x.id === 'bench'); if (e) { if (kg == null) delete e.inc; else e.inc = kg; } }, kg);
    await log([sx('g1', '2026-10-01', 'bench', [6, 10], xs(80, [8, 8, 8, 8])), sx('g2', '2026-10-05', 'bench', [6, 10], xs(80, [9, 9, 8, 8])), sx('g3', '2026-10-08', 'bench', [6, 10], xs(80, [10, 10, 10, 10, 8]))]);
    await benchStep(2.5);
    const n4 = await next('bench', P4);
    ok(/^82\.5\skg for \d+\+ reps in every set$/.test(n4.target), 'bench 80 x 10 x 4 on a 4-set plan and a fifth set of 8: the load steps up (r54 asked 41+ reps over 4 sets): ' + n4.target, n4);
    // Reps past the top count as the top: the target stays inside the range, and doing it is a beaten target that steps the load.
    await log([sx('h1', '2026-09-24', 'bench', [6, 10], xs(70, [9, 9, 8, 8])), sx('h2', '2026-10-01', 'bench', [6, 10], xs(70, [11, 11, 9, 10]))]);
    await benchStep(2.5);
    const n5 = await next('bench', P4);
    ok(n5.target === '40+ reps over 4 sets at 70 kg' && /Reps past 10 in a set don't count toward it\./.test(n5.text), 'after 70 x 11, 11, 9 and 10 on 6 to 10: 40+ reps over 4 sets, the 11s counted as 10 (r54 asked 42+, past what the range holds): ' + n5.target, n5);
    await start('bench');
    for (let si = 0; si < 4; si++) { await typ(W(si), 70); await typ(R(si), 10); await tick(si); }
    await finish(); let rc = null;
    for (let k = 0; k < 3; k++) { const m = await modal(); if (!m) break; if (m.kind === 'recap') { rc = m.text; break; } await page.click('#modal [data-act="mOk"]'); await wait(200); }
    const n5b = await next('bench', P4);
    // The recap names the targets beaten, never a count of those missed (V, 2026-12-13).
    ok(/(^|\n)Barbell Bench Press Target beaten\n70×10, 70×10, 70×10, 70×10\n/.test(rc || '') && /^72\.5\skg/.test(n5b.target), 'then 70 x 10 x 4: the recap names the bench\'s target beaten, and the next session steps up (r54 said 0 of 1 beaten, then stepped up)', { rc, n5b });
    await benchStep(null);
    await ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); });
    // A weighted pull-up with no weigh-in is stepped as any loaded lift (r54 judged the step against the added load alone).
    await log([sx('p1', '2026-10-01', 'pullup', [6, 10], xs(5, [10, 10, 10])), sx('p2', '2026-10-08', 'pullup', [6, 10], xs(5, [10, 10, 10]))]);
    await ev(() => { const L = window.__ironlog; L.state.bodyweights = []; L.invalidate(); });
    const p5 = await next('pullup', P3);
    await log([sx('p1', '2026-10-01', 'pullup', [6, 10], xs(20, [10, 10, 10])), sx('p2', '2026-10-08', 'pullup', [6, 10], xs(20, [10, 10, 10]))]);
    const p20 = await next('pullup', P3);
    ok(p5.target === 'BW+7.5 for 6+ reps in every set' && p20.target === 'BW+22.5 for 6+ reps in every set', 'pull-ups at BW+5 and at BW+20 for 10 x 3, no weigh-in: the next step and the bottom of the range, as with a weigh-in (r54: "building to 13" and "5+ reps"): ' + p5.target + '; ' + p20.target, { p5, p20 });
    // An assisted lift at no help is not asked to take help off (r54: BW+2.5, "take 2.5 kg of help off").
    await log([sx('a1', '2026-10-01', 'assistPullup', [6, 10], xs(0, [10, 10, 10])), sx('a2', '2026-10-08', 'assistPullup', [6, 10], xs(0, [10, 10, 10]))]);
    const ap = await next('assistPullup', P3);
    ok(ap.target === 'BW for 10 or more in every set' && /No help left to take off, so go for 10 reps or more\. Next step: do it without the machine\./.test(ap.text) && !/help off/.test(ap.text), 'an assisted pull-up at no help, 10 x 3: more reps at no help, and the lift without the machine after (r54 asked for BW+2.5): ' + ap.target, ap);
    // The workout's Heaviest line: in 3.0 the last cell of the strip over the sets, on a workout of today or of a day gone by.
    const heaviest = async past => {
      if (past) { await ev(d => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.ACT.pastOpen({ dataset: { date: d } }); L.ACT.pastGo({ dataset: { day: '0' } }); const x = L.state.draft; x.ex = x.ex.filter(b => b.exId === 'bench'); L.saveNow(); L.render(); }, past); await wait(150); } else await start('bench');
      const t = await ev(past => { const d = window.__ironlog.state.draft; return (!!d.past === !!past && (!past || d.date === past)) ? document.querySelector('#strip-0 .sp2 > div:last-child').innerText.replace(/\s+/g, ' ').trim() : 'not that day'; }, past || '');
      await ev(() => { const L = window.__ironlog; L.state.draft = null; L.saveNow(); L.render(); }); return t;
    };
    // After a change of units, the bests board and the session's Heaviest line agree with the PR list: 155 lb is 70 kg again, not a record.
    await log([sx('u1', '2026-10-01', 'bench', [6, 10], xs(70, [8, 8, 8])), sx('u2', '2026-10-05', 'bench', [6, 10], xs(70, [8, 8, 8])), sx('u3', '2026-10-08', 'bench', [6, 10], xs(155 * LB, [8, 8, 8]))]);
    const ub = await ev(() => { const L = window.__ironlog; const r = L.allTimeBests('bench'); return { heavy: r.heavy.date, est: r.est.date, front: r.front.map(f => f.date), prs: L.IDX().prs.filter(p => p.date === '2026-10-08').length }; });
    ub.line = await heaviest();
    ok(ub.prs === 0 && ub.heavy === '2026-10-01' && ub.est === '2026-10-01' && ub.front.join() === '2026-10-01' && /^Heaviest, (Thu, )?Oct 1 70×8$/i.test(ub.line), 'bench 70 kg x 8 twice, then 155 lb x 8 at another gym: no PR, and the bests board and the Heaviest line still date the record Oct 1 (r54 showed 70.3 x 8 on Oct 8 as a new heaviest and best estimate)', ub);
    // The PR list names the set the live toast named: of the sets at a new weight, the strongest (r54 named the most reps, beside another set's estimate).
    {
      const raw = (id, date, sets) => ({ id, date, dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', free: true, notes: '', ex: [{ exId: 'bench', rr: [6, 10], sets: sets.map(([w, r, rir]) => ({ w, r, rir, warm: false, drop: false })) }] });
      await log([raw('w1', '2026-10-01', [[80, 10, 2], [80, 10, 2], [80, 10, 2], [80, 10, 2]]), raw('w2', '2026-10-08', [[82.5, 6, null], [82.5, 10, null], [82.5, 11, null], [82.5, 9, null]])]);
      const wp = await ev(() => window.__ironlog.IDX().prs.filter(p => p.sid === 'w2').map(p => ({ type: p.type, w: p.w, r: p.r, value: p.value && Math.round(p.value * 10) / 10 })));
      ok(wp.length === 1 && wp[0].type === 'Weight PR' && wp[0].r === 11 && wp[0].value === 112.8, 'after 80 x 10 x 4, a session of 82.5 x 6, 10, 11 and 9: the weight PR is its strongest set, 82.5 x 11, with that set\'s own estimate beside it, 82.5 x (1 + 11 / 30)', wp);
    }
    // A past workout's Heaviest line reads the log as of its day.
    await log([sx('v1', '2026-10-01', 'bench', [6, 10], xs(80, [8, 8, 8])), sx('v2', '2026-10-12', 'bench', [6, 10], xs(82.5, [8, 8, 8]))]);
    const pl = { past: await heaviest('2026-10-05'), now: await heaviest() };
    ok(/^Heaviest, .*\bOct 1 80×8$/i.test(pl.past) && /^Heaviest, .* 82\.5×8$/i.test(pl.now), 'a past workout for Oct 5, with 82.5 x 8 logged on Oct 12: its Heaviest line says 80 x 8, as of its day (r54 said 82.5 x 8)', pl);
    // A timed hold seven weeks off is back after a break, as any lift is (r54 asked it to beat its last time).
    await log([sx('pk1', '2026-08-20', 'plank', [30, 60], xs(0, [50, 50, 50])), sx('pk2', '2026-08-27', 'plank', [30, 60], xs(0, [55, 55, 55]))]);
    const pk = await next('plank', { sets: 3, repMin: 30, repMax: 60, rir: 1, rest: 60, inc: 2.5 });
    ok(/Back after 7 weeks/.test(pk.text) && !pk.target && JSON.stringify(pk.lastR) === '[50,50,50]', 'a plank last held 55 s x 3 seven weeks ago: back after 7 weeks, holds about 90% as long (50 s in grey), nothing to beat: ' + pk.text, pk);
    // The Guide's lines on a bad day and on missing the range say the one rule.
    const gd = await ev(() => { const L = window.__ironlog; L.ACT.guideOpen({ dataset: { g: 'rules' } }); const t = document.getElementById('modal').innerText.replace(/\s+/g, ' '); L.ACT.mClose(); return t; });
    ok(/A workout clearly below your usual repeats the last target/.test(gd) && /One bad day at a weight you did in the range the time before is asked for once more; a second in a row goes down\./.test(gd) && !/A bad day, every set under the range at a load you did in it the time before, asks/.test(gd), 'the Guide says a session clearly below the usual repeats the target, where r54 still said one bad day asked for the bottom of the range', gd.slice(0, 200));
  }

  // ---- (h) Plan, the weeks and the screens, from the journey audit of r54.
  {
    const snap = await ev(() => JSON.stringify(window.__ironlog.state));
    const back = () => ev(k => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.state = L.normalize(JSON.parse(k)); L.invalidate(); L.saveNow(); L.ui.tab = 'today'; L.render(); }, snap);
    const openAll = () => ev(() => { const L = window.__ironlog; L.render(); document.querySelectorAll('#view details').forEach(x => { x.open = true; }); L.render(); document.querySelectorAll('#view details').forEach(x => { x.open = true; }); });
    // Sessions on the active routine's training days, in turn, one per date; bench 3 x 8 in each, and `pw` when given.
    const onRoutine = (dates, pw) => ev(([dates, pw]) => { const L = window.__ironlog; const R = L.activeRoutine(); const days = R.days.filter(d => !d.rest);
      return dates.map((date, i) => { const d = days[i % days.length]; return { id: 'rt' + date, date, dayIdx: R.days.indexOf(d), dayId: d.id, dayName: d.name, routineId: R.id, notes: '', ...(pw ? { pw } : {}), ex: [{ exId: 'bench', rr: [6, 10], sets: [0, 1, 2].map(() => ({ w: 60, r: 8, rir: 2, warm: false, drop: false })) }] }; }); }, [dates, pw || 0]);
    const mtwf = mons => mons.flatMap(m => [0, 1, 3, 4].map(k => new Date(Date.parse(m + 'T12:00:00Z') + k * 864e5).toISOString().slice(0, 10)));

    // C1: Strength 5 x 5 made active; Plan's header and Today's This week plan the same sets a week.
    await log([]);
    await ev(() => { const L = window.__ironlog; L.state.settings.hidden = []; L.ui.tab = 'program'; L.render(); L.ACT.rTemplate(); document.querySelector('#modal [data-act="tplPick"][data-k="str5"]').click(); document.querySelector('#modal [data-act="whenAny"]').click(); });
    await ev(() => { window.__ironlog.ui.tab = 'program'; }); await openAll();
    const c1 = await ev(() => { const L = window.__ironlog; /* 3.0: the routine's card, and the sheet Weekly Sets opens */ const head = document.querySelector('#view .wkp').innerText.replace(/\s+/g, ' '); L.ACT.pvolOpen(); const help = document.getElementById('modal').textContent + ' ' + [...document.querySelectorAll('#modal .tipi')].map(e => e.dataset.tip).join(' '); L.ACT.mClose();
      L.ui.tab = 'today'; L.render(); const wk = document.getElementById('wkSets'); return { head, help, today: wk ? wk.textContent : '' }; });
    const c1n = (/2 workouts every 4 days · about (\d+) sets a week/.exec(c1.head) || [])[1], c1t = (/^(\d+) planned$/.exec(c1.today.trim()) || [])[1];
    // Its two days hold 13 sets each on average, every other day: 3.5 workouts a week on average, and a week asks for the 3 any seven days hold at the least.
    ok(+c1n === 46 && +c1t === 39 && /3\.5 workouts a week on average from its 2 workout days/.test(c1.help), 'Strength 5 x 5 made active: Plan\'s header says its sets a week are an average (' + c1n + '), Today asks this week for its 3 workouts\' (' + c1t + '), and Weekly Volume says the average is of 3.5 workouts a week', c1);
    await back();

    // C2 and C4: a rest week set with Take a Break on Today (More options before 2.83).
    await log([]);
    await ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); });
    await page.click('#view [data-act="brkOpen"]'); await wait(150); await page.click('#modal [data-act="brkKind"][data-k="rest"]'); await wait(80);
    await page.fill('#modal [data-bind="brkFrom"]', '2026-10-12'); await page.dispatchEvent('#modal [data-bind="brkFrom"]', 'change'); await wait(60); await page.selectOption('#modal [data-bind="brkFor"]', '7'); await wait(60);
    await page.click('#modal [data-act="brkGo"]'); await wait(150); await ev(() => { if (window.__ironlog.ui.modal) window.__ironlog.ACT.mClose(); });
    await openAll();
    const rw = await ev(() => { const L = window.__ironlog; L.ACT.guideOpen({ dataset: {} }); const g = document.getElementById('modal').textContent.replace(/\s+/g, ' '); L.ACT.mClose(); /* 3.0: the week says what it is beside its name; what sets one is in the guide */ return { rest: L.isRestWeek('2026-10-12'), help: document.querySelector('#view [data-mkey="week"] summary').innerText.replace(/\s+/g, ' ').trim() + ' | ' + (/Take a Break: [^.]*\. Pick the days/.exec(g) || [''])[0] + ' | ' + /marked in Settings/i.test(g), bar: [...document.querySelectorAll('#wkbar button')].map(b => b.getAttribute('aria-label')) }; });
    ok(rw.rest && /^This Week Rest week \| Take a Break: .*; Rest is days off; .* Pick the days \| false$/.test(rw.help), 'a rest week set with Take a Break on Today: This week\'s help says so (r54 said "marked in Settings", which has no such control)', rw.help);
    ok(rw.bar.length === 7 && rw.bar.every(t => /: (Rested|Resting)\./.test(t) && !/planned|missed|Upper|Lower/i.test(t)) && /^Mon Oct 12: Rested\./.test(rw.bar[0]), 'and the week bar plans nothing in it: no day reads planned or missed, Monday reads rest week (r54: Upper A, planned, under "Rest Week. Nothing planned.")', rw.bar);
    await back();

    // C3: Plan > New blank lays out rest days as Build my own does; an exercise added to a rest day makes it a training day by name too.
    await log([]);
    await ev(() => { const L = window.__ironlog; L.ui.tab = 'program'; L.render(); L.ACT.rNew(); });
    await page.fill('#modal [data-nb="name"]', 'Blank test'); await page.click('#modal [data-act="rNewSave"]'); await wait(150);
    const c3 = await ev(() => { const L = window.__ironlog; const R = L.state.routines.find(r => r.name === 'Blank test'); return R ? R.days.map(d => d.rest ? 'rest' : 'train') : null; });
    ok(JSON.stringify(c3) === '["train","rest","train","rest","train","rest","rest"]', 'Plan > New blank: three training days with rest days between, as Build my own lays them out (r54: three training days and no rest, 7 sessions a week)', c3);
    await back();
    // In 3.0 Plan gives a rest day an exercise by the exercise's own Move To.
    const toRest = async () => { const m = await ev(() => { const L = window.__ironlog; const R = L.activeRoutine(); const di = R.days.findIndex(d => d.rest), from = R.days.find(d => !d.rest && d.items.length), uid = from.items[0].uid; L.ui.tab = 'program'; L.ui.pages = []; L.ui.bRoutine = R.id; L.ui.dayFocus = from.id; L.ui.openItem = uid; L.render(); return { uid, di }; });
      await page.selectOption(`#view select[data-moveto="${m.uid}"]`, String(m.di)); await wait(150); return m.di; };
    const c3di = await toRest(), c3b = await ev(di => { const d = window.__ironlog.activeRoutine().days[di]; return { rest: d.rest, name: d.name, n: d.items.length }; }, c3di);
    ok(!c3b.rest && c3b.n === 1 && c3b.name === 'Training Day', 'an exercise added to the starter\'s rest day: the day trains, and is named Training day, not Rest (r54 kept "Rest", shown on Today and in the week bar)', c3b);
    await back();

    // C6: muscles at a minimum of 0 with nothing logged are on target on the map, as the coach says.
    const bands0 = await ev(() => JSON.stringify(window.__ironlog.state.settings.bands));
    await log([ses('m1', '2026-09-29', 'bench', [6, 10], [[100 * LB, 8], [100 * LB, 8], [100 * LB, 8]]), ses('m2', '2026-10-06', 'bench', [6, 10], [[100 * LB, 8], [100 * LB, 8], [100 * LB, 8]])]);
    await ev(() => { const L = window.__ironlog; for (const m in L.state.settings.bands) L.state.settings.bands[m] = [0, 40]; L.invalidate(); L.saveNow(); L.ui.tab = 'today'; L.render(); });
    const c6 = await ev(() => { const L = window.__ironlog; const sub = document.querySelector('[data-mkey="map"] .sec-s'); return { map: sub ? sub.textContent : '', coach: L.coach().text }; });
    const c6m = /(\d+) of (\d+) on target/.exec(c6.map);
    ok(c6m && c6m[1] === c6m[2] && /^Every muscle is on target\b/.test(c6.coach), 'every minimum set to 0 and only bench logged: the muscle map says ' + c6.map + ', as the coach says every muscle is at target (r54 counted only the three trained)', c6);
    await ev(b => { const L = window.__ironlog; L.state.settings.bands = JSON.parse(b); L.invalidate(); L.saveNow(); }, bands0);

    // C7 and C8: Finish records what the routine planned a week, and a past week is read by it after the routine changes or goes.
    await log([]);
    await start('bench', 1); await typ(W(0), 100); await typ(R(0), 8); await tick(0); await finish();
    for (let k = 0; k < 3; k++) { const m = await modal(); if (!m) break; if (m.kind === 'confirm') { await page.click('#modal [data-act="mOk"]'); await wait(150); } else { await ev(() => window.__ironlog.ACT.mClose()); break; } }
    const pw = await ev(() => { const L = window.__ironlog; const s = L.state.sessions.find(q => q.date === '2026-10-15'); return s ? s.pw : null; });
    ok(pw === 4, 'a session finished on the four-day starter records that it planned 4 a week (r54 recorded nothing, so a later change rescored its week)', pw);
    await back();
    await ev(async ss => { const L = window.__ironlog; L.state.sessions = ss; L.state.draft = null; L.state = L.normalize(L.state); L.invalidate(); L.saveNow(); }, await onRoutine(mtwf(['2026-09-14', '2026-09-21', '2026-09-28', '2026-10-05']), 4));
    const cons = () => ev(() => { const L = window.__ironlog; L.invalidate(); L.ui.tab = 'dash'; L.render(); document.querySelectorAll('#view details').forEach(x => { x.open = true; }); L.render(); document.querySelectorAll('#view details').forEach(x => { x.open = true; }); const t = document.getElementById('view').innerText.replace(/\s+/g, ' '), m = /Planned workouts, \d+ weeks? (\d+) of (\d+)/.exec(t); return { streak: L.weekStreak().weeks, adh: m ? String(Math.round(100 * m[1] / m[2])) : undefined, of: m && m[2] }; }); // in 3.0 the workouts themselves, in place of their percentage
    const k0 = await cons();
    await toRest();
    const k1 = await cons();
    ok(k0.streak === 4 && k0.adh === '100' && k1.streak === 4 && k1.adh === '100', 'four weeks of four sessions on the four-day starter, then a fifth day added in Plan: still a 4-week streak at 100% adherence (r54 rescored them against 5: ' + JSON.stringify(k1) + ')', { k0, k1 });
    await ev(() => { const L = window.__ironlog; L.ui.tab = 'program'; L.render(); L.ACT.rTemplate(); document.querySelector('#modal [data-act="tplPick"][data-k="ppl6"]').click(); L.ACT.whenAny();
      const old = L.state.routines.find(r => r.id !== L.state.activeRoutineId); L.ui.bRoutine = old.id; L.render(); L.ACT.rDel({ dataset: { id: old.id } }); const okb = document.querySelector('#modal [data-act="mOk"]'); if (okb) okb.click(); });
    const k2 = await cons();
    const gone = await ev(() => window.__ironlog.state.routines.length);
    ok(gone === 1 && k2.streak === 4 && k2.adh === '100' && k2.of === '16', 'then Push / pull / legs made active and the starter deleted: the weeks trained on it still read 4 of 4 (r54 read them against 6: ' + JSON.stringify(k2) + ')', { gone, k2 });
    await back();

    // C9: bests brought in from June, then the app used from Sep 28: the weeks between are not missed.
    await ev(async ss => { const L = window.__ironlog; const junk = [{ id: 'jn1', date: '2026-06-15', dayIdx: 0, dayId: null, dayName: 'Freestyle', routineId: '', free: true, notes: '', ex: [{ exId: 'bench', rr: null, sets: [{ w: 80, r: 6, rir: 1, warm: false, drop: false }] }] }, { id: 'jn2', date: '2026-06-17', dayIdx: 0, dayId: null, dayName: 'Freestyle', routineId: '', free: true, notes: '', ex: [{ exId: 'backSquat', rr: null, sets: [{ w: 110, r: 6, rir: 1, warm: false, drop: false }] }] }];
      L.state.sessions = junk.concat(ss); L.state.draft = null; L.state = L.normalize(L.state); L.invalidate(); L.saveNow(); }, await onRoutine(mtwf(['2026-09-28', '2026-10-05']).concat(['2026-10-12', '2026-10-13'])));
    const c9 = await cons(); const c9c = await ev(() => { const L = window.__ironlog; const a = L.actualAvg4(); return { coach: L.coach().text, missed: a ? a._missed : null }; });
    ok(c9.adh === '100' && c9c.missed === 0 && !/trained in \d+ of the last/.test(c9c.coach), 'two past workouts from June, then eight sessions from Sep 28 on the starter: adherence 100% and no weeks counted as missed (r54: 50%, and "You trained in 2 of the last 4 weeks")', { c9, c9c });
    await back();

    // C10: pull-ups with no weigh-in: the best set is the most reps, and their reps are read as they are.
    const pus = [[7, 6, 6], [8, 7, 7], [9, 8, 8], [9, 8, 8], [10, 9, 8], [10, 9, 9], [11, 10, 9], [12, 10, 10]];
    await log(pus.map((p, i) => ses('pu' + i, new Date(Date.parse('2026-08-20T12:00:00Z') + i * 7 * 864e5).toISOString().slice(0, 10), 'pullup', [6, 10], p.map(r => [0, r]))));
    const pullLine = async kg => { await ev(kg => { const L = window.__ironlog; L.state.bodyweights = kg ? [{ id: 'bw1', date: '2026-08-01', kg, demo: false }] : []; L.state = L.normalize(L.state); L.invalidate(); L.saveNow(); L.ui.tab = 'dash'; L.render(); }, kg);
      // 3.0: the lift's own page. Its number is the best estimate, or the best set where there is none; the trend's words are behind the number's i.
      return ev(() => { const t = window.__ironlog.IDX().exStats.pullup.trend, p = window.__t.lift('pullup'); return { word: t.word, week: t.week, head: p.tip, best: p.stand, all: p.text }; }); };
    const c10 = await pullLine(0);
    ok(c10.word === 'up' && /^BW×12 BW×8 to BW×12 Most reps in a set\b/.test(c10.best) && /^Up over 7 weeks: BW×8 to BW×12\./.test(c10.head) && !/\bweigh([- ]?in)?\b|your bodyweight/i.test(c10.head), 'pull-ups at bodyweight from 7 to 12 reps with no weigh-in: the best set is BW×12, and it reads up by its reps (r54: BW×7, the first)', c10);

    // And weighted: with no weigh-in its loads are the added weight alone, which no line compares, so one is asked for, not required (found while fixing C10).
    await log([0, 1, 2, 3, 4, 5, 6, 7].map(i => ses('wp' + i, new Date(Date.parse('2026-08-20T12:00:00Z') + i * 7 * 864e5).toISOString().slice(0, 10), 'pullup', [6, 10], [0, 1, 2].map(() => [2.5 * i, 8]))));
    const wp0 = await pullLine(0), wp80 = await pullLine(80);
    // 2.5 kg a week on a mean of 88.75 moved is 2.8% a week; the added load alone would have read 29%.
    ok(wp0.word === 'early' && !/\bUp ·|\bUp over\b/.test(wp0.best + ' ' + wp0.head) && / Log your bodyweight to compare sets at different weights\. Add Bodyweight\b/.test(wp0.all) && wp80.word === 'up' && Math.abs(wp80.week - 2.8) < 0.1 && /Up over 7 weeks: BW\+2\.5×8 to BW\+17\.5×8/.test(wp80.head), 'pull-ups from BW to BW+17.5 over seven weeks: with no weigh-in no trend, and one asked for; at an 80 kg weigh-in, up 2.8% a week (r54 read the added load alone: up 40%)', { wp0, wp80 });

    // C11: on the RPE scale, Plan's effort field is RPE.
    await log([]);
    await ev(() => { const L = window.__ironlog; L.state.settings.rirScale = 'rpe'; L.saveNow(); const R = L.activeRoutine(); const it = R.days[0].items[0]; it.rir = 2; L.ui.tab = 'program'; L.ui.bRoutine = R.id; L.ui.dayFocus = R.days[0].id; L.ui.openItem = it.uid; L.ui.setsOpen = { uid: it.uid, more: true }; });
    await openAll();
    const uidc = await ev(() => window.__ironlog.activeRoutine().days[0].items[0].uid);
    const f0 = await ev(u => { const f = document.querySelector(`input[data-it="rir"][data-uid="${u}"]`); return f ? { label: f.closest('label').innerText.trim(), value: f.value } : null; }, uidc);
    if (f0) { await page.fill(`input[data-it="rir"][data-uid="${uidc}"]`, '9'); await page.dispatchEvent(`input[data-it="rir"][data-uid="${uidc}"]`, 'input'); await page.dispatchEvent(`input[data-it="rir"][data-uid="${uidc}"]`, 'change'); await wait(100); }
    const f1 = await ev(() => window.__ironlog.activeRoutine().days[0].items[0].rir);
    ok(f0 && /^Target RPE/.test(f0.label) && f0.value === '8' && f1 === 1, 'on the RPE scale, a plan at 2 in reserve shows Target RPE 8, and typing 9 stores 1 in reserve (r54: Target RIR showing 2, and 9 stored as 9 in reserve, read RPE 1)', { f0, f1 });
    await back();

    // C12: a muscle whose lifts are inside day-to-day noise says so, not "too early".
    await log([[10, 10, 10], [11, 10, 10], [10, 10, 10], [10, 11, 10], [11, 10, 10], [10, 10, 10]].map((p, i) => ses('cu' + i, ['2026-09-07', '2026-09-14', '2026-09-21', '2026-09-28', '2026-10-05', '2026-10-12'][i], 'dbCurl', [8, 12], p.map(r => [12, r]))));
    // Since 2.90 a muscle's strength trend is said in its Week by Week headline (Strength Return on Volume was cut).
    await ev(() => { const L = window.__ironlog; L.ui.tab = 'dash'; L.render(); L.ACT.muscleOpen({ dataset: { m: 'biceps' } }); }); // its own page in 3.0
    const c12 = await ev(() => { const L = window.__ironlog; const s = L.IDX().scores.find(x => x.m === 'biceps'); const t = document.getElementById('view').innerText.replace(/\s+/g, ' ').trim(); L.ui.pages = []; L.render(); return { word: s && s.word, text: t }; });
    ok(c12.word === 'unclear' && /^Back Biceps .*\bDB Curl 12×10, same as\b/i.test(c12.text) && !/Too early|\d of \d+ workouts|\bStrength\b/.test(c12.text), 'curls flat within day-to-day noise for five weeks: biceps\' page says nothing of its strength and shows the curl where it is, never that it waits for more workouts', c12);

    // C13: a range changed in Plan reaches the same lift in a blank session.
    await log([]);
    const c13a = await ev(() => { const L = window.__ironlog; L.ACT.startFree(); if (L.ui.modal) L.ACT.mClose(); L.state.draft.ex.push(L.newBlock('bench', L.planFor('bench'), {})); L.saveNow(); const R = L.activeRoutine(); const di = R.days.findIndex(d => d.items.some(i => i.exId === 'bench')); const it = R.days[di].items.find(i => i.exId === 'bench'); L.ui.tab = 'program'; L.ui.bRoutine = R.id; L.ui.dayFocus = R.days[di].id; L.ui.openItem = it.uid; return { uid: it.uid, was: L.state.draft.ex[0].plan.repMin + '-' + L.state.draft.ex[0].plan.repMax }; });
    await openAll();
    for (const [k, v] of [['repMin', '8'], ['repMax', '12']]) { const sel = `input[data-it="${k}"][data-uid="${c13a.uid}"]`; await page.fill(sel, v); await page.dispatchEvent(sel, 'input'); await page.dispatchEvent(sel, 'change'); await wait(100); }
    const c13 = await ev(() => { const p = window.__ironlog.state.draft.ex[0].plan; return p.repMin + '-' + p.repMax; });
    ok(c13a.was !== '8-12' && c13 === '8-12', 'a blank session with bench added (' + c13a.was + ' from the routine), then the routine\'s bench changed to 8 to 12 in Plan before a set: the session\'s bench is 8 to 12 too (r54 kept ' + c13a.was + ')', { c13a, c13 });
    await back();

    // D9 and D10 at 320 px: section summaries are not cut, and Settings' switches and Plan's day names are 44 px tall.
    await page.setViewportSize({ width: 320, height: 700 });
    const cut = [];
    for (const tab of ['program', 'settings', 'dash', 'today']) {
      await ev(t => { const L = window.__ironlog; L.state.settings.hidden = []; L.ui.tab = t; L.render(); }, tab); await wait(150);
      cut.push(...await ev(t => [...document.querySelectorAll('#view summary .sec-s, #view summary .sec-t')].filter(e => e.offsetParent && e.innerText.trim() && e.scrollWidth > e.clientWidth + 1).map(e => t + ': ' + e.innerText.replace(/\s+/g, ' ')), tab));
    }
    // In 3.0 Plan is its routine's days and Settings are pages of rows: their names are held whole too.
    for (const g of ['', 'you', 'gym', 'workout', 'look', 'data', 'help', 'more', 'plan']) {
      await ev(g => { const L = window.__ironlog; L.ui.pages = []; L.ui.tab = g === 'plan' ? 'program' : 'settings'; L.render(); if (g && g !== 'plan') L.ACT.setOpen({ dataset: { g } }); }, g); await wait(80);
      const names = await ev(() => [...document.querySelectorAll('#view .nav .a > b, #view .nav .a > span, #view .pdh .a > b, #view .wkp h3')].filter(e => e.offsetParent && e.innerText.trim()).map(e => { /* cut off, or run into what stands beside it */ const g = document.createRange(); g.selectNodeContents(e); const r = g.getBoundingClientRect(), nx = (e.closest('.a') || e).nextElementSibling, n = nx && nx.getBoundingClientRect(); return [e.innerText.replace(/\s+/g, ' '), (getComputedStyle(e).overflowX !== 'visible' && e.scrollWidth > e.clientWidth + 1) || r.right > innerWidth || !!(n && n.top < r.bottom && n.bottom > r.top && r.right > n.left + 1)]; }));
      if (names.length < 3) cut.push(`${g || 'settings'}: only ${names.length} names on it`);
      cut.push(...names.filter(x => x[1]).map(x => `${g || 'settings'}: ${x[0]}`));
    }
    ok(cut.length === 0, 'at 320 px no section title or summary is cut (r54 cut Rest Timer and Logging\'s "auto timer" and Weekly Volume\'s "4 under target")', cut);
    await ev(() => { const L = window.__ironlog; L.ui.pages = []; L.ui.tab = 'settings'; L.render(); L.ACT.setOpen({ dataset: { g: 'workout' } }); });
    // A tap on a switch's row turns it: how much of the row's height does, at the switch.
    const rows = await ev(() => [...document.querySelectorAll('#setPage .nav:has(> .swt)')].filter(e => e.offsetParent).map(e => { e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(), w = e.querySelector('.swt'); let n = 0; for (let y = Math.ceil(r.top); y < r.bottom; y++) if (document.elementFromPoint(r.right - 25, y) === w) n++; return n; }));
    await ev(() => { const L = window.__ironlog; L.ui.pages = []; L.ui.tab = 'program'; L.render(); });
    // A day's name is typed in the sheet its Options open.
    await ev(() => { const L = window.__ironlog; const d = L.activeRoutine().days.find(x => !x.rest); L.ACT.renameOpen({ dataset: { of: 'day', id: d.id } }); }); await wait(100);
    const dn = await ev(() => { const f = document.querySelector('#modal input[type="text"], #modal input:not([type])'); return f ? Math.round(f.getBoundingClientRect().height) : 0; }); await ev(() => window.__ironlog.ACT.mClose());
    ok(rows.length >= 4 && rows.every(h => h >= 44) && dn >= 44, 'and Settings\' switch rows are at least 44 px tall (' + rows.join(', ') + '; r54: 20), as Plan\'s day name field is (' + dn + '; r54: 40)', { rows, dn });
    await page.setViewportSize({ width: 390, height: 844 });

    // The first-run pages: the update bar, Build my own and Your training in the picker (D8, D11, D12).
    const firstRun = () => ev(() => { const L = window.__ironlog; L.state.sessions = []; L.state.draft = null; L.state.routines = [L.starterRoutine()]; L.state.activeRoutineId = L.state.routines[0].id; L.state.settings.onboarded = false; delete L.state.settings.profile; L.saveNow(); L.ui.tab = 'today'; L.render(); (document.getElementById('page')||document.documentElement).scrollTo(0, 0); });
    await firstRun();
    await ev(() => window.ironlogUpdateReady()); await wait(100);
    const d8 = await ev(() => { const b = document.getElementById('updbar').getBoundingClientRect(); const pg = document.getElementById('obPage'); return { bar: [Math.round(b.top), Math.round(b.bottom)], page: pg ? Math.round(pg.getBoundingClientRect().top) : null }; });
    ok(d8.bar[0] <= 1 && d8.page != null && d8.page >= d8.bar[1] - 1, 'a new version ready on the first-run page: the bar sits at the top, above the page, not over it (r54: 52 px down, over the wordmark)', d8);
    await page.click('#updbar [data-act="appUpdateLater"]'); await wait(100);
    await ev(() => { const L = window.__ironlog; L.ui.todayDay = 2; });
    await page.click('#obPage [data-act="rNew"]'); await wait(300); await page.click('#modal [data-act="rNewSave"]'); await wait(300);
    const d11 = await ev(() => window.__ironlog.state.routines.map(r => r.name));
    const d11b = await ev(() => { const L = window.__ironlog; return { days: L.ui.tab === 'program' && [...document.querySelectorAll('#dayList .pdh')].map(e => e.getAttribute('aria-expanded')).join(), todayDay: L.ui.todayDay }; });
    ok(JSON.stringify(d11) === '["My Routine"]', 'Build my own on the first run: My routine replaces the untouched starter, as a ready-made pick does (r54 kept both)', d11);
    ok(d11b.days === 'true,false,false' && d11b.todayDay == null, 'and it opens Plan with the days unfolded and no day left picked on Today (a guard: the reviewed r55 lost both to a comment)', d11b);
    await firstRun();
    // In 3.0 a goal is set in Settings, "You", and the first page asks only the days a week.
    await ev(() => { const L = window.__ironlog; L.ACT.setTo({ dataset: { s: 'goal', v: 'strength' } }); L.ui.pages = []; L.ui.tab = 'today'; L.render(); });
    await page.click('#obPage [data-act="obDays"]'); await wait(250);
    await page.click('#obPage [data-act="tplPick"][data-k="full3t"]'); await wait(150); await page.click('#modal [data-act="whenAny"]'); await wait(300);
    const d12 = await ev(() => { const L = window.__ironlog; const R = L.activeRoutine(); const it = R.days.flatMap(d => d.items).find(i => i.exId === 'bench'); return { it: it && [it.repMin, it.repMax, it.rir, it.rest], toast: document.getElementById('toast').innerText }; });
    ok(d12.it && d12.it[0] === 3 && d12.it[1] === 6 && d12.it[3] >= 180 && /^[^.]+ is ready\./.test(d12.toast), 'Your Training set to Strength in the first-run picker, then a routine picked: its bench press is at 3 to 6 reps with 3 minutes\' rest, and the toast says only that the routine is ready (r54 kept 6 to 10, and Settings then offered to apply it; since 2.78.2 the toast no longer says Your Training was applied)', d12);
    await back();

    // Finish's way of saving an exercise is in one place since r55 (savedEx), so a first sign-in can save another device's
    // workout in progress the same way: r54's own line, copied here as r54 has it, and savedEx give the same saved exercise,
    // key order and blank fields included, on 3,000 random exercises (loads blank, typed or negative, reps as text or
    // halves, RIR blank or as text, warm-ups, drops, RIR checks, kept ranges, plans without a range, marks).
    const same = await ev(src => { const L = window.__ironlog; if (!L.savedEx) return { n: 0, bad: ['this build has no savedEx'] }; const r54 = new Function('return (' + src + ')')();
      let seed = 55; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }; const pick = a => a[Math.floor(rnd() * a.length)];
      const ser = x => JSON.stringify(x, (k, v) => (v === undefined ? '__undefined' : v));
      let n = 0; const bad = [];
      for (let i = 0; i < 3000; i++) {
        const b = { exId: pick(['bench', 'pullup', 'plank', 'c_x']), plan: pick([undefined, {}, { repMin: 6, repMax: 10 }, { repMin: '8', repMax: '12' }, { repMin: 0, repMax: 5 }, { repMin: 5 }]),
          sets: Array.from({ length: Math.floor(rnd() * 6) }, () => ({ w: pick([null, 0, 52.5, -20, 100]), r: pick([null, '', 0, 8, '8', 8.5, '10']), rir: pick([null, '', 0, 2, '1.5', undefined]), done: rnd() < 0.7, warm: pick([undefined, false, true]), drop: pick([undefined, false, true]), cal: pick([undefined, null, { at: 9, pred: 2 }]) })) };
        if (rnd() < 0.5) b.keepRR = pick([undefined, null, [6, 10]]); if (rnd() < 0.3) b.light = pick([true, false]); if (rnd() < 0.3) b.inj = pick(['chest', '', null]); if (rnd() < 0.5) b.note = pick(['', 'felt good', undefined]);
        const a = ser(r54(b)), c = ser((({ wu, ...x }) => x)(L.savedEx(b))); n++; if (a !== c && bad.length < 3) bad.push({ a, c });
      }
      return { n, bad }; }, "b=>({exId:b.exId,note:b.note||'',rr:b.keepRR!==undefined?b.keepRR:(b.plan&&+b.plan.repMin>0&&+b.plan.repMax>0?[+b.plan.repMin,+b.plan.repMax]:null),light:b.light?true:undefined,...(b.inj?{inj:b.inj}:{}),sets:b.sets.filter(s=>s.done).map(s=>({w:s.w==null?0:s.w,r:+s.r,rir:s.rir==null||s.rir===''?null:+s.rir,warm:!!s.warm,drop:!!s.drop&&!s.warm,cal:s.cal&&!s.warm?s.cal:undefined}))})");
    ok(same.n === 3000 && same.bad.length === 0, 'Finish saves an exercise exactly as r54 did: r54\'s own line and savedEx agree on 3,000 random exercises, key order and blank fields included', same.bad);

    // From the end-to-end audit of r55: reps typed, then this row's load tapped and typed in. The set is ticked when the load
    // is left, so the grey load is never written into the field being typed in (r54 and the reviewed r55 stored 101050, as 20000 lb).
    await log([]); await ev(() => { const L = window.__ironlog; L.state.settings.unit = 'lb'; L.saveNow(); });
    await start('bench');
    await typ(W(0), 100); await typ(R(0), 8); await tick(0);
    await page.click(R(1)); await page.keyboard.type('7'); await page.click(W(1)); await wait(150); await page.keyboard.type('105'); await wait(100);
    const mid = await row(1);
    await ev(() => document.activeElement.blur()); await wait(300);
    const lw = await row(1);
    ok(!mid.done && near(lw.w, 105 * LB) && lw.r === 7 && lw.done, 'reps typed on set 2, then its load tapped and 105 typed: nothing ticks while the load is typed, and leaving it logs 105 x 7 (r54 stored 101050, read as 20000 lb)', { mid, lw });
    // A ticked set's load changed to one far off asks, as at the tick.
    await page.fill(W(1), '1050'); await page.dispatchEvent(W(1), 'input'); await page.dispatchEvent(W(1), 'change'); await wait(150);
    const q2 = await modal();
    ok(q2 && q2.kind === 'confirm' && q2.buttons.join('|') === 'Log It|Fix It', 'and changed afterwards to 1050, the app asks Log it or Fix it before keeping it (r54 kept it silently)', q2);
    // The second review of r55: after Fix it, the load fixed ticks the set again (the reviewed r55 left it unticked, done count 0),
    // and Log it keeps the set's rest running instead of starting it over (it went from 5 s left back to the full rest).
    await page.click('#modal [data-act="mAlt"]'); await wait(150);
    const focusW = await ev(() => { const a = document.activeElement; return a && a.dataset ? a.dataset.f + ':' + a.dataset.s : null; });
    await typ(W(1), 105); await wait(150);
    const fx = await row(1), fxQ = await modal();
    ok(focusW === 'w:1' && fx.done && near(fx.w, 105 * LB) && fx.r === 7 && !fxQ, 'Fix it, then 105 typed back in: the set is ticked again at 105 x 7, with nothing asked (the reviewed r55 left it unticked)', { focusW, fx, fxQ });
    await ev(() => { const L = window.__ironlog; L.state.settings.timerMode = 'auto'; L.saveNow(); });
    await tick(1); // ticked here on any build, so the next case does not hang on this one
    await ev(() => { window.__ironlog.timer.end = Date.now() + 5000; }); // a rest with 5 s left; starting it over would set it to the full rest
    await typ(W(0), 1000); await wait(150);
    const q3 = await modal(); if (q3) { await page.click('#modal [data-act="mOk"]'); await wait(150); }
    const lg = await row(0), left = await ev(() => Math.round((window.__ironlog.timer.end - Date.now()) / 1000));
    ok(q3 && q3.buttons.join('|') === 'Log It|Fix It' && lg.done && near(lg.w, 1000 * LB) && left <= 5, 'set 1 changed to 1000 with 5 s of rest left, then Log it: logged and ticked at 1000, and the rest still has 5 s left (the reviewed r55 started it over at the full rest)', { q3: q3 && q3.buttons, lg, left });
    await ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.state.draft = null; L.saveNow(); L.render(); });
    // A second tape save on the same day adds to the day's entry, with Undo (r54 replaced the arm and chest with the waist alone).
    await log([]);
    await ev(() => { const L = window.__ironlog; L.state.measurements = []; L.state.settings.hidden = []; L.ui.tab = 'today'; L.ui.folds['today:body'] = true; L.ui.folds['today:tape'] = true; L.saveNow(); L.render(); });
    await page.fill('#ms_arm', '16'); await page.fill('#ms_chest', '44'); await page.click('#view [data-act="addMeas"]'); await wait(200);
    await page.fill('#ms_waist', '33'); await page.click('#view [data-act="addMeas"]'); await wait(200);
    const tp = await ev(() => { const m = window.__ironlog.state.measurements; const t = document.getElementById('toast'); return { n: m.length, keys: m[0] ? ['arm', 'chest', 'waist'].filter(k => m[0][k] > 0) : [], undo: !!(t && t.querySelector('[data-act="undo"]')) }; });
    ok(tp.n === 1 && tp.keys.join() === 'arm,chest,waist' && tp.undo, 'arm and chest saved, then waist saved the same day: one entry with all three, and Undo offered (r54 kept the waist alone)', tp);

    // Pasted notes with a unit written on each line: each line's own unit (the end-to-end audit of r55: 100kg read as 100 lb
    // because an earlier line said 30lb).
    await log([]); await ev(() => { const L = window.__ironlog; L.state.settings.unit = 'lb'; L.saveNow(); });
    await ev(t => window.__ironlog.impStart({ text: t }), 'Sep 20\nCurls 30lb 3x12\n\nSep 22\nRDL 100kg x 8, 100kg x 8'); await wait(300);
    await page.click('#modal [data-act="impGo"]'); await wait(400);
    const mu = await ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); const g = id => { const s = L.state.sessions.find(x => x.ex.some(b => b.exId === id)); return s ? Math.round(s.ex.find(b => b.exId === id).sets[0].w * 10) / 10 : null; }; return { curl: g('dbCurl'), rdl: g('rdl') }; });
    ok(mu.curl === Math.round(30 * LB * 10) / 10 && mu.rdl === 100, 'notes with "Curls 30lb" and then "RDL 100kg": curls saved at 30 lb and the RDL at 100 kg (r54 saved the RDL at 100 lb)', mu);
    // The second review of r55: the unit glued to the x ("100kgx8") and pounds written as # ("225#") are the line's own too.
    await log([]); await ev(() => { const L = window.__ironlog; L.state.settings.unit = 'lb'; L.saveNow(); });
    await ev(t => window.__ironlog.impStart({ text: t }), 'Sep 20\nCurls 30lb 3x12\n\nSep 22\nRDL 100kgx8, 100kgx8'); await wait(300);
    await page.click('#modal [data-act="impGo"]'); await wait(400);
    const glued = await ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); const s = L.state.sessions.find(x => x.ex.some(b => b.exId === 'rdl')); return s ? Math.round(s.ex.find(b => b.exId === 'rdl').sets[0].w * 10) / 10 : null; });
    await log([]); await ev(() => { const L = window.__ironlog; L.state.settings.unit = 'kg'; L.saveNow(); });
    await ev(t => window.__ironlog.impStart({ text: t }), 'Sep 22\nSquat 100kg x 5\nBench 225# x 5'); await wait(300);
    await page.click('#modal [data-act="impGo"]'); await wait(400);
    const hash = await ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); const s = L.state.sessions.find(x => x.ex.some(b => b.exId === 'bench')); return s ? Math.round(s.ex.find(b => b.exId === 'bench').sets[0].w * 10) / 10 : null; });
    ok(glued === 100 && hash === Math.round(225 * LB * 10) / 10, 'notes with "RDL 100kgx8" after a line in lb, and "Bench 225# x 5" after "Squat 100kg x 5": the RDL saved at 100 kg and the bench at 225 lb (the reviewed r55 saved 100 lb and 225 kg)', { glued, hash });

    // A run of 5.2 km in a kg file, imported into a log kept in lb: the preview says it in the log's unit (the audit: "3.23 km").
    await log([]); await ev(() => { const L = window.__ironlog; L.state.settings.unit = 'lb'; L.saveNow(); });
    await ev(t => window.__ironlog.impStart({ text: t }), 'Date;Workout Name;Exercise Name;Set Order;Weight;Weight Unit;Reps;RPE;Distance;Distance Unit;Seconds;Notes;Workout Notes;Workout Duration\n2026-09-03 18:10:00;"Pull";"Deadlift (Barbell)";1;140;kg;5;;;;0;"";"";1h 2m\n2026-09-03 18:10:00;"Pull";"Running (Outdoor)";1;0;kg;0;;5,2;km;1800;"";"";1h 2m'); await wait(300);
    const dist = await ev(() => { const L = window.__ironlog; const t = (/Cardio: [^\n]*/.exec(document.getElementById('modal').innerText) || [''])[0]; L.ACT.mClose(); return t; });
    ok(/3\.23\smi/.test(dist) && !/3\.23\skm/.test(dist), 'a 5.2 km run in a kg file, previewed in a log kept in lb: "3.23 mi" (r54 said 3.23 km): ' + dist, dist);

    // D14: the Guide says when an import makes the routine.
    const gd14 = await ev(() => { const L = window.__ironlog; L.ACT.guideOpen({ dataset: { g: 'data' } }); const t = document.getElementById('modal').innerText.replace(/\s+/g, ' '); L.ACT.mClose(); return t; });
    ok(/an import whose workouts repeat, most of them twice or more in its last 8 weeks, also makes your routine; otherwise you pick the closest ready-made one\./.test(gd14), 'the Guide says an import makes the routine only when its workouts repeat (r54 said every first-run import did; one session does not)', gd14.slice(0, 200));
    await back();
  }

  if (P.errors.length) ok(false, 'no page errors', P.errors);
  await P.browser.close();
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})();
