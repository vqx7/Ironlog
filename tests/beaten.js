// Whether a target was beaten, decided once (2.97; judge.ts): the workout's card, the recap and the next workout's target
// give one answer. A feature suite (CLAUDE.md, Tests): every made-up lifter here does a workout by taps, finishes it, and
// starts the next one a week later. Sections 1 and 3 to 6 fail on the build before (`node tests/beaten.js
// baselines/r154.html`); 2 is a guard that passes on both.
//   1  The app raises the last set (190 x 10, 190 x 21, then 200 x 15 against 34 reps): the card and the recap say beaten,
//      and the next target is past it, over all three sets; its gray reps and "+1" add up to it (NEW-438).
//   2  Guard: a raised set never holds a step back, and sets at the raised load are built on as they were.
//   3  The raise was too much (190 x 21, then 6 at 200): the next target is never at a load under the one just beaten.
//   4  The app asks for a much lighter load and it is done as asked: the next target builds from there, not back at the
//      load that was too heavy.
//   5  Fewer sets than last time: both kinds of target say it stays, the recap doesn't name it, and it does stay.
//   6  What was asked is kept with the workout, a blank one too, and by an edit, a reload and a build that doesn't know
//      it; a lighter day, asked nothing to beat, keeps none.
//   7  Random workouts (BEATEN_WALKS, from BEATEN_SEED): a target the card calls beaten is named by the recap and is never
//      asked again the same or lower; one it doesn't is not named.
// BEATEN_ONLY=1,7 runs some sections.
const { open } = require('./h');
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 1600) : ''); } else console.log('ok  ', m); return !!c; };
const FILE = process.argv[2] || 'index.html';
const ONLY = process.env.BEATEN_ONLY ? process.env.BEATEN_ONLY.split(',') : null;
const run = n => !ONLY || ONLY.includes(String(n));
const wait = ms => new Promise(r => setTimeout(r, ms));
const TODAY = '2026-11-02', NEXT = '2026-11-09';
// The clock a section moves on to the next workout.
const CLOCK = `(()=>{const R=Date;let off=new R('${TODAY}T10:00:00').getTime()-R.now();window.__setClock=t=>{off=new R(t).getTime()-R.now();};class D extends R{constructor(...a){if(a.length)super(...a);else super(R.now()+off);}static now(){return R.now()+off;}}window.Date=D;})();`;

