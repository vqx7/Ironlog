// What an exercise asks for today, said once (NEW-413 to NEW-415; V, 2026-12-23: yes, on the drawings). A feature suite
// (CLAUDE.md, Tests): new checks of a row's gray numbers against its target line, its count and the recap go here.
// Sections 1 to 5, 7 and 8 each fail on the build before (`node tests/one-ask.js baselines/r152.html`, 2.95.8); section 6
// is a guard that passes on both.
//   1  The rep past last time's: the rows add up to the target, "+1" on the set with the fewest reps, the last on a tie;
//      it is said to a screen reader too.
//   2  Checked without looking, every set saves last time's reps, never the +1; with one tap on plus the target is beaten.
//   3  It goes when a set does better, when one does worse, and once it is typed; it is never on a set at the top of the
//      range, on a new load, on fewer sets than the target counts, on a past workout or on an edit.
//   4  A timed hold's mark is what its plus adds, five seconds; an assisted lift's is one rep.
//   5  The app raises the next sets: the target names the load they are at, every rep counts, the recap says beaten and
//      the next workout's target moves; kept at the old load, all of it goes back; a target of a load says it too. What
//      was done at the raised load still counts once the set that raised it is rated or corrected, the rest is kept at
//      the old load or a later set brings it down; the old load typed over the raise counts as it did.
//   6  Guards: loads the lifter mixed, and a set done lighter by choice, count as before.
//   7  The gray numbers and the mark reach 4.5:1 in every look, and the mark stays inside its field at 320 px.
//   8  The rule itself, on random workouts at the screen (ONEASK_WALKS of them, from ONEASK_SEED): reps far over, in and
//      under the range, sets missed, loads typed, sets rated, corrected, unticked and ticked, sets added and taken off, Keep, the app opened again. After
//      every step the rows, the target, the next sets' line, Keep and the count agree, and a workout with loads filled in
//      shows what the same one in gray shows; a load the lifter typed never moves.
//   9  Next sets the app lowered (2.97): the target says the load they are at, with no count toward the one they left; Keep
//      brings it back; what was asked is saved as it was. Fails on 2.97's part 4.
// ONEASK_ONLY=1,4 runs some sections.
const { open } = require('./h');
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 1500) : ''); } else console.log('ok  ', m); return !!c; };
const FILE = process.argv[2] || 'index.html';
const ONLY = process.env.ONEASK_ONLY ? process.env.ONEASK_ONLY.split(',') : null;
const run = n => !ONLY || ONLY.includes(String(n));
const wait = ms => new Promise(r => setTimeout(r, ms));
const TODAY = '2026-11-02';
// The clock a section can move on, as tests/r66b.js moves its own.
const CLOCK = `(()=>{const R=Date;let off=new R('${TODAY}T10:00:00').getTime()-R.now();window.__setClock=t=>{off=new R(t).getTime()-R.now();};class D extends R{constructor(...a){if(a.length)super(...a);else super(R.now()+off);}static now(){return R.now()+off;}}window.Date=D;})()`;

/** A made-up lifter with one exercise, done the last two Mondays as `last` says, and today's workout open. */
async function lift({ ex = 'bench', rr = [6, 10], last = [8, 8, 7, 6], w = 210, sets = last.length, w2 = null, width = 390, rir = 'on', settings = {} } = {}) {
  const P = await open(FILE, { w: width, h: 844, rir, setup: ctx => ctx.addInitScript(CLOCK) });
  const ev = (f, a) => P.page.evaluate(f, a);
  await ev(([ex, rr, last, w, sets, w2, settings]) => {
    const L = window.__ironlog, S = L.state, LB = 0.45359237;
    Object.assign(S.settings, { onboarded: true, unit: 'lb', autoDone: false, timerMode: 'off' }, settings);
    S.routines = [{ id: 'R1', name: 'M', schedule: 'weekly', days: [{ id: 'D1', name: 'Day', items: [{ uid: 'u1', exId: ex, sets, repMin: rr[0], repMax: rr[1], rir: 2, rest: 120, ss: null }] }] }]; S.activeRoutineId = 'R1';
    S.sessions = ['2026-10-19', '2026-10-26'].map((date, i) => ({ id: 'h' + i, date, dayIdx: 0, dayId: 'D1', dayName: 'Day', routineId: 'R1', notes: '', ex: [{ exId: ex, rr, sets: last.map(r => ({ w: (i || w2 == null ? w : w2) * LB, r, rir: 2 })) }] }));
    if (S.bodyweights && !S.bodyweights.length) S.bodyweights = [{ id: 'bw1', date: '2026-10-26', w: 80 }];
    localStorage.setItem(L.KEY + '.installLater', '1'); localStorage.setItem(L.KEY + '.tipWake', '1'); localStorage.setItem(L.KEY + '.rirTip', '1');
    L.state = L.normalize(S); L.invalidate(); L.saveNow(); L.ui.tab = 'today'; L.render();
  }, [ex, rr, last, w, sets, w2, settings]);
  await P.page.click('#view .hero [data-act="startSession"]:not([data-light="1"])'); await wait(200);
  return { ...P, ev };
}
/** What the card shows: its target, its count, and each row's gray or typed reps with the mark beside it. */
const card = P => P.ev(() => {
  const one = s => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; };
  return {
    target: one('#blk-0 .hint b'), count: one('#tp-0'),
    rows: [...document.querySelectorAll('#blk-0 .sg:not(.head)')].map(r => { const i = r.querySelector('[data-f="r"]'), x = r.querySelector('.xrep'); return { w: r.querySelector('[data-f="w"]').value || r.querySelector('[data-f="w"]').placeholder, gray: i.value === '' ? i.placeholder : null, r: i.value, more: x ? x.textContent : '', said: i.getAttribute('aria-label') }; })
  };
});
const marks = c => c.rows.map(r => r.more).join('|');
const tick = async (P, k) => { await P.page.click(`#view [data-act="sDone"][data-b="0"][data-s="${k}"]`); await wait(150); };
const type = async (P, k, r) => { await P.page.fill(`#view input[data-f="r"][data-b="0"][data-s="${k}"]`, String(r)); await P.page.evaluate(() => document.activeElement && document.activeElement.blur()); await wait(120); };
const typed = async (P, k, r) => { await type(P, k, r); await tick(P, k); };
const plus = async P => { await P.page.click('#view [data-act="sStep"][data-sf="r"][data-d="1"]'); await wait(120); };
/** Finish, past any question, and what the recap says beaten. */
async function recap(P) {
  await P.page.click('#view [data-act="finish"]');
  for (let k = 0; k < 5; k++) { await wait(200); const q = await P.ev(() => { const m = window.__ironlog.ui.modal; return m && m.kind === 'confirm' ? m.title : null; }); if (!q) break; await P.page.click('#modal [data-act="mOk"]'); }
  await wait(200);
  return P.ev(() => ((document.getElementById('modal') || {}).innerText || '').split('\n').find(l => /^Targets? beaten/.test(l)) || '');
}
const saved = P => P.ev(() => { const s = window.__ironlog.state.sessions.slice(-1)[0]; return s.ex[0].sets.map(x => +x.r); });

