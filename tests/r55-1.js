// r55.1: the decisions V placed on 2026-10-19 and 20 and the older findings of
// r55's end-to-end audit and second review (PENDING 325, 327 and 328), each
// reproduced on r55 with the real buttons before it was fixed. Each case fails
// on r55 (`node tests/r55-1.js baselines/r55.html`) unless it says it guards
// what r55 already did:
//   - a 0 ticked at a weight well under the session's working load asks, Log
//     it as missed or Fix it (325 a), and at or near it is logged as missed at
//     once (a guard);
//   - a change of units is never a PR: 100 kg x 8, units to lb, then 220.5 x 8
//     typed as its conversion (the Last column shows the kg as typed since 2.65), is the same load (327 b);
//   - a lift trained in two rep ranges, back after a break, restarts each
//     range on its own first session back: the heavy day after an eased light
//     day is eased too (327 d), and a lift in one range is as before (a guard);
//   - Undo after Make it lighter puts the exercises back as they were, at once
//     and after a set logged on one of them (327 e);
//   - imports keep Strong's workout notes and durations, and Hevy's
//     descriptions, durations and supersets, the supersets in the routine a
//     first-run import makes (V 2026-10-19);
//   - Your gym's plates on a barbell lift logged off them: the next load, the
//     lighter day and the warm-ups are loads the bar and the plates on hand
//     make, in lb and kg (327 c); with Your gym not set, as before (a guard);
//   - Type or dictate sets asks before a set far off, as a tick does, the sets
//     in range filled and ticked (327 a), and fills sets in range as before (a
//     guard);
//   - from the stack's review (PENDING 333, F7): Your gym in one unit and the
//     app in the other, a load typed as shown is the load the plates make, so
//     its repeat, lighter day, step up and heavier load are as for that load;
//     this one fails on r55.1 (`baselines/r55-1.html` once it is kept), not r55.
const { open, wkOp } = require('./h');
const fails = []; const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('ok  ', m); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const FILE = process.argv[2] || 'index.html';
const LB = 0.45359237;
const ses = (id, date, exId, rr, sets, extra) => Object.assign({ id, date, dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', free: true, notes: '', ex: [{ exId, rr, sets: sets.map(([w, r, rir]) => ({ w, r, rir: rir === undefined ? 1 : rir, warm: false, drop: false })) }] }, extra || {});

(async () => {
  const P = await open(FILE, { clock: '2026-10-15T10:00:00', realStarter: true });
  const { page } = P; const ev = (f, a) => page.evaluate(f, a);
  await ev(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.state.settings.unit = 'kg'; L.saveNow(); localStorage.setItem('ironlog.v1.tipWake', '1'); L.render(); });
  const log = sessions => ev(sessions => { const L = window.__ironlog; const s = L.state; s.sessions = sessions; s.draft = null; s.deloadWeek = null; s.injuries = []; L.state = L.normalize(s); L.invalidate(); L.saveNow(); L.render(); }, sessions);
  const modal = () => ev(() => { const m = window.__ironlog.ui.modal; const el = document.querySelector('#modal .sheet'); return m ? { kind: m.kind, title: m.title || '', text: el ? el.innerText : '', buttons: el ? [...el.querySelectorAll('button')].map(b => b.innerText.trim()) : [] } : null; });
  const toastText = () => ev(() => { const el = document.getElementById('toast'); return el && !el.hidden ? el.innerText : ''; });
  const typ = async (sel, v) => { await page.fill(sel, String(v)); await page.dispatchEvent(sel, 'input'); await page.dispatchEvent(sel, 'change'); await wait(60); };
  const W = (b, s) => `.sg input[data-f="w"][data-b="${b}"][data-s="${s}"]`, R = (b, s) => `.sg input[data-f="r"][data-b="${b}"][data-s="${s}"]`;
  const startDay = async di => { await ev(di => { const L = window.__ironlog; L.state.draft = null; L.ui.pages = []; L.ui.tab = 'today'; L.ui.todayDay = di; L.render(); }, di); await page.click('.hero [data-act="startSession"]:not([data-light])'); await wait(200); await ev(() => { window.__ironlog.state.draft._rampAsked = true; }); };
  // In 3.0 each group of Settings is a page of its own, opened from the list.
  const setPage = async g => { await ev(g => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.ui.pages = []; L.ui.tab = 'settings'; L.render(); L.ACT.setOpen({ dataset: { g } }); }, g); await wait(200); };
  // Answers every question Finish asks until the recap shows; the recap's text. Complete Workout's sheet, which 3.0 shows first
  // where something is left, is answered with its own button.
  const finishRecap = async () => { await ev(() => window.__ironlog.ACT.finish()); await wait(200); for (let k = 0; k < 5; k++) { const m = await modal(); if (!m) return ''; if (m.kind === 'recap') return m.text; if (m.kind === 'finish') await page.click('#modal [data-act="finSave"], #modal [data-act="finDone"]'); else await ev(() => window.__ironlog.ACT.mOk()); await wait(200); } return ''; };

  // ---- 327 b: a change of units is never a PR. Bench 100 kg x 8 x 4 twice, units set to lb in Settings, then the same load
  // typed as its conversion, 220.5 lb (100.017 kg), the Last column showing 100 kg as typed (2.65, P-38; it showed 220.5
  // before). r55 announced a Weight PR and saved one, made of the rounding.
  {
    await log([ses('u1', '2026-10-01', 'bench', [6, 10], Array(4).fill([100, 8])), ses('u2', '2026-10-08', 'bench', [6, 10], Array(4).fill([100, 8]))]);
    await setPage('gym'); await page.click('#setPage [data-act="setTo"][data-s="unit"][data-v="lb"]'); await wait(150);
    await startDay(0);
    await ev(() => { const L = window.__ironlog; const d = L.state.draft; d.ex = d.ex.filter(b => b.exId === 'bench'); L.saveNow(); L.render(); });
    const shown = await ev(() => String(window.__ironlog.state.draft.ex[0].last || ''));
    const tgtWas = await ev(() => { const b = window.__ironlog.state.draft.ex[0]; return { target: b.target, tgt: b.tgt }; });
    const toasts = [];
    for (let s = 0; s < 4; s++) { await typ(W(0, s), '220.5'); await typ(R(0, s), 8); if (!(await ev(s => window.__ironlog.state.draft.ex[0].sets[s].done, s))) await page.click(`[data-act="sDone"][data-b="0"][data-s="${s}"]`); await wait(150); if ((await modal()) && (await modal()).kind === 'confirm') { await ev(() => window.__ironlog.ACT.mOk()); await wait(100); } toasts.push(await toastText()); }
    const recap = await finishRecap();
    const after = await ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); return L.IDX().prs.filter(p => p.date === '2026-10-15').map(p => p.type + ' ' + p.w + 'x' + p.r); });
    ok(/100\skg×8/.test(shown) && !/220\.5/.test(shown) && !toasts.some(t => /PR/.test(t)) && !/Weight PR|Rep PR|NEW PR/i.test(recap) && !/targets? beaten/i.test(recap) && after.length === 0, '100 kg x 8 last time, units changed to lb, the Last line saying 100 kg as typed, and 220.5 x 8, its conversion, typed: no PR toast, none in the recap or the PR list, and the target not read as beaten by load (r55 counted a Weight PR, and a beaten target, made of rounding)', { shown, toasts: toasts.filter(t => /PR/.test(t)), recap, after });
    await ev(() => { const L = window.__ironlog; L.state.settings.unit = 'kg'; L.saveNow(); });
    // A guard: a step past the old load is still a PR once past what the old load meant.
    await log([ses('u1', '2026-10-01', 'bench', [6, 10], Array(4).fill([100, 8])), ses('u2', '2026-10-08', 'bench', [6, 10], Array(4).fill([100, 8])), ses('u3', '2026-10-15', 'bench', [6, 10], [[225 * LB, 8], [225 * LB, 8]])]);
    const step = await ev(() => window.__ironlog.IDX().prs.filter(p => p.date === '2026-10-15').length);
    ok(step > 0, 'a guard: 225 lb x 8 after 100 kg x 8 is a PR', { step });
  }

  // ---- 327 d: a lift in two rep ranges, back after six weeks off. Day A bench 5 x 3-5, Day B bench 4 x 8-12, to Jul 17; back on
  // Aug 24 with Day B, eased; then Day A on Aug 26. r55 asked Day A for the full 85 kg and more reps than before the break.
  {
    const Q = await open(FILE, { clock: '2026-08-26T10:00:00', realStarter: true, browser: P.browser });
    const qe = (f, a) => Q.page.evaluate(f, a);
    await qe(() => {
      const L = window.__ironlog; const s = L.state; s.settings.onboarded = true; s.settings.unit = 'kg';
      const it = (uid, exId, sets, lo, hi, rir) => ({ uid, exId, sets, repMin: lo, repMax: hi, rir, rest: 150, inc: 2.5, ss: null });
      s.routines = [{ id: 'ab', name: 'AB', schedule: 'cycle', days: [{ id: 'dA', name: 'Day A', rest: false, items: [it('a1', 'bench', 5, 3, 5, 2)] }, { id: 'r1', name: 'Rest', rest: true, items: [] }, { id: 'dB', name: 'Day B', rest: false, items: [it('b1', 'bench', 4, 8, 12, 1)] }, { id: 'r2', name: 'Rest', rest: true, items: [] }] }];
      s.activeRoutineId = 'ab'; L.state = L.normalize(s); L.saveNow();
    });
    const day = (id, date, di, rr, sets) => ({ ...ses(id, date, 'bench', rr, sets), dayIdx: di, dayId: di === 0 ? 'dA' : 'dB', dayName: di === 0 ? 'Day A' : 'Day B', routineId: 'ab', free: undefined });
    const hist = [];
    ['2026-06-29', '2026-07-03', '2026-07-08', '2026-07-13', '2026-07-17'].forEach((d, i) => hist.push(day('h' + i, d, 0, [3, 5], [[85, 6], [85, 6], [85, 5], [85, 5], [85, 4]])));
    ['2026-07-01', '2026-07-06', '2026-07-10', '2026-07-15'].forEach((d, i) => hist.push(day('l' + i, d, 2, [8, 12], [[75, 12], [75, 11], [75, 11], [75, 10]])));
    const plan = { sets: 5, repMin: 3, repMax: 5, rir: 2, rest: 150, inc: 2.5 }, lightPlan = { sets: 4, repMin: 8, repMax: 12, rir: 1, rest: 150, inc: 2.5 };
    const read = (sessions, p) => qe(([sessions, p]) => { const L = window.__ironlog; const s = L.state; s.sessions = sessions; s.draft = null; L.state = L.normalize(s); L.invalidate(); const g = L.suggest('bench', p, {}); return { w: g.w, text: g.text, target: g.target }; }, [sessions, p]);
    const lightBack = await read(hist.slice().sort((a, b) => (a.date < b.date ? -1 : 1)), lightPlan);
    const backDay = day('b1', '2026-08-24', 2, [8, 12], [[lightBack.w, 12], [lightBack.w, 12], [lightBack.w, 11], [lightBack.w, 11]]);
    const heavy = await read([...hist, backDay].sort((a, b) => (a.date < b.date ? -1 : 1)), plan);
    ok(lightBack.w < 75 && heavy.w < 85 && heavy.w >= 85 * 0.85 && /Back after/.test(heavy.text), 'bench in 3-5 and 8-12, six weeks off, the 8-12 day back eased: the 3-5 day\'s first session back is eased too, under its 85 kg before the break, and says why (r55 asked for 85 kg and more reps)', { lightBack, heavy });
    // Seven weeks off (past the 42-day window a range is read in use by): the 8-12 day back first, then the 3-5 day.
    const shifted = d => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() - 12); return t.toISOString().slice(0, 10); };
    const hist7 = hist.map(x => ({ ...x, date: shifted(x.date) }));
    const light7 = await read(hist7.slice().sort((a, b) => (a.date < b.date ? -1 : 1)), lightPlan);
    const heavy7 = await read([...hist7, day('b1', '2026-08-24', 2, [8, 12], [[light7.w, 12], [light7.w, 12], [light7.w, 11], [light7.w, 11]])].sort((a, b) => (a.date < b.date ? -1 : 1)), plan);
    ok(heavy7.w < 85 && heavy7.w >= 85 * 0.85 && /Back after/.test(heavy7.text), 'the same after seven weeks off: the 3-5 day\'s first session back is eased from its own 85 kg, not read from the light day (the first fix lost it past 42 days, the spec review)', { light7: light7.w, heavy7 });
    // A guard: a lift in one range only, back after the same break, is eased exactly as r55 eased it.
    const one = await read(hist.filter(x => x.dayIdx === 0), plan);
    ok(one.w < 85 && /Back after/.test(one.text), 'a guard: the same lift in one range, back after six weeks, is eased', one);
    await Q.ctx.close();
  }

  // ---- 327 e: Undo after Make it lighter. r55 said "Undone" and left the halved sets, lighter loads and lighter mark.
  {
    await ev(() => { const L = window.__ironlog; const s = L.state; s.sessions = []; s.draft = null; L.makeDemo(); for (const k of ['sessions', 'bodyweights', 'measurements']) for (const x of s[k]) delete x.demo; s.settings.autoDone = false; L.invalidate(); L.saveNow(); });
    const sig = () => ev(() => { const d = window.__ironlog.state.draft; return d.ex.map(b => `${b.exId}${b.light ? '(L)' : ''}:${b.sw}:${b.sets.length}`).join(' '); });
    const logSet = async (b, s, w, r) => { if (w != null) await typ(W(b, s), w); await typ(R(b, s), r); await page.click(`[data-act="sDone"][data-b="${b}"][data-s="${s}"]`); await wait(150); const m = await modal(); if (m && m.kind === 'confirm') { await ev(() => window.__ironlog.ACT.mOk()); await wait(100); } };
    const lighten = async () => {
      // The check-in is a sheet behind its button since r69 (a fold at the top of the session until then); in 3.0 it stays open until Done (tests/workout-menu.js).
      if (!(await page.$('[data-act="makeLight"]'))) { await wkOp(page, 'chkOpen'); const ks = await ev(() => [...new Set([...document.querySelectorAll('#modal [data-act="chk"]')].map(b => b.dataset.k))]); for (const k of ks) { await page.click(`#modal [data-act="chk"][data-k="${k}"][data-v="1"]`); await wait(80); } await page.click('#modal .btn.primary[data-act="mClose"]'); await wait(200); }
      await page.click('[data-act="makeLight"]'); await wait(200);
    };
    await startDay(0); await logSet(0, 0, 60, 8);
    const a0 = await sig(); await lighten(); const a1 = await sig();
    await page.click('#toast [data-act="undo"]'); await wait(250);
    const a2 = await sig();
    ok(a1 !== a0 && a2 === a0, 'Make It Lighter, then Undo at once: every exercise is back as it was, sets, loads and mark (r55 left them lighter)', { a0, a1, a2 });
    await startDay(0); await logSet(0, 0, 60, 8);
    const b0 = await sig(); await lighten(); await logSet(1, 0, null, 8);
    const b1 = await ev(() => window.__ironlog.state.draft.ex[1].sets[0].done);
    await setPage('data'); await page.click('#setPage [data-act="undo"]'); await wait(250);
    await ev(() => { const L = window.__ironlog; L.ui.pages = []; L.ui.tab = 'today'; L.render(); });
    const b2 = await sig(), kept = await ev(() => window.__ironlog.state.draft.ex[1].sets[0].done);
    const rest = s => s.split(' ').filter((_, i) => i !== 1).join(' ');
    ok(b1 && rest(b2) === rest(b0) && kept, 'Make It Lighter, a set logged on a lightened exercise, then Undo from Settings: the others are back as they were and that exercise keeps the set logged since (r55 left all of them lighter)', { b0, b2, kept });
    // The same after a reload between Make it lighter and Undo (a reload normalizes the session in progress; the spec review).
    await startDay(0); await logSet(0, 0, 60, 8);
    const c0 = await sig(); await lighten(); await wait(900); // Undo's history is saved 400 ms after an action
    await page.reload(); await page.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.chart); await wait(800);
    const afterReload = await ev(() => { const L = window.__ironlog; return { undo: L.undoStack ? L.undoStack.length : null, draft: !!L.state.draft, modal: L.ui.modal && L.ui.modal.kind }; });
    await ev(() => window.__ironlog.ACT.undo()); await wait(300);
    await ev(() => { const L = window.__ironlog; L.ui.pages = []; L.ui.tab = 'today'; L.render(); });
    const c2 = await sig();
    ok(afterReload.undo > 0 && afterReload.draft && c2 === c0, 'a guard: Make It Lighter, the app reopened, then Undo: every exercise is back as it was (r55 did this; a fix comparing the raw copies would not, the spec review)', { afterReload, c0, c2 });
    await ev(() => { const L = window.__ironlog; L.state.draft = null; L.saveNow(); L.render(); });
  }

  // ---- 327 a: Type or dictate sets asks before a set far off, as a tick does. Bench 100 x 8 x 4 before; "1000x8, 100x8, 100x8"
  // typed in the sheet. r55 filled and ticked all three, and Finish saved a 1000 x 8 Weight PR (best estimate 1285.5 kg).
  {
    const quick = async txt => {
      await log([ses('q1', '2026-10-01', 'bench', [6, 10], Array(4).fill([100, 8])), ses('q2', '2026-10-08', 'bench', [6, 10], Array(4).fill([100, 8]))]);
      await startDay(0);
      await ev(() => { const L = window.__ironlog; const d = L.state.draft; d.ex = d.ex.filter(b => b.exId === 'bench'); L.saveNow(); L.render(); });
      await page.click('[data-act="bMenu"][data-b="0"]'); await wait(120);
      await page.click('#modal [data-act="bMenuDo"][data-op="bQuick"]'); await wait(150);
      await page.fill('#qTxt', txt); await page.click('#modal [data-act="qFill"]'); await wait(200);
      return { m: await modal(), sets: await ev(() => window.__ironlog.state.draft.ex[0].sets.map(x => `${x.w}x${x.r}${x.done ? '*' : ''}`).join(' ')) };
    };
    const a = await quick('1000x8, 100x8, 100x8');
    ok(a.m && a.m.kind === 'confirm' && a.m.buttons.join('|') === 'Log It|Fix It' && /^1000x8 100x8\* 100x8\*/.test(a.sets), 'Type or Dictate Sets with "1000x8, 100x8, 100x8": the two sets in range are filled and ticked, and 1000 x 8 waits for Log it or Fix it (r55 ticked all three)', a);
    if (a.m) { await page.click('#modal [data-act="mAlt"]'); await wait(150); }
    const fixW = await ev(() => { const a = document.activeElement; return a && a.dataset ? a.dataset.f + ':' + a.dataset.s : null; });
    await typ(W(0, 0), 100); await page.click('[data-act="sDone"][data-b="0"][data-s="0"]'); await wait(150);
    const rc = await finishRecap();
    const saved = await ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); const s = L.state.sessions.find(x => x.date === '2026-10-15'); return s ? s.ex[0].sets.map(x => x.w + 'x' + x.r).join(' ') : null; });
    ok(fixW === 'w:0' && saved === '100x8 100x8 100x8' && !/Weight PR|Rep PR/.test(rc), 'Fix it goes to that set\'s load; fixed to 100 and ticked, the session saves 100 x 8 three times, no PR (r55 saved 1000 x 8 as a Weight PR)', { fixW, saved });
    const b = await quick('100x80, 8, 8');
    ok(b.m && b.m.kind === 'confirm' && /80 reps/.test(b.m.text) && /^100x80 100x8\* 100x8\*/.test(b.sets), 'and with "100x80, 8, 8": 100 x 80 waits for the question, the reps far past the range (r55 saved a Rep PR of 100 x 80)', b);
    await ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.state.draft = null; L.saveNow(); L.render(); });
    // A guard: sets in range fill and tick at once, with the toast, as before.
    const c = await quick('100x8, 100x8');
    ok(!c.m && /^100x8\* 100x8\*/.test(c.sets) && /2 sets filled and marked done/.test(await toastText()), 'a guard: "100x8, 100x8" fills and ticks both at once, and says so', c);
    await ev(() => { const L = window.__ironlog; L.state.draft = null; L.saveNow(); L.render(); });
  }

  // ---- 325 a (V 2026-10-19): a 0 ticked at a light weight asks first, Log it as missed or Fix it; at or near the working load a 0
  // is logged as missed at once, as in r55. Bench 100 x 8 x 4 before, so the session's working load is 100 kg.
  {
    await log([ses('z1', '2026-10-01', 'bench', [6, 10], Array(4).fill([100, 8])), ses('z2', '2026-10-08', 'bench', [6, 10], Array(4).fill([100, 8]))]);
    await ev(() => { const L = window.__ironlog; L.state.settings.autoDone = false; L.saveNow(); });
    await startDay(0);
    await ev(() => { const L = window.__ironlog; const d = L.state.draft; d.ex = d.ex.filter(b => b.exId === 'bench'); L.saveNow(); L.render(); });
    const sw = await ev(() => window.__ironlog.state.draft.ex[0].sw);
    await typ(W(0, 0), 60); await typ(R(0, 0), 0); await page.click('[data-act="sDone"][data-b="0"][data-s="0"]'); await wait(150);
    const q = await modal(), q0 = await ev(() => window.__ironlog.state.draft.ex[0].sets[0].done);
    ok(sw === 100 && q && q.kind === 'confirm' && q.buttons.join('|') === 'Log It as Missed|Fix It' && !q0, '60 kg x 0 ticked with a 100 kg working load: it asks Log it as missed or Fix it, the set waiting unticked (r55 logged it as missed at once)', { sw, q, q0 });
    if (q) { await page.click('#modal [data-act="mAlt"]'); await wait(150); }
    const fixR = await ev(() => { const a = document.activeElement; return a && a.dataset ? a.dataset.f + ':' + a.dataset.s : null; });
    await typ(R(0, 0), 8); await page.click('[data-act="sDone"][data-b="0"][data-s="0"]'); await wait(150);
    const fixed = await ev(() => { const x = window.__ironlog.state.draft.ex[0].sets[0]; return x.w + 'x' + x.r + (x.done ? '*' : ''); });
    ok(fixR === 'r:0' && fixed === '60x8*', 'Fix it goes to the reps; 8 typed and ticked logs 60 x 8', { fixR, fixed });
    await typ(W(0, 1), 60); await typ(R(0, 1), 0); await page.click('[data-act="sDone"][data-b="0"][data-s="1"]'); await wait(150);
    if (await modal()) { await page.click('#modal [data-act="mOk"]'); await wait(150); }
    const logged = await ev(() => { const x = window.__ironlog.state.draft.ex[0].sets[1]; return x.w + 'x' + x.r + (x.done ? '*' : ''); });
    ok(logged === '60x0*', 'and Log it as missed logs 60 x 0 as a missed set', { logged });
    // Guards: at the working load, and within a tenth of it, a 0 is logged as missed at once, as r55 did.
    await typ(W(0, 2), 100); await typ(R(0, 2), 0); await page.click('[data-act="sDone"][data-b="0"][data-s="2"]'); await wait(150);
    const g1 = { m: await modal(), done: await ev(() => window.__ironlog.state.draft.ex[0].sets[2].done), t: await toastText() };
    await typ(W(0, 3), 92.5); await typ(R(0, 3), 0); await page.click('[data-act="sDone"][data-b="0"][data-s="3"]'); await wait(150);
    const g2 = { m: await modal(), done: await ev(() => window.__ironlog.state.draft.ex[0].sets[3].done) };
    ok(!g1.m && g1.done && /missed/i.test(g1.t) && !g2.m && g2.done, 'a guard: 100 x 0 and 92.5 x 0 are logged as missed at once, nothing asked', { g1, g2 });
    // A ticked set at a light weight whose reps are then changed to 0 asks too (the spec review: it was logged at once).
    // Since 2.93 a light 0 logged as missed once on the exercise is not asked about again in that workout (item 28,
    // tests/session.js L-59), so 60 x 0 above is made 60 x 8 first: this workout then has none, as the check needs.
    await ev(() => { const L = window.__ironlog; L.act(() => { L.state.draft.ex[0].sets[1].r = 8; }, { inProgress: true }); L.state.draft.ex[0].sets.push({ w: null, r: null, rir: null, warm: false, drop: false, done: false }); L.saveNow(); L.render(); });
    await typ(W(0, 4), 60); await typ(R(0, 4), 8); await page.click('[data-act="sDone"][data-b="0"][data-s="4"]'); await wait(150);
    await typ(R(0, 4), 0); await wait(150);
    const e1 = { m: await modal(), done: await ev(() => window.__ironlog.state.draft.ex[0].sets[4].done) };
    ok(e1.m && e1.m.buttons.join('|') === 'Log It as Missed|Fix It' && !e1.done, 'a ticked 60 x 8 changed to 60 x 0: it asks Log it as missed or Fix it', e1);
    await ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); });
    // Finish's Mark them done and save asks about it too, rather than saving it as missed.
    await ev(() => window.__ironlog.ACT.finish()); await wait(200);
    const f1 = await modal(); if (f1 && f1.kind === 'finish' && /1 set filled in but not marked done/.test(f1.text)) { await page.click('#modal [data-act="finSave"]'); await wait(200); }
    const f2 = await modal();
    ok(f2 && f2.buttons.join('|') === 'Log It as Missed|Fix It', 'and at Finish, Mark it done and save asks the same before saving it', { f1: f1 && f1.text.slice(0, 80), f2 });
    await ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.state.draft = null; L.saveNow(); L.render(); });
    // A guard: pull-ups at bodyweight, then a 0 at bodyweight, is at the working load and is logged as missed at once.
    await log([ses('p1', '2026-10-01', 'pullup', [6, 10], Array(3).fill([0, 8])), ses('p2', '2026-10-08', 'pullup', [6, 10], Array(3).fill([0, 8]))]);
    await ev(() => { const L = window.__ironlog; L.state.bodyweights = [{ id: 'bw1', date: '2026-10-10', kg: 80, demo: false }]; L.invalidate(); L.saveNow(); });
    await startDay(0);
    await ev(() => { const L = window.__ironlog; const d = L.state.draft; d.ex = [L.newBlock('pullup', L.planFor('pullup'), {})]; L.saveNow(); L.render(); });
    await typ(R(0, 0), 0); await page.click('[data-act="sDone"][data-b="0"][data-s="0"]'); await wait(150);
    const bw0 = { m: await modal(), done: await ev(() => window.__ironlog.state.draft.ex[0].sets[0].done) };
    ok(!bw0.m && bw0.done, 'a guard: a pull-up at bodyweight with 0 reps, after bodyweight sets, is logged as missed at once', bw0);
    await ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.state.draft = null; L.saveNow(); L.render(); });
  }

  // ---- V 2026-10-19: imports keep Strong's workout notes and durations, and Hevy's descriptions, durations and supersets. r55
  // read none of them from those files (only from the app's own).
  {
    const STRONG = 'Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE\n'
      + '2026-09-10 18:02:11,"Push",1h 5m,"Bench Press (Barbell)",1,185,8,0,0,"","Felt strong",8\n'
      + '2026-09-10 18:02:11,"Push",1h 5m,"Bench Press (Barbell)",2,185,7,0,0,"","Felt strong",9\n'
      + '2026-09-12 07:30:00,"Legs",50m,"Squat (Barbell)",1,225,5,0,0,"","",\n';
    const hevyRow = (date, end, ex, ss, i, w, r) => `"Upper A","${date}","${end}","Short on Time","${ex}",${ss},"",${i},"normal",${w},${r},,,`;
    const HEVY = '"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"\n'
      + ['14 Sep 2026, 17:29', '17 Sep 2026, 17:30'].flatMap(d => { const end = d.replace(/17:\d\d/, '18:40'); return [hevyRow(d, end, 'Bench Press (Barbell)', 0, 0, 80, 8), hevyRow(d, end, 'Bench Press (Barbell)', 0, 1, 80, 8), hevyRow(d, end, 'Bent Over Row (Barbell)', 0, 0, 70, 10), hevyRow(d, end, 'Bent Over Row (Barbell)', 0, 1, 70, 10), hevyRow(d, end, 'Bicep Curl (Dumbbell)', '', 0, 14, 12)]; }).join('\n') + '\n';
    const fresh = async (csv, clock) => {
      const Q = await open(FILE, { clock, realStarter: true, browser: P.browser }); const qe = (f, a) => Q.page.evaluate(f, a);
      await qe(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.state.settings.unit = 'lb'; L.saveNow(); });
      await qe(csv => window.__ironlog.impStart({ text: csv }), csv); await new Promise(r => setTimeout(r, 300));
      await qe(() => window.__ironlog.ACT.impGo()); await new Promise(r => setTimeout(r, 300));
      const out = await qe(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); const S = L.state; const R = L.activeRoutine(); return { s: S.sessions.map(x => `${x.dayName}|${x.notes}|${x.durMin}`).sort(), days: R ? R.days.filter(d => !d.rest).map(d => d.name + ':' + d.items.map(i => i.exId + (i.ss ? '@' + i.ss : '')).join(',')) : [] }; });
      await Q.ctx.close(); return out;
    };
    const st = await fresh(STRONG, '2026-09-28T07:00:00');
    ok(st.s.join() === 'Legs||50,Push|Felt strong|65', 'a Strong file: the workout\'s note and its duration (1h 5m, 50m) are kept with each session (r55 kept neither)', st.s);
    const hand = await fresh('Date,Exercise,Weight,Reps,Duration\n2026-09-10,Plank,0,1,1 min\n2026-09-10,Bench,100,8,\n', '2026-09-28T07:00:00');
    ok(hand.s.length === 1 && /\|null$/.test(hand.s[0]), 'a guard: a hand-made sheet\'s Duration column (a set\'s, "1 min") is not read as the session\'s minutes', hand.s);
    const hv = await fresh(HEVY, '2026-09-28T07:00:00');
    const day = hv.days.find(d => d.startsWith('Upper A:')) || '';
    const grp = id => ((day.split(':')[1] || '').split(',').find(x => x.startsWith(id)) || '').split('@')[1] || null;
    ok(hv.s.length === 2 && hv.s.every(x => x === 'Upper A|Short on Time|71' || x === 'Upper A|Short on Time|70') && grp('bench') && grp('bench') === grp('bbRow') && !grp('dbCurl'), 'a Hevy file on a first run: each session keeps its description and minutes (17:29 to 18:40), and the routine made from it has bench and rows in one superset, curls alone (r55 kept none of it)', { s: hv.s, day });
  }

  // ---- 327 c: Your gym's plates on a barbell lift logged off them. Bench at 230 lb, then the 2.5 lb plates turned off in Your
  // gym (a 45 lb bar and 5 lb plates make 45 + 10n). r55 suggested 240, 230 or 200, a lighter day of 200 or 180, and warm-ups
  // of 90, 140, 130, 80 and 120, none of them loadable.
  {
    const onLb = lb => { const k = (lb - 45) / 10; return Math.abs(k - Math.round(k)) < 1e-3 && lb >= 45 - 1e-6; };
    const onKg = kg => { const k = (kg - 20) / 5; return Math.abs(k - Math.round(k)) < 1e-3 && kg >= 20 - 1e-6; };
    const readBench = async (unit, plate) => {
      await ev(() => { const L = window.__ironlog; delete L.state.settings.gym; L.state.settings.barKg = undefined; L.saveNow(); }); await setPage('gym');
      await page.click(`#setPage [data-act="gymPlate"][data-v="${plate}"]`); await wait(120);
      await startDay(0);
      const k = unit === 'lb' ? 1 / LB : 1;
      const b = await ev(() => { const L = window.__ironlog; const d = L.state.draft; const bi = d.ex.findIndex(x => x.exId === 'bench'); L.ACT.wAdd({ dataset: { b: String(bi) } }); L.ACT.wAdd({ dataset: { b: String(bi) } }); const b = d.ex[bi]; return { sw: b.sw, warm: b.sets.filter(x => x.warm).map(x => x.w), text: b.text || b.target }; });
      await ev(() => { const L = window.__ironlog; L.state.draft = null; L.saveNow(); L.render(); });
      const light = await ev(() => { const L = window.__ironlog; const g = L.suggest('bench', L.planFor('bench'), { light: true }); return g.w; });
      return { sw: b.sw * k, warm: b.warm.map(w => w * k), light: light * k };
    };
    await ev(() => { const L = window.__ironlog; L.state.settings.unit = 'lb'; L.saveNow(); });
    const lbs = [];
    for (const reps of [10, 8, 4]) {
      await log([ses('g1', '2026-10-01', 'bench', [6, 10], Array(4).fill([230 * LB, reps])), ses('g2', '2026-10-08', 'bench', [6, 10], Array(4).fill([230 * LB, reps]))]);
      lbs.push({ reps, ...(await readBench('lb', 2.5)) });
    }
    const allLb = lbs.every(x => onLb(x.sw) && onLb(x.light) && x.warm.length >= 2 && x.warm.every(onLb));
    ok(allLb && lbs[0].sw > 230 && lbs[0].sw <= 245 && lbs[1].sw <= 230 && lbs[2].sw < 230, 'bench at 230 lb, the 2.5 lb plates off: after 230 x 10, 8 and 4 the next load, the lighter day and the warm-ups are all loads a 45 lb bar and 5 lb plates make, up after the top of the range and not up otherwise (r55: 240, 230, 200, warm-ups 90 and 140)', lbs.map(x => ({ reps: x.reps, sw: +x.sw.toFixed(2), light: +x.light.toFixed(2), warm: x.warm.map(w => +w.toFixed(2)) })));
    await ev(() => { const L = window.__ironlog; L.state.settings.unit = 'kg'; L.saveNow(); });
    await log([ses('k1', '2026-10-01', 'bench', [6, 10], Array(4).fill([102.5, 10])), ses('k2', '2026-10-08', 'bench', [6, 10], Array(4).fill([102.5, 10]))]);
    const kgs = await readBench('kg', 1.25);
    ok(onKg(kgs.sw) && onKg(kgs.light) && kgs.warm.every(onKg) && kgs.sw > 102.5, 'in kg, bench at 102.5 kg with the 1.25 kg plates off: the next load, the lighter day and the warm-ups are loads a 20 kg bar and 2.5 kg plates make (r55: 107.5, 92.5, 87.5)', kgs);
    // A guard: with Your gym not set, 230 lb is loadable and goes up by the default step, 10 lb on a barbell since r68
    // (367, V's pick of 2026-11-02; 5 lb until r67).
    await ev(() => { const L = window.__ironlog; L.state.settings.unit = 'lb'; L.saveNow(); });
    await log([ses('h1', '2026-10-01', 'bench', [6, 10], Array(4).fill([230 * LB, 10])), ses('h2', '2026-10-08', 'bench', [6, 10], Array(4).fill([230 * LB, 10]))]);
    await ev(() => { const L = window.__ironlog; delete L.state.settings.gym; L.saveNow(); });
    const full = await ev(() => { const L = window.__ironlog; return L.suggest('bench', L.planFor('bench'), {}).w / 0.45359237; });
    ok(Math.abs(full - 240) < 0.01, 'a guard: with Your Gym not set, 230 lb x 10 x 4 goes to 240, the default 10 lb step on a barbell', { full });
    await ev(() => { const L = window.__ironlog; delete L.state.settings.gym; L.state.settings.unit = 'kg'; L.saveNow(); L.render(); });
  }

  // ---- The stack review (PENDING 333, F7): Your gym in kg and the app in lb. 50 kg is shown as 110.2 lb, and a load typed as
  // shown (110.2 lb, 49.986 kg) is the 50 kg the plates make, as a dumbbell typed as shown is that dumbbell (rackTol): a repeat
  // stays at 110.2, the lighter day is the one 50 kg gives (99.2), every set at the top of the range steps up to 52.5 kg
  // (115.7), and a heavier load mid-workout is a load above it. Off the plates by the rounding (a thousandth of a step was all
  // plateAt allowed), r55.1 went a step down (104.7, lighter 93.7), held the top of the range at 110.2, and offered 50 kg as
  // heavier than 49.986.
  {
    const run = (w, reps) => ev(([w, reps]) => {
      const L = window.__ironlog; const s = L.state; s.settings.unit = 'lb'; s.settings.gym = { u: 'kg', plates: [25, 20, 15, 10, 5, 2.5, 1.25] }; delete s.settings.barKg;
      const one = (id, date) => ({ id, date, dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', free: true, notes: '', ex: [{ exId: 'bench', rr: [6, 10], sets: reps.map(r => ({ w, r, rir: 2, warm: false, drop: false })) }] });
      s.sessions = [one('g1', '2026-10-01'), one('g2', '2026-10-08')]; s.draft = null; L.state = L.normalize(s); L.invalidate(); L.saveNow();
      const plan = { sets: 3, repMin: 6, repMax: 10, rir: 2, rest: 150 };
      const up = L.heavierLoad(L.EX('bench'), plan, w, w + 3), near = L.heavierLoad(L.EX('bench'), plan, w, w + 1);
      return { next: L.fmtW(L.suggest('bench', plan, {}).w), lighter: L.fmtW(L.suggest('bench', plan, { light: true }).w), heavier: up == null ? null : L.fmtW(up), within1: near == null ? null : L.fmtW(near) };
    }, [w, reps]);
    const typed = await run(110.2 * LB, [8, 8, 7]), exact = await run(50, [8, 8, 7]);
    ok(exact.next === '110.2' && exact.lighter === '99.2' && typed.next === exact.next && typed.lighter === exact.lighter, 'Your Gym in kg, the app in lb: bench typed as shown, 110.2 lb (49.986 kg), is the 50 kg the plates make: a repeat stays at 110.2 and the lighter day is 99.2, as for 50 kg exactly (r55.1: 104.7 and 93.7)', { typed, exact });
    ok(typed.heavier === '115.7' && exact.heavier === '115.7' && typed.within1 === null && exact.within1 === null, 'and a heavier load from it mid-workout is 52.5 kg (115.7 lb), the next the plates make, and with only 1 kg of room there is none (r55.1 offered the same 50 kg as heavier than 49.986)', { typed, exact });
    const top = await run(110.2 * LB, [10, 10, 10]);
    ok(top.next === '121.3', 'every set at the top of the range at 110.2 lb typed as shown steps up to 121.3 lb (55 kg), as 50 kg exactly does (r55.1 held it at 110.2)', top);
    await ev(() => { const L = window.__ironlog; delete L.state.settings.gym; L.state.settings.unit = 'kg'; L.saveNow(); L.render(); });
  }

  // ---- The review of the fix (PENDING 333, F7 again): a suggestion within the shown digit of a load the plates make is that
  // load itself, so the plate line under it lists the plates for it, the step up is taken from it, and a step up typed back
  // as shown repeats at it. With d04ec3b's fix the suggestion kept the typed number (52.486 kg for 52.5): the line under
  // 115.7 lb read "15 kg (1.24 kg not loadable)", a plate short, and 115.7, 121.2, 115.7, 121.2 never progressed.
  {
    const lines = await ev(() => {
      const L = window.__ironlog; const s = L.state; s.settings.unit = 'lb'; s.settings.gym = { u: 'kg', plates: [25, 20, 15, 10, 5, 2.5, 1.25] }; delete s.settings.barKg;
      const plan = { sets: 3, repMin: 6, repMax: 10, rir: 2, rest: 150 };
      const out = [];
      for (const kg of [50, 52.5, 55, 57.5, 60, 62.5, 65, 67.5, 70, 72.5]) for (const reps of [[8, 8, 7], [10, 10, 10]]) {
        const w = Number(L.fmtW(kg)) * 0.45359237;
        const one = (id, date) => ({ id, date, dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', free: true, notes: '', ex: [{ exId: 'bench', rr: [6, 10], sets: reps.map(r => ({ w, r, rir: 2, warm: false, drop: false })) }] });
        s.sessions = [one('g1', '2026-10-01'), one('g2', '2026-10-08')]; s.draft = null; L.state = L.normalize(s); L.invalidate();
        const g = L.suggest('bench', plan, {});
        out.push({ typed: L.fmtW(w), reps: reps.join(','), next: g.w, shown: L.fmtW(g.w), onPlates: Math.abs((g.w - 20) / 2.5 - Math.round((g.w - 20) / 2.5)) < 1e-9 });
      }
      return out;
    });
    const off = lines.filter(x => !x.onPlates);
    ok(!off.length, 'Your Gym in kg, the app in lb, 20 loads typed as shown: every suggestion is a load the plates make (d04ec3b: 12 of 20 a plate short; the plate line under it, also checked here, went in 2.42, NEW-103)', off.slice(0, 4));
    // The plate line under a row typed as shown, checked here since r55.1, is gone (2.42, NEW-103: V removed the plates line;
    // tests/r88.js holds that it is not drawn). The loads it named are held above and below.
    const run = await ev(() => {
      const L = window.__ironlog; const s = L.state; const p = { sets: 3, repMin: 6, repMax: 10, rir: 2, rest: 150 };
      const back = kg => Number(L.fmtW(kg)) * 0.45359237; let w = back(52.5); const out = []; s.sessions = []; s.draft = null;
      const plan = [[10, 10, 10], [8, 8, 7], [10, 10, 10], [8, 8, 7], [10, 10, 10], [8, 8, 7]];
      for (let i = 0; i < plan.length; i++) {
        s.sessions.push({ id: 'q' + i, date: new Date(Date.UTC(2026, 9, 3 + i * 3)).toISOString().slice(0, 10), dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', free: true, notes: '', ex: [{ exId: 'bench', rr: [6, 10], sets: plan[i].map(r => ({ w, r, rir: 2, warm: false, drop: false })) }] });
        L.state = L.normalize(s); L.invalidate(); const g = L.suggest('bench', p, {});
        out.push(`${L.fmtW(w)} x ${plan[i].join(',')} -> ${L.fmtW(g.w)}`); w = back(g.w);
      }
      return out;
    });
    ok(run.join(' | ') === '115.7 x 10,10,10 -> 126.8 | 126.8 x 8,8,7 -> 126.8 | 126.8 x 10,10,10 -> 137.8 | 137.8 x 8,8,7 -> 137.8 | 137.8 x 10,10,10 -> 148.8 | 148.8 x 8,8,7 -> 148.8', 'six sessions typed as shown: each step up lands on the plates (57.5, 62.5, 67.5 kg) and each repeat stays there (d04ec3b: 115.7, 121.2, 115.7, 121.2, never progressing)', run);
    await ev(() => { const L = window.__ironlog; delete L.state.settings.gym; L.state.settings.unit = 'kg'; L.saveNow(); L.render(); });
  }

  if (P.errors.length) ok(false, 'no page errors', P.errors);
  await P.browser.close();
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})();