/** A made-up lifter with one exercise, done the last two Mondays as `last` says ([load, reps] in lb), and today's workout open. */
async function lift({ ex, rr, last, plan = last.length, rirMode = 'off', free = false, light = false }) {
  const P = await open(FILE, { w: 390, h: 844, rir: rirMode, setup: ctx => ctx.addInitScript(CLOCK) });
  const ev = (f, a) => P.page.evaluate(f, a);
  await ev(([ex, rr, last, plan, rirMode, free]) => {
    const L = window.__ironlog, S = L.state, LB = 0.45359237;
    Object.assign(S.settings, { onboarded: true, unit: 'lb', autoDone: false, timerMode: 'off', rirMode, loadFill: 'grey', todayMode: free ? 'free' : S.settings.todayMode });
    S.routines = [{ id: 'R1', name: 'M', schedule: 'weekly', days: [{ id: 'D1', name: 'Day', items: [{ uid: 'u1', exId: ex, sets: plan, repMin: rr[0], repMax: rr[1], rir: 2, rest: 120, ss: null }] }] }]; S.activeRoutineId = 'R1';
    S.sessions = ['2026-10-19', '2026-10-26'].map((date, i) => ({ id: 'h' + i, date, dayIdx: 0, dayId: 'D1', dayName: 'Day', routineId: 'R1', notes: '', ex: [{ exId: ex, rr, sets: last.map(([w, r]) => ({ w: w * LB, r, rir: null })) }] }));
    for (const k of ['installLater', 'tipWake', 'rirTip']) localStorage.setItem(L.KEY + '.' + k, '1');
    L.state = L.normalize(S); L.invalidate(); L.saveNow(); L.ui.tab = 'today'; L.render();
  }, [ex, rr, last, plan, rirMode, free]);
  const it = { ...P, ev };
  await begin(it, light);
  return it;
}
async function begin(P, light) {
  await P.ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.ui.tab = 'today'; L.render(); }); await wait(100);
  if (light) await P.ev(() => window.__ironlog.ACT.startSession({ dataset: { day: '0', light: '1' } })); else await P.page.click('#view .hero [data-act="startSession"]:not([data-light="1"])');
  await wait(200);
}
const card = P => P.ev(() => {
  const one = s => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; };
  return {
    target: one('#blk-0 .hint b').replace(/^Today: /, ''), count: one('#tp-0'), gold: !!document.querySelector('#tp-0.beat'),
    rows: [...document.querySelectorAll('#blk-0 .sg:not(.head)')].map(r => { const w = r.querySelector('[data-f="w"]'), i = r.querySelector('[data-f="r"]'), x = r.querySelector('.xrep'); return { w: w.value || w.placeholder, r: i.value || i.placeholder, more: x ? x.innerText : '' }; })
  };
});
const tick = async (P, k) => { await P.page.click(`#view [data-act="sDone"][data-b="0"][data-s="${k}"]`); await wait(130); };
const put = async (P, f, k, v) => { await P.page.fill(`#view input[data-f="${f}"][data-b="0"][data-s="${k}"]`, String(v)); await P.page.evaluate(() => document.activeElement && document.activeElement.blur()); await wait(110); };
/** The sets given done in order: reps, at the load the row shows, or [load, reps] typed. */
async function sets(P, list) {
  for (let k = 0; k < list.length; k++) {
    const x = list[k];
    if (Array.isArray(x)) { await put(P, 'w', k, x[0]); await put(P, 'r', k, x[1]); } else await put(P, 'r', k, x);
    await tick(P, k);
  }
}
/** Finish, past any question, and what the recap names as beaten. */
async function finish(P) {
  await P.page.click('#view [data-act="finish"]');
  for (let k = 0; k < 6; k++) { await wait(200); const q = await P.ev(() => { const m = window.__ironlog.ui.modal; return !!(m && m.kind === 'confirm'); }); if (!q) break; await P.page.click('#modal [data-act="mOk"]'); }
  await wait(200);
  return P.ev(() => ((document.getElementById('modal') || {}).innerText || '').split('\n').find(l => /^Targets? beaten/.test(l)) || '');
}
/** Today's workout finished and the same day of the next week begun: the recap's line and the new card. */
async function next(P) {
  const recap = await finish(P);
  await P.ev(d => window.__setClock(d + 'T10:00:00'), NEXT);
  await begin(P);
  return { recap, ...(await card(P)) };
}
const calf = { ex: 'standCalf', rr: [10, 15], last: [[190, 11], [190, 12], [190, 11]] };
const loads = c => c.rows.map(r => +r.w).join();