(async () => {
  // ---- 1. The rows add up to the target.
  if (run(1)) {
    const P = await lift(); const c = await card(P);
    ok(/30\+ reps over 4 sets at 210\slb/.test(c.target) && c.rows.map(r => r.gray).join() === '8,8,7,6', '1. the target is one more than last time, and the gray reps are last time\'s', c);
    ok(marks(c) === '|||+1', '1. the rep past them is marked on the set with the fewest', marks(c));
    ok(/, 1 more reaches the target$/.test(c.rows[3].said) && !/reaches/.test(c.rows[0].said), '1. and a screen reader hears it on that set alone', c.rows.map(r => r.said));
    await P.ctx.close();
    const Q = await lift({ last: [8, 7, 7, 7] }); const q = await card(Q);
    ok(marks(q) === '|||+1', '1. on a tie, the last of them', marks(q)); await Q.ctx.close();
  }
  // ---- 2. What each way of doing it saves.
  if (run(2)) {
    const P = await lift(); const before = await card(P);
    for (const k of [0, 1, 2, 3]) await tick(P, k);
    const c = await card(P);
    ok(marks(before) === '|||+1' && /^29 of 30 reps so far/.test(c.count), '2. checked as they stand, the sets come to 29 of 30', { before: marks(before), c: c.count });
    const said = await recap(P); const s = await saved(P);
    ok(s.join() === '8,8,7,6' && said === '', '2. and save last time\'s reps, with no rep nobody did', { s, said }); await P.ctx.close();
    const Q = await lift(); for (const k of [0, 1, 2]) await tick(Q, k);
    const at3 = marks(await card(Q)); await plus(Q); const up = await card(Q); await tick(Q, 3); const done = await card(Q);
    ok(at3 === '|||+1' && up.rows[3].r === '7' && marks(up) === '|||', '2. one tap on plus takes the rep and the mark goes', { at3, up: up.rows[3] });
    ok(/^Beaten: 30 reps at that load, last time 29/.test(done.count) && /^Target beaten: /.test(await recap(Q)) && (await saved(Q)).join() === '8,8,7,7', '2. and the target is beaten, on the card and in the recap', done.count); await Q.ctx.close();
  }
  // ---- 3. When there is nothing to mark.
  if (run(3)) {
    const none = async (P, m, on) => { const c = await card(P); ok(on === '|||+1' && marks(c).replace(/\|/g, '') === '', '3. ' + m, { on, now: marks(c), c }); await P.ctx.close(); };
    let P = await lift(), on = marks(await card(P)); await typed(P, 0, 9); await none(P, 'an extra rep on an earlier set reaches the target, so nothing more is asked', on);
    P = await lift(); on = marks(await card(P)); await typed(P, 0, 7); await none(P, 'a set a rep short does not ask for its reps back', on);
    P = await lift(); on = marks(await card(P)); await type(P, 3, 6); let c = await card(P); ok(on === '|||+1' && marks(c) === '||+1|', '3. reps typed in the set are the lifter\'s, with no mark beside them: it moves to the next fewest', { on, now: marks(c) }); await P.ctx.close();
    P = await lift(); on = marks(await card(P)); await P.page.click('#view [data-act="sDel"][data-b="0"]'); await wait(150); await none(P, 'with a set taken off, the target counts fewer sets and nothing is asked past them', on);
    P = await lift({ last: [10, 10, 10, 9] }); c = await card(P); ok(marks(c) === '|||+1', '3. a set under the top of the range takes it', marks(c)); await P.ctx.close();
    P = await lift({ last: [10, 10, 10, 10] }); c = await card(P); ok(marks(c) === '|||' && /6\+ reps in every set/.test(c.target), '3. every set at the top: a new load, whose gray reps already are the target', c); await P.ctx.close();
    P = await lift(); on = marks(await card(P)); await P.ev(() => { window.__ironlog.state.draft.past = true; window.__ironlog.render(); }); await wait(100); await none(P, 'a past workout, typed in after, is asked nothing', on);
    P = await lift(); on = marks(await card(P)); await P.ev(() => { window.__ironlog.state.draft.editingId = 'h1'; window.__ironlog.render(); }); await wait(100); await none(P, 'nor is a saved one being edited', on);
  }
  // ---- 4. A hold and an assisted lift.
  if (run(4)) {
    const P = await lift({ ex: 'plank', rr: [30, 60], last: [45, 45, 40], w: 0 }); const c = await card(P);
    ok(/131s\+/.test(c.target) && marks(c) === '||+5' && /, 5 more reaches the target$/.test(c.rows[2].said), '4. a hold is marked with the five seconds its plus adds', c);
    for (const k of [0, 1]) await tick(P, k); await plus(P); const u = await card(P);
    ok(u.rows[2].r === '45' && marks(u) === '||', '4. and one tap on plus is that', u.rows[2]); await P.ctx.close();
    const Q = await lift({ ex: 'assistPullup', last: [8, 7, 6], w: -40 }); const q = await card(Q);
    ok(marks(q) === '||+1', '4. an assisted lift is marked as any other', q); await Q.ctx.close();
  }
  // ---- 5. The app raises the next sets.
  if (run(5)) {
    const calf = { ex: 'standCalf', rr: [10, 15], last: [11, 11, 10, 10], w: 190 };
    const P = await lift(calf); await typed(P, 0, 19); const a = await card(P);
    const to = +a.rows[1].w;
    ok(to > 190 && new RegExp(`43\\+ reps over 4 sets, now ${to}\\slb$`).test(a.target), '5. the target names the load the rows are at now', a);
    ok(a.count === '19 of 43 reps so far', '5. every rep of the set that went past the range counts', a.count);
    for (const k of [1, 2, 3]) await tick(P, k); const b = await card(P); const sum = b.rows.reduce((n, r) => n + +r.r, 0);
    ok(b.count.startsWith(`Beaten: ${sum} reps, last time 42`) && !/Heavier than target/.test(b.count), '5. and so does every rep at the raised load', { sum, count: b.count });
    const said = await recap(P); ok(/^Target beaten: /.test(said), '5. the recap says the target was beaten', said);
    const next = await P.ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); window.__setClock('2026-11-09T09:00:00'); L.invalidate(); const s = L.suggest(L.state.routines[0].days[0].items[0].exId, L.state.routines[0].days[0].items[0], {}); return s.target; });
    ok(next.length > 0 && !next.startsWith('43+'), '5. and the next workout asks for something new', next); await P.ctx.close();
    const Q = await lift(calf); await typed(Q, 0, 19); const on = await card(Q); await Q.page.click('#view [data-act="adjKeep"]'); await wait(150); const k = await card(Q);
    ok(/now \d+\slb$/.test(on.target) && /43\+ reps over 4 sets at 190\slb$/.test(k.target) && k.count === '15 of 43 reps so far at that load', '5. kept at the old load, the target and its count are the old one\'s again', { on: on.target, k }); await Q.ctx.close();
    // A target of a load (every set at the top last time), and the first set far past the range.
    const R = await lift({ last: [10, 10, 10, 10] }); await typed(R, 0, 14); const r = await card(R);
    ok(new RegExp(`6\\+ reps in every set, now ${r.rows[1].w}\\slb$`).test(r.target) && r.count === '1 of 4 sets hit 6+', '5. a target of a load names the raised one too', r);
    for (const i of [1, 2, 3]) await tick(R, i); const r2 = await card(R); ok(r2.count.startsWith('4 of 4 sets hit 6+') && /^Target beaten: /.test(await recap(R)), '5. and its sets count at it', r2.count); await R.ctx.close();
  }
  // ---- 5, on. What the app raised is read from the sets done, not from what the next ones are asked.
  if (run(5)) {
    const calf = { ex: 'standCalf', rr: [10, 15], last: [11, 11, 10, 10], w: 190 }, OR = /at 190\slb or heavier$/;
    const sum = c => c.rows.reduce((n, r) => n + +r.r, 0);
    const P = await lift(calf); await typed(P, 0, 19); for (const k of [1, 2, 3]) await tick(P, k);
    await P.page.click('#view [data-act="rirOpen"][data-b="0"][data-s="0"]'); await wait(150); await P.page.click('#view [data-act="rirPick"][data-b="0"][data-s="0"][data-v="2"]'); await wait(150);
    const a = await card(P); ok(a.count.startsWith(`Beaten: ${sum(a)} reps, last time 42`) && OR.test(a.target), '5. the first set rated after the last one: still beaten', a);
    await type(P, 0, 18); const b = await card(P); ok(b.count.startsWith(`Beaten: ${sum(b)} reps, last time 42`), '5. and corrected by a rep: still beaten', b.count);
    const said = await recap(P); ok(/^Target beaten: /.test(said), '5. and the recap says so', said); await P.ctx.close();
    // The raise not taken: the old load typed on every set after it.
    const Q = await lift({ ...calf, last: [12, 12, 12, 12] }); await typed(Q, 0, 21);
    for (const k of [1, 2, 3]) { await Q.page.fill(`#view input[data-f="w"][data-b="0"][data-s="${k}"]`, '190'); await typed(Q, k, 10); }
    const q = await card(Q); ok(/49\+ reps over 4 sets at 190\slb$/.test(q.target) && q.count === '45 of 49 reps so far at that load', '5. the old load typed over the raise: the target and its count are as they were', q);
    ok((await recap(Q)) === '', '5. and the recap claims nothing', ''); await Q.ctx.close();
    // Raised, then brought down by a poor set.
    const R = await lift({ ...calf, last: [10, 10, 10, 10, 10] }); await typed(R, 0, 19); await typed(R, 1, 16); await typed(R, 2, 16); const r1 = await card(R); await typed(R, 3, 6); const r = await card(R);
    ok(r1.count === 'Beaten: 51 reps, last time 50' && +r.rows[4].w < +r.rows[3].w, '5. three sets reach the target, then the app brings the last one down', { r1: r1.count, r });
    ok(r.count === 'Beaten: 57 reps, last time 50' && /51\+ reps over 5 sets at 190\slb or heavier$/.test(r.target), '5. and no rep already counted is taken back', r); await R.ctx.close();
    // Kept at the old load after one set at the new one.
    const K = await lift(calf); await typed(K, 0, 19); await tick(K, 1); await K.page.click('#view [data-act="adjKeep"]'); await wait(150); const k = await card(K);
    ok(k.count === `${19 + +k.rows[1].r} of 43 reps so far` && OR.test(k.target) && k.rows.slice(2).every(r => +r.w === 190), '5. the rest kept at the old load: the set done at the new one still counts', k);
    await tick(K, 2); const k2 = await card(K); ok(await K.ev(() => Math.round(window.__ironlog.state.draft.ex[0].sets[2].w / 0.45359237)) === 190 && +k2.rows[3].w === 190, '5. and the checkmark saves the old load', k2);
    await K.page.fill('#view input[data-f="w"][data-b="0"][data-s="2"]', '200'); await type(K, 2, 10); ok(+(await card(K)).rows[3].w === 200, '5. the new load typed by the lifter afterwards is theirs, and carries down', (await card(K)).rows); await K.ctx.close();
    // Keep names the load before its own raise: raised twice, it goes back one step, with a set done at the second or none.
    for (const done of [false, true]) {
      const D = await lift({ ...calf, last: [11, 11, 10, 10, 10] }); await typed(D, 0, 19); await typed(D, 1, 20); if (done) await tick(D, 2);
      const said = await D.ev(() => document.querySelector('#view [data-act="adjKeep"]').innerText); await D.page.click('#view [data-act="adjKeep"]'); await wait(150); const w = (await card(D)).rows.map(r => +r.w);
      ok(/^Keep 200\slb$/.test(said) && w.slice(done ? 3 : 2).every(x => x === 200), `5. raised twice, ${done ? 'one set done at the second raise' : 'none done at the second'}: Keep 200 leaves the rest at 200`, { said, w }); await D.ctx.close();
    }
    // The other way: the app brings the load down, one set is done there, and the lifter keeps the old one.
    const B = await lift({ ...calf, last: [11, 11, 11, 11] }); await typed(B, 0, 5); const low = +(await card(B)).rows[1].w; await tick(B, 1); await B.page.click('#view [data-act="adjKeep"]'); await wait(150); const bk = await card(B);
    ok(low < 190 && bk.rows.slice(2).every(r => +r.w === 190), '5. brought down, one set done there, then Keep 190: the rest are at 190', { low, bk }); await B.ctx.close();
    // The raise was too heavy: a set done at it, the next one missed, then Keep, in gray and filled in.
    for (const loadFill of ['grey', 'fill']) {
      const M = await lift({ ...calf, last: [11, 11, 10, 10, 10], settings: { loadFill } }); await typed(M, 0, 19); await tick(M, 1); await typed(M, 2, 0); await M.page.click('#view [data-act="adjKeep"]'); await wait(150); const m = await card(M);
      ok(m.rows.slice(3).every(r => +r.w === 190), `5. a set missed at the raised load, then Keep 190 (${loadFill}): the rest are at 190`, m.rows.map(r => r.w)); await M.ctx.close();
    }
    // One heavier set, the suggested load typed for the next, the app opened again: a set rated or ticked moves only the app's rows.
    for (const loadFill of ['grey', 'fill']) {
      const M = await lift({ ...calf, settings: { loadFill } }); const w = k => `#view input[data-f="w"][data-b="0"][data-s="${k}"]`;
      await M.page.fill(w(0), '200'); await typed(M, 0, 11); await M.page.fill(w(1), '190'); await M.page.keyboard.press('Tab'); await wait(700); await M.page.reload(); await wait(400);
      if (!(await M.page.$(w(1)))) { await M.ev(() => { const L = window.__ironlog; L.ui.tab = 'workout'; L.render(); }); await wait(150); }
      await M.page.click('#view [data-act="rirOpen"][data-b="0"][data-s="0"]'); await M.page.click('#view [data-act="rirPick"][data-b="0"][data-s="0"][data-v="2"]'); await wait(150); const m = await card(M);
      ok(+m.rows[0].w === 200 && +m.rows[1].w === 190, `5. 190 typed on set 2 stays 190 once the app is opened again and set 1 rated (${loadFill})`, m.rows.map(r => r.w)); await M.ctx.close();
    }
    // The same load typed on set 2 before anything is done, ticked and unticked by mistake: still the lifter's when 200 is typed above.
    for (const loadFill of ['grey', 'fill']) {
      const M = await lift({ ...calf, settings: { loadFill } }); const w = k => `#view input[data-f="w"][data-b="0"][data-s="${k}"]`;
      await M.page.fill(w(1), '190'); await M.page.keyboard.press('Tab'); await tick(M, 1); await tick(M, 1); await M.page.fill(w(0), '200'); await M.page.keyboard.press('Tab'); await wait(150); const m = await card(M);
      ok(+m.rows[0].w === 200 && +m.rows[1].w === 190, `5. 190 typed on set 2, ticked and unticked by mistake, stays 190 when 200 is typed above (${loadFill})`, m.rows.map(r => r.w)); await M.ctx.close();
    }
    // A warm-up the app gave a load, made a working set by two taps on its number: at the working load at once.
    for (const loadFill of ['grey', 'fill']) {
      const M = await lift({ ...calf, settings: { loadFill } }); await M.ev(() => window.__ironlog.ACT.wAdd({ dataset: { b: '0' } })); await wait(150); const a = await card(M);
      for (let k = 0; k < 2; k++) { await M.page.click('#view [data-act="sWarm"][data-b="0"][data-s="0"]'); await wait(120); } const m = await card(M);
      ok(+a.rows[0].w < 190 && +m.rows[0].w === 190, `5. an added warm-up made a working set takes the working load at once (${loadFill})`, [a, m].map(c => c.rows.map(r => r.w))); await M.ctx.close();
    }
    // A workout an older build filled in, which didn't say whose its loads are, opened here: its rows still follow, and Finish still asks.
    {
      const M = await lift({ ...calf, settings: { loadFill: 'fill' } });
      await M.ev(() => { const L = window.__ironlog; for (const x of L.state.draft.ex[0].sets) delete x.ap; L.saveNow(); }); await wait(300); await M.page.reload(); await wait(700);
      await typed(M, 0, 19); const m = await card(M); await M.page.click('#view [data-act="finish"]'); await wait(250); const q = await M.ev(() => (window.__ironlog.ui.modal || {}).title);
      ok(m.rows.slice(1).every(r => +r.w === 200) && /^\d of \d sets not done$/.test(q || ''), '5. a workout an older build filled in: the raise moves its rows, and Finish asks about the sets not done', { w: m.rows.map(r => r.w), q }); await M.ctx.close();
    }
    // Read once: a load typed on that build is the lifter's for good, though a later raise comes to the same and the app is opened again.
    {
      const M = await lift({ ...calf, settings: { loadFill: 'fill' } }); const again = async () => { await wait(300); await M.page.reload(); await wait(700); };
      await M.page.fill('#view input[data-f="w"][data-b="0"][data-s="3"]', '200'); await M.page.keyboard.press('Tab'); await M.ev(() => { const L = window.__ironlog; for (const x of L.state.draft.ex[0].sets) delete x.ap; L.saveNow(); }); await again();
      await typed(M, 0, 19); await again(); await M.page.click('#view [data-act="adjKeep"]'); await wait(150); const m = await card(M);
      ok(m.rows.map(r => +r.w).join() === '190,190,190,200', '5. its rows are read once: 200 typed on that build stays, a raise to 200, a second opening and Keep 190 after it', m.rows.map(r => r.w)); await M.ctx.close();
    }
    // A load typed and missed: the rest go back to the exercise's own, filled in as in gray.
    for (const loadFill of ['grey', 'fill']) {
      const M = await lift({ ...calf, settings: { loadFill } }); await M.page.fill('#view input[data-f="w"][data-b="0"][data-s="0"]', '220'); await typed(M, 0, 0); await wait(150); const m = await card(M);
      ok(+m.rows[0].w === 220 && m.rows.slice(1).every(r => +r.w === 190), `5. 220 typed on set 1 and missed (${loadFill}): the rest are at 190`, m.rows.map(r => r.w)); await M.ctx.close();
    }
    const F = await lift({ ...calf, settings: { loadFill: 'fill' } }); await typed(F, 0, 19); await tick(F, 1); await F.page.click('#view [data-act="adjKeep"]'); await wait(150); const f = await card(F);
    ok(f.rows.slice(2).every(r => +r.w === 190), '5. and with Fill In Suggested Loads on', f);
    await F.page.reload(); await wait(700); ok((await card(F)).rows.slice(2).every(r => +r.w === 190), '5. and after the app is opened again', (await card(F)).rows); await F.ctx.close();
  }
  // ---- 5, on. What the app asked is kept by the sets everywhere else it is read: a set above rated again, and Finish.
  if (run(5)) {
    const rate = async (P, k, v) => { await P.page.click(`#view [data-act="rirOpen"][data-b="0"][data-s="${k}"]`); await wait(120); await P.page.click(`#view [data-act="rirPick"][data-b="0"][data-s="${k}"][data-v="${v}"]`); await wait(150); };
    const rated = async (P, k, r, v) => { await type(P, k, r); await rate(P, k, v); await tick(P, k); };
    const asks = async P => { await P.page.click('#view [data-act="finish"]'); await wait(300); return P.ev(() => (document.getElementById('modal').innerText || '').replace(/\s+/g, ' ').slice(0, 200)); };
    const bench = { last: [8, 8, 7, 7] };
    const P = await lift(bench); await rated(P, 0, 10, 5); await rated(P, 1, 10, 5); const a = (await card(P)).rows.map(r => +r.w); await rate(P, 0, 4); const b = (await card(P)).rows.map(r => +r.w);
    ok(a[1] > a[0] && a[2] > a[1] && b.join() === a.join(), '5. raised twice, then the first set rated again: the second raise stands', { a, b });
    await P.ctx.close();
    const E = await lift(bench); await rated(E, 0, 10, 5); await rated(E, 1, 10, 5); await typed(E, 2, 7); await typed(E, 3, 6); await rate(E, 0, 4); await rate(E, 1, 5); const q = await asks(E);
    ok(!/ramp-up/.test(q) && /Session Saved/.test(q), '5. Finish never calls a set the app raised a ramp-up', q); await E.ctx.close();
    const G = await lift(bench); for (const [k, w, r, v] of [[0, 135, 8, 5], [1, 210, 8, 2], [2, 210, 7, 2], [3, 210, 7, 2]]) { await G.page.fill(`#view input[data-f="w"][data-b="0"][data-s="${k}"]`, String(w)); await rated(G, k, r, v); }
    const g = await asks(G); ok(/ramp-up/.test(g) && /135×8/.test(g) && !/210×/.test(g), '5. a light set the lifter typed before the top ones is asked about, a raise offered after it or not', g); await G.ctx.close();
  }
  // ---- 6. Guards.
  if (run(6)) {
    const P = await lift({ ex: 'legPress', rr: [10, 15], last: [12, 12, 12], w: 400 });
    await P.page.fill('#view input[data-f="w"][data-b="0"][data-s="0"]', '410'); await typed(P, 0, 13);
    for (const k of [1, 2]) { await P.page.fill(`#view input[data-f="w"][data-b="0"][data-s="${k}"]`, '400'); await typed(P, k, 12); }
    const c = await card(P); ok(/^24 of 37 reps so far at that load/.test(c.count) && /at 400\slb$/.test(c.target), '6. a heavier set the lifter chose, the rest at the target\'s load, counts as before', c); await P.ctx.close();
    // A load the lifter goes down to alone is theirs: the target stays, and its count.
    const R = await lift(); await R.page.fill('#view input[data-f="w"][data-b="0"][data-s="0"]', '180'); await typed(R, 0, 8); const r = await card(R);
    ok(/30\+ reps over 4 sets at 210\slb$/.test(r.target) && /^Nothing logged at 210/.test(r.count), '6. a set the lifter did lighter by choice leaves the target as it was', r); await R.ctx.close();
  }
  // ---- 9. Sets the app brought down (2.97): the target says the load they are at, and nothing counts toward the one they left.
  if (run(9)) {
    const Q = await lift(); await typed(Q, 0, 3); const q = await card(Q), low = +q.rows[1].w;
    ok(low < 210 && new RegExp(`^Today: down to ${low}\\slb$`).test(q.target) && marks(q) === '|||' && !q.count, '9. a first set too heavy: the target says the load the next sets are brought down to, with no count toward the one it left', q);
    await Q.page.click('#view [data-act="adjKeep"]'); await wait(150); const k = await card(Q);
    ok(/30\+ reps over 4 sets at 210\slb$/.test(k.target) && /^3 of 30/.test(k.count) && k.rows.slice(1).every(x => +x.w === 210), '9. "Keep 210 lb" brings the target and its count back', k); await Q.ctx.close();
    const S = await lift(); await typed(S, 0, 3); for (const i of [1, 2, 3]) await typed(S, i, 8);
    await S.page.evaluate(() => { const o = document.querySelector('#blk-0 [data-act="bOpen"]'); if (o) o.click(); }); await wait(150);
    const e = await card(S); ok(/^Today: down to \d+\slb$/.test(e.target) && !e.count, '9. every set done there: it still says so, never "of 30"', e);
    const g = await S.ev(() => { const L = window.__ironlog, b = L.state.draft.ex[0]; return L.savedEx(b).goal; });
    ok(g && g.kind === 'reps' && g.r === 30, '9. a guard: what was asked is saved as it was, so next time reads it', g); await S.ctx.close();
    const D = await lift({ ex: 'dbBench', w: 80, width: 320 }); await typed(D, 0, 3); const c = await card(D);
    const fits = await D.ev(() => document.documentElement.scrollWidth <= innerWidth);
    ok(/^Today: down to \d+\slb per dumbbell$/.test(c.target) && fits, '9. dumbbells, at 320 px: "down to" with what the load covers, and the page fits', { ...c, fits }); await D.ctx.close();
    const Z = await lift({ ex: 'ohCableExt', w: 10 }); await typed(Z, 0, 1); const z = await card(Z);
    ok(z.rows.slice(1).every(x => +x.w === 10) && !/down to/.test(z.target), '9. a cable at its first pin, 10 lb, and one rep done: the next sets stay at 10, never 0 lb', z); await Z.ctx.close();
  }
  // ---- 7. Seen in every look.
  if (run(7)) {
    for (const [width, rir] of [[390, 'on'], [390, 'off'], [320, 'on'], [320, 'off']]) {
      const P = await lift({ width, rir, settings: { rirMode: rir }, last: [12, 12, 11, 10], rr: [8, 15] });
      const LOOKS = [...['blue', 'volt', 'ember', 'pink', 'violet', 'cyan', 'red'].flatMap(a => [['dark', '', a], ['light', '', a]]), ['dark', 'sunset', 'ember'], ['light', 'sunset', 'ember']];
      for (const [theme, style, accent] of width === 390 && rir === 'on' ? LOOKS : LOOKS.slice(0, 1)) {
        const look = `${width} px, RIR ${rir}, ${style || accent} ${theme}`;
        const m = await P.ev(([theme, style, accent]) => {
          const H = document.documentElement; H.dataset.theme = theme; H.dataset.accent = accent; if (style) H.dataset.style = style; else delete H.dataset.style;
          const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d', { willReadFrequently: true });
          const rgb = (...cs) => { cx.clearRect(0, 0, 1, 1); for (const c of cs) { cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); } return [...cx.getImageData(0, 0, 1, 1).data].slice(0, 3); };
          const lum = c => { const [r, g, b] = c.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
          const ratio = (a, b) => { const x = lum(a), y = lum(b); return Math.round((Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) * 100) / 100; };
          const row = document.querySelectorAll('#blk-0 .sg:not(.head)')[3], i = row.querySelector('[data-f="r"]'), x = row.querySelector('.xrep');
          const under = []; for (let e = i; e; e = e.parentElement) under.unshift(getComputedStyle(e).backgroundColor); const bg = rgb('#000', ...under);
          const f = i.getBoundingClientRect(), q = x && x.getBoundingClientRect();
          return { look: { ...H.dataset }, gray: ratio(rgb(getComputedStyle(i, '::placeholder').color), bg), more: x && ratio(rgb(getComputedStyle(x).color), bg), inside: q && q.left - (f.left + f.width / 2) >= 0 && q.right <= f.right - 1 && q.top >= f.top && q.bottom <= f.bottom, field: Math.round(f.width), mark: q && [q.left - f.left, q.right - f.left].map(Math.round), side: document.documentElement.scrollWidth <= innerWidth };
        }, [theme, style, accent]);
        ok(m.gray >= 4.5 && m.more >= 4.5, `7. ${look}: the gray numbers and the mark reach 4.5:1`, m);
        ok(m.inside && m.side, `7. ${look}: the mark is inside its field, after the number`, m);
      }
      if (process.env.ONEASK_SHOTS) await P.page.screenshot({ path: `${process.env.ONEASK_SHOTS}/${width}-${rir}.png` });
      await P.ctx.close();
    }
  }
  // ---- 8. The rule on random workouts.
  if (run(8)) {
    const walks = +(process.env.ONEASK_WALKS || 40), seed0 = +(process.env.ONEASK_SEED || 1);
    const P = await open(FILE, { w: 390, h: 844, rir: 'on', setup: ctx => ctx.addInitScript(CLOCK) });
    const out = await P.page.evaluate(async ([walks, seed0]) => {
      const L = window.__ironlog, LB = 0.45359237, bad = {}, seen = { steps: 0, raised: 0, down: 0, kept: 0, typed: 0, missed: 0, reopened: 0, keptAfterMiss: 0 };
      const note = (k, x) => { (bad[k] = bad[k] || []).push(x); };
      const rest = () => new Promise(r => setTimeout(r, 0));
      const num = t => { const m = /(\d+(?:\.\d+)?)/.exec(t || ''); return m ? +m[1] : null; };
      for (const k of ['installLater', 'tipWake', 'rirTip']) localStorage.setItem(L.KEY + '.' + k, '1');
      const LIFTS = [['bench', 6, 10, 210], ['standCalf', 10, 15, 190], ['bbCurl', 8, 12, 70], ['backSquat', 5, 8, 275], ['legPress', 10, 15, 400]];
      const begin = (seed, fill) => {
        const [ex, lo, hi, w] = LIFTS[seed % LIFTS.length]; const S = L.state; S.draft = null;
        Object.assign(S.settings, { onboarded: true, unit: 'lb', autoDone: false, timerMode: 'off', rirMode: 'on', rirAsk: false, loadFill: fill ? 'fill' : 'grey' });
        S.routines = [{ id: 'R1', name: 'M', schedule: 'weekly', days: [{ id: 'D1', name: 'Day', items: [{ uid: 'u1', exId: ex, sets: 5, repMin: lo, repMax: hi, rir: 2, rest: 120, ss: null }] }] }]; S.activeRoutineId = 'R1';
        S.sessions = ['2026-10-19', '2026-10-26'].map((date, i) => ({ id: 'h' + i, date, dayIdx: 0, dayId: 'D1', dayName: 'Day', routineId: 'R1', notes: '', ex: [{ exId: ex, rr: [lo, hi], sets: [2, 1, 1, 0, 0].map(k => ({ w: w * LB, r: Math.min(hi - 1, lo + k), rir: 2 })) }] }));
        L.state = L.normalize(S); L.invalidate(); L.ui.modal = null; L.ui.tab = 'today'; L.render();
        document.querySelector('#view .hero [data-act="startSession"]:not([data-light="1"])').click(); return { lo, hi, w };
      };
      const $ = q => document.querySelector(q);
      const cell = (f, k) => $(`#view input[data-f="${f}"][data-b="0"][data-s="${k}"]`);
      const put = (f, k, v) => { const i = cell(f, k); i.focus(); i.value = String(v); i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); i.blur(); };
      const tap = q => { const b = $(q); if (b) b.click(); return !!b; };
      const yes = () => { for (let k = 0; k < 3 && L.ui.modal; k++) if (!tap('#modal [data-act="mOk"]')) L.ACT.mClose(); };
      const look = () => {
        tap('#blk-0 [data-act="bOpen"]'); // every set ticked closes the exercise; a tap opens it, as a lifter's would
        const b = L.state.draft.ex[0], line = ($('#blk-0 .adjline') || {}).innerText || '';
        return { rows: b.sets.map((x, k) => { const i = cell('w', k); return { w: num(i.value || i.placeholder), done: !!x.done, typed: i.value !== '' }; }), target: $('#blk-0 .hint b').innerText, next: line ? num(/Next sets: (?:\d+ reps at )?([\d.]+)/.exec(line)[1]) : null, keep: /Keep ([\d.]+)/.test(line) ? num(/Keep ([\d.]+)/.exec(line)[1]) : null, count: ($('#tp-0') || {}).innerText || '' };
      };
      const walk = async (seed, fill) => {
        let s = seed * 7919 + 13; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, pick = (a, b) => a + Math.floor(rnd() * (b - a + 1));
        const { lo, hi, w } = begin(seed, fill); const trail = [], shown = []; const mine = new Map(); // loads the lifter typed on rows still open
        const B = () => L.state.draft.ex[0];
        for (let step = 0; step < 11; step++) {
          const before = look(), open = before.rows.findIndex(r => !r.done), dn = before.rows.flatMap((r, k) => (r.done ? [k] : [])); const a = rnd(); let what = '', asked = false;
          // The same choices whatever the setting, so the two walks can be laid side by side.
          const r1 = rnd(), r2 = rnd(), at = dn.length ? dn[Math.floor(r1 * dn.length)] : -1;
          if (a < 0.5 && open >= 0) { const r = r1 < 0.3 ? hi + 3 + Math.floor(r2 * 4) : r1 < 0.38 ? 0 : r1 < 0.48 ? Math.max(1, lo - 4) : lo + Math.floor(r2 * (hi - lo + 1)); what = `set ${open + 1}: ${before.rows[open].w} x ${r}`; if (!r) seen.missed++; put('r', open, r); tap(`#view [data-act="sDone"][data-b="0"][data-s="${open}"]`); mine.delete(B().sets[open].rid); }
          else if (a < 0.6 && before.keep != null) { what = `Keep ${before.keep}`; if (B().sets[dn[dn.length - 1]].r === 0) seen.keptAfterMiss++; tap('#view [data-act="adjKeep"]'); seen.kept++; }
          else if (a < 0.7 && open >= 0) { const v = r1 < 0.5 ? w : w + 5 * pick(-3, 6); what = `type ${v} on set ${open + 1}`; put('w', open, v); mine.set(B().sets[open].rid, v); seen.typed++; }
          else if (a < 0.8 && at >= 0) { const v = Math.floor(r2 * 6); what = `rate set ${at + 1} ${v}`; tap(`#view [data-act="rirOpen"][data-b="0"][data-s="${at}"]`); await rest(); tap(`#view [data-act="rirPick"][data-b="0"][data-s="${at}"][data-v="${v}"]`); }
          else if (a < 0.88 && at >= 0) { what = `untick and tick set ${at + 1}`; tap(`#view [data-act="sDone"][data-b="0"][data-s="${at}"]`); await rest(); yes(); tap(`#view [data-act="sDone"][data-b="0"][data-s="${at}"]`); }
          else if (a < 0.91) { what = 'the app opened again'; L.state = L.normalize(JSON.parse(JSON.stringify(L.state))); L.invalidate(); L.render(); seen.reopened++; }
          else if (a < 0.93 && before.rows.length > 3) { what = '− Set'; tap('#view [data-act="sDel"][data-b="0"]'); asked = !!L.ui.modal; }
          else if (a < 0.96) { what = '+ Set'; tap('#view [data-act="sAdd"][data-b="0"]'); }
          else if (at >= 0) { const v = lo + Math.floor(r2 * 3); what = `correct set ${at + 1} to ${v}`; put('r', at, v); }
          await rest(); yes(); await rest(); if (!what) continue;
          trail.push(what); seen.steps++;
          const c = look(), ahead = c.rows.findIndex(r => !r.done), next = ahead < 0 ? null : c.rows[ahead].w; shown.push(c.rows.map(r => r.w).join(' '));
          const say = () => ({ seed, fill, trail: trail.join(' > '), rows: c.rows.map(r => (r.done ? '' : '(') + r.w + (r.done ? '' : ')')).join(' '), target: c.target, next: c.next, count: c.count });
          if (c.next != null) { if (c.next > w) seen.raised++; else seen.down++; }
          for (const [rid, v] of mine) { const k = B().sets.findIndex(x => x.rid === rid); if (k < 0 ? !asked : c.rows[k].w !== v) note('a load the lifter typed stays as typed', say()); if (k < 0) mine.delete(rid); }
          // The rows still to come are at one load, but where the lifter typed one: it is theirs, and the rows under it follow.
          if (/^Keep/.test(what)) { let want = before.keep; c.rows.forEach((r, k) => { if (r.done) return; if (mine.has(B().sets[k].rid)) want = r.w; else if (r.w !== want) note('Keep puts every set still to come at the load it names', say()); }); }
          if (c.next != null && !c.rows.some(r => !r.done && r.w === c.next)) note('the next sets\' line names a load a set to come is at', say());
          const now = /, now ([\d.]+)/.exec(c.target); if (now && +now[1] !== next) note('the target names the load the next set is at', say());
          const down = /down to ([\d.]+)/.exec(c.target), lastDone = c.rows.filter(r => r.done).slice(-1)[0];
          if (down && !(+down[1] < w && +down[1] === (next ?? lastDone.w) && !c.count.trim().match(/^\d+ of/))) note('a target brought down names the load the sets are at, under its own, and counts nothing toward that', say());
          if (!down && !now && !/or heavier$/.test(c.target) && !new RegExp(`${w}\\s?lb`).test(c.target)) note('the target names its own load otherwise', say());
          const reps = t => (/^(?:Beaten: )?(\d+)/.exec(t) ? +/^(?:Beaten: )?(\d+)/.exec(t)[1] : 0);
          // Once a set is done at a load the app raised it to: before that, a raise turned down leaves the target as it was, its range's top and all.
          const took = B().sets.some(x => x.done && x.sg && x.sg[0] > w * LB + 0.01 && x.w > w * LB + 0.01);
          if (took && /^(Keep|rate|untick)/.test(what) && reps(c.count) < reps(before.count)) note('with a set done at a raised load, rating a set, ticking it again or Keep takes back no rep already counted', { ...say(), was: before.count });
        }
        const rows = look().rows, stored = B().sets.map(x => x.done && Math.round(x.w / LB * 100) / 100);
        rows.forEach((r, k) => { if (r.done && Math.abs(stored[k] - r.w) > 0.02) note('a set is saved at the load its row shows', { seed, fill, k, r, stored }); });
        return { shown, trail };
      };
      for (let k = seed0; k < seed0 + walks; k++) {
        const g = await walk(k, false), f = await walk(k, true);
        const at = g.shown.findIndex((x, i) => x !== f.shown[i]); if (at >= 0) note('loads filled in are the ones shown in gray', { seed: k, trail: g.trail.slice(0, at + 1).join(' > '), gray: g.shown[at], filled: f.shown[at], ft: f.trail[at] });
      }
      return { bad, seen };
    }, [walks, seed0]);
    for (const m of ['a load the lifter typed stays as typed', 'Keep puts every set still to come at the load it names', 'the next sets\' line names a load a set to come is at', 'the target names the load the next set is at', 'a target brought down names the load the sets are at, under its own, and counts nothing toward that', 'the target names its own load otherwise', 'with a set done at a raised load, rating a set, ticking it again or Keep takes back no rep already counted', 'a set is saved at the load its row shows', 'loads filled in are the ones shown in gray']) ok(!out.bad[m], `8. ${m}`, { n: (out.bad[m] || []).length, first: (out.bad[m] || []).sort((a, b) => a.trail && b.trail ? a.trail.length - b.trail.length : 0).slice(0, 2) });
    if (process.env.ONEASK_SEED) console.log(JSON.stringify(out.seen));
    ok(out.seen.raised > walks / 4 && out.seen.down > walks / 10 && out.seen.kept > walks / 10 && out.seen.typed > walks / 4 && out.seen.missed > walks / 4 && out.seen.reopened > walks / 10, '8. the walks met raises, loads brought down, Keep, loads typed, sets missed and the app opened again', out.seen);
    ok(!P.errs || !P.errs.length, '8. no page errors', P.errs); await P.ctx.close();
  }
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL', e.stack); process.exit(1); });