(async () => {
  // ---- 1. The set the app raised counts next week too.
  if (run(1)) {
    const P = await lift(calf);
    ok(/^35\+ reps over 3 sets at 190\slb/.test((await card(P)).target), '1. last time 11, 12, 11 at 190: asked for 35 or more', await card(P));
    await sets(P, [10, 21, 15]);
    const c = await card(P);
    ok(loads(c) === '190,190,200' && /^Beaten: 46 reps/.test(c.count) && c.gold, '1. 10, 21, then 15 at the 200 the app moved to: beaten, 46 reps', c);
    const n = await next(P);
    ok(/Calf Raise/.test(n.recap), '1. the recap names it as beaten', n.recap);
    const m = /^(\d+)\+ reps over 3 sets at 190\slb/.exec(n.target);
    ok(!!m && +m[1] > 35, '1. the next workout asks for more than the target just beaten, over all three sets', n);
    ok(!!m && n.rows.reduce((a, r) => a + Math.min(+r.r, 15), 0) === +m[1] - 1 && n.rows.map(r => r.more).join('') === '+1', '1. its gray reps, with "+1", add up to it', n);
    await P.ctx.close();
  }
  // ---- 2. Guard: a raised set holds nothing back.
  if (run(2)) {
    const P = await lift(calf); await sets(P, [15, 21, 12]); const c = await card(P), n = await next(P);
    ok(loads(c) === '190,190,200' && /^200\slb for 10\+ reps in every set/.test(n.target), '2. the top of the range at 190 twice, then 12 at the raised 200: 200 for every set next', { c, n });
    await P.ctx.close();
    const Q = await lift(calf); await sets(Q, [21, 13, 12]); const q = await card(Q), k = await next(Q);
    ok(loads(q) === '190,200,200' && / at 200\slb/.test(k.target), '2. two of three sets done at the raised 200: 200 again next', { q, k });
    await Q.ctx.close();
  }
  // ---- 3. The raise was too much.
  if (run(3)) {
    const P = await lift({ ...calf, last: [[190, 12], [190, 11]] });
    await sets(P, [21, 6]); const c = await card(P), n = await next(P), w = +((n.rows[0] || {}).w);
    ok(loads(c) === '190,200' && /^Beaten: 27 reps/.test(c.count), '3. 21, then 6 at the raised 200: beaten, 27 reps', c);
    ok(w >= 190 && n.target !== '24+ reps over 2 sets at 190 lb', '3. the next workout is never at a load under the one just beaten', n);
    await P.ctx.close();
  }
  // ---- 4. A load the app itself brought down.
  if (run(4)) {
    const P = await lift({ ex: 'standCalf', rr: [12, 15], last: [[190, 7], [190, 6], [190, 6]] });
    const c0 = await card(P), w = +c0.rows[0].w;
    ok(w < 190 * 0.9 && /^\d+\slb for 12\+ reps in every set/.test(c0.target), '4. 7, 6, 6 on 12 to 15: a load more than a tenth lighter is asked', c0);
    await sets(P, [13, 12, 12]); const c = await card(P), n = await next(P);
    ok(c.gold && n.recap && new RegExp(`^38\\+ reps over 3 sets at ${w}\\slb`).test(n.target), '4. done as asked: beaten, and the next workout builds on it at that load', { c, n });
    await P.ctx.close();
  }
  // ---- 5. Fewer sets than last time.
  if (run(5)) {
    for (const [what, last, asked] of [['a target of reps in total', [[190, 11], [190, 12], [190, 11]], /^\d+\+ reps over/], ['a target for every set', [[190, 15], [190, 15], [190, 15]], /^200\slb for 10\+ reps in every set/]]) {
      const P = await lift({ ...calf, last }); const c0 = await card(P);
      await P.page.click('#view [data-act="sDel"][data-b="0"]'); await wait(250);
      await sets(P, [13, 12]); const c = await card(P), n = await next(P);
      ok(asked.test(c0.target) && c.rows.length === 2 && /Fewer sets than usual: the target stays for next time$/.test(c.count) && !c.gold, `5. ${what}, one set taken off, the other two past it: the card says the target stays`, { c0, c });
      ok(!n.recap && n.target === c0.target, `5. ${what}: the recap doesn't name it, and it stays`, { asked: c0.target, n });
      await P.ctx.close();
    }
  }
  // ---- 6. What was asked is kept with the workout.
  if (run(6)) {
    const goals = P => P.ev(() => window.__ironlog.state.sessions.slice(-1)[0].ex.map(b => b.goal || null));
    const LB = 0.45359237, near = (g, w) => !!g && Math.abs(g.w - w * LB) < 1e-6;
    const P = await lift(calf); await sets(P, [10, 21, 15]); await finish(P);
    let [g] = await goals(P);
    ok(near(g, 190) && g.kind === 'reps' && g.r === 35 && g.n === 3, '6. a target of reps in total: 35 at 190 over 3 sets', g);
    await wait(300); await P.page.reload(); await wait(700);
    ok(JSON.stringify((await goals(P))[0]) === JSON.stringify(g), '6. the same after the app is opened again', await goals(P));
    await P.ev(() => { const L = window.__ironlog; L.ACT.histEdit({ dataset: { id: L.state.sessions.slice(-1)[0].id } }); }); await wait(300);
    await put(P, 'r', 0, 12); await P.page.click('#view [data-act="finish"]'); await wait(400);
    ok(JSON.stringify((await goals(P))[0]) === JSON.stringify(g) && (await P.ev(() => window.__ironlog.state.sessions.slice(-1)[0].ex[0].sets[0].r)) === 12, '6. an edit of a set keeps it', await goals(P));
    const log = await P.ev(() => JSON.stringify(window.__ironlog.state)); await P.ctx.close();
    const O = await open(require('path').join(__dirname, '..', 'baselines', 'r154.html'), {});
    const back = await O.page.evaluate(j => JSON.stringify(window.__ironlog.normalize(JSON.parse(j)).sessions.slice(-1)[0].ex[0].goal || null), log);
    ok(back === JSON.stringify(g), '6. a phone still on 2.96 keeps it', back); await O.ctx.close();
    const E = await lift({ ...calf, last: [[190, 15], [190, 15], [190, 15]] }); await sets(E, [12, 11, 10]); await finish(E);
    [g] = await goals(E); ok(near(g, 200) && g.kind === 'load' && g.r === 10 && g.n === 3, '6. a target for every set: 10 at 200 in each of 3', g); await E.ctx.close();
    const F = await lift({ ...calf, free: true }); const has = await F.ev(() => window.__ironlog.state.draft.ex.length);
    if (!has) { await F.ev(() => { const L = window.__ironlog; const b = L.newBlock('standCalf', L.planFor('standCalf'), { before: L.today() }); L.state.draft.ex.push(b); L.saveNow(); L.render(); }); await wait(150); }
    await sets(F, [12, 12, 11]); await finish(F);
    [g] = await goals(F); ok(near(g, 190) && g.kind === 'reps', '6. a workout off the routine keeps it too', g); await F.ctx.close();
    const D = await lift({ ...calf, light: true }); await sets(D, [10]); await finish(D);
    ok((await goals(D)).every(x => x === null), '6. a lighter day, with nothing to beat, keeps none', await goals(D)); await D.ctx.close();
  }
  // ---- 7. Random workouts.
  if (run(7)) {
    const walks = +(process.env.BEATEN_WALKS || 120), seed0 = +(process.env.BEATEN_SEED || 1);
    const P = await open(FILE, { w: 390, h: 844, rir: 'on', setup: ctx => ctx.addInitScript(CLOCK) });
    const out = await P.page.evaluate(async ([walks, seed0, TODAY, NEXT]) => {
      const L = window.__ironlog, LB = 0.45359237, bad = {}, seen = { workouts: 0, beaten: 0, raised: 0, byLoad: 0, fewer: 0, moved: {} };
      const note = (k, x) => { (bad[k] = bad[k] || []).push(x); };
      const rest = () => new Promise(r => setTimeout(r, 0));
      for (const k of ['installLater', 'tipWake', 'rirTip']) localStorage.setItem(L.KEY + '.' + k, '1');
      const LIFTS = [['bench', 6, 10, 210], ['standCalf', 10, 15, 190], ['bbCurl', 8, 12, 70], ['backSquat', 5, 8, 275], ['legPress', 10, 15, 400], ['dbCurl', 8, 12, 20], ['latPull', 8, 12, 120]];
      const $ = q => document.querySelector(q), tap = q => { const b = $(q); if (b) b.click(); return !!b; };
      const put = (f, k, v) => { const i = $(`#view input[data-f="${f}"][data-b="0"][data-s="${k}"]`); if (!i) return; i.focus(); i.value = String(v); i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); i.blur(); };
      const yes = async () => { for (let k = 0; k < 6 && L.ui.modal && L.ui.modal.kind === 'confirm'; k++) { if (!(/ramp-up/.test(L.ui.modal.title) && tap('#modal [data-act="mAlt"]')) && !tap('#modal [data-act="mOk"]')) L.ACT.mClose(); await rest(); } }; // ramp-ups are kept as sets, so the workout saved is the one the card was read on
      const start = async () => { if (L.ui.modal) L.ACT.mClose(); L.ui.tab = 'today'; L.render(); await rest(); tap('#view .hero [data-act="startSession"]:not([data-light="1"])'); await rest(); };
      const asked = () => { const t = L.state.draft.ex[0].tgt; return t && { kind: t.kind, w: Math.round(t.w / LB * 100) / 100, n: t.kind === 'reps' ? t.n : null, r: t.kind === 'reps' ? t.total + 1 : t.repMin }; };
      for (let seed = seed0; seed < seed0 + walks; seed++) {
        let s = seed * 7919 + 13; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, pick = (a, b) => a + Math.floor(rnd() * (b - a + 1));
        const [ex, lo, hi, w] = LIFTS[seed % LIFTS.length], n = pick(2, 4), rir = rnd() < 0.5;
        window.__setClock(TODAY + 'T10:00:00'); const S = L.state; S.draft = null;
        Object.assign(S.settings, { onboarded: true, unit: 'lb', autoDone: false, timerMode: 'off', rirMode: rir ? 'on' : 'off', rirAsk: false, loadFill: 'grey' });
        S.routines = [{ id: 'R1', name: 'M', schedule: 'weekly', days: [{ id: 'D1', name: 'Day', items: [{ uid: 'u1', exId: ex, sets: n, repMin: lo, repMax: hi, rir: 2, rest: 120, ss: null }] }] }]; S.activeRoutineId = 'R1';
        const was = Array.from({ length: n }, () => pick(lo, hi)).sort((a, b) => b - a);
        S.sessions = ['2026-10-19', '2026-10-26'].map((date, i) => ({ id: 'h' + i, date, dayIdx: 0, dayId: 'D1', dayName: 'Day', routineId: 'R1', notes: '', ex: [{ exId: ex, rr: [lo, hi], sets: was.map(r => ({ w: w * LB, r, rir: rir ? 2 : null })) }] }));
        L.state = L.normalize(S); L.invalidate(); L.ui.modal = null; await start();
        const a = asked(), trail = [];
        // One set far past the range in most workouts, so the app raises the next; now and then a miss, a weak set, a load typed, a set taken off.
        const far = rnd() < 0.7 ? pick(0, n - 1) : -1, cut = rnd() < 0.12 && n > 2;
        if (cut) { tap('#view [data-act="sDel"][data-b="0"]'); await rest(); await yes(); }
        for (let k = 0; k < L.state.draft.ex[0].sets.length; k++) {
          const u = rnd(), r = k === far ? hi + pick(3, 6) : u < 0.04 ? 0 : u < 0.12 ? Math.max(1, lo - pick(1, 4)) : pick(lo, hi);
          if (rnd() < 0.08) put('w', k, w + 5 * pick(-2, 4));
          put('r', k, r); tap(`#view [data-act="sDone"][data-b="0"][data-s="${k}"]`); await rest(); await yes();
          const x = L.state.draft.ex[0].sets[k]; trail.push(`${Math.round((x.w || 0) / LB)}x${x.r}${x.done ? '' : ' open'}`);
        }
        const b = L.state.draft.ex[0], p = L.blockProgress(b) || { text: '', beat: false }, reached = /^Beaten: /.test(p.text) || (/^(\d+) of \1 sets hit/.test(p.text) && p.beat);
        const raised = b.sets.some(x => x.done && x.sg && x.sg[0] > a.w * LB + 0.01 && x.w > a.w * LB + 0.01);
        tap('#view [data-act="finish"]'); await rest(); await yes(); await rest();
        const recap = /Targets? beaten/.test((document.getElementById('modal') || {}).innerText || '');
        window.__setClock(NEXT + 'T10:00:00'); await start();
        const z = L.state.draft ? asked() : null, say = { seed, ex, plan: `${n}x${lo}-${hi}`, last: was.join(), did: trail.join(', '), card: p.text, recap, asked: a, next: z };
        seen.workouts++; if (reached) seen.beaten++; if (reached && raised) seen.raised++; if (p.beat && !reached) seen.byLoad++; if (cut) seen.fewer++;
        if (!z || !a) { note('every workout is asked something', say); L.state.draft = null; continue; }
        if (recap !== p.beat) note('the recap names what the card calls beaten, and nothing else', say);
        const same = z.kind === a.kind && Math.abs(z.w - a.w) < 0.01 && z.r === a.r && z.n === a.n, k = reached ? (Math.abs(z.w - a.w) < 0.01 ? 'same load' : z.w > a.w ? 'up' : 'down') : 'not beaten'; seen.moved[k] = (seen.moved[k] || 0) + 1;
        if (reached && same) note('a target beaten is never asked again as it was', say);
        if (reached && z.w < a.w - 0.01) note('a target beaten never brings the load down', say);
        if (reached && z.kind === 'reps' && a.kind === 'reps' && Math.abs(z.w - a.w) < 0.01 && z.n === a.n && z.r <= a.r) note('nor is a lower one asked at the same load', say);
        L.state.draft = null;
      }
      return { bad, seen };
    }, [walks, seed0, TODAY, NEXT]);
    for (const m of ['every workout is asked something', 'the recap names what the card calls beaten, and nothing else', 'a target beaten is never asked again as it was', 'a target beaten never brings the load down', 'nor is a lower one asked at the same load'])
      ok(!out.bad[m], `7. ${out.seen.workouts} random workouts: ${m}${out.bad[m] ? ` (${out.bad[m].length})` : ''}`, (out.bad[m] || []).slice(0, 3));
    if (process.env.BEATEN_SEED || process.env.BEATEN_WALKS) console.log(JSON.stringify(out.seen));
    ok(out.seen.beaten > walks / 4 && out.seen.raised > walks / 8, '7. the workouts met beaten targets, and ones beaten on sets the app raised', out.seen);
    ok(!P.errs || !P.errs.length, '7. no page errors', P.errs); await P.ctx.close();
  }
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL', e.stack); process.exit(1); });
