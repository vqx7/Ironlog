// The next load (2.97; nextload.ts and engine.ts): one step up, half of one where a whole one is too big, down where a load
// is too heavy, about 10% off where a lift is stuck, and else the same load. A feature suite (CLAUDE.md, Tests), its
// expected loads worked out here from the rules (docs/RULES.md; docs/EVIDENCE.md), never read from the app. Every section
// but the guards, named so, fails on the build before (`node tests/nextload.js baselines/r154.html`).
//   1  Every set at the top: the usual step; half where a whole step lands 3 or more reps under the range, or where a whole
//      step was taken before and had to be taken back; no step where there is no half, reps to 30, then harder reps.
//   2  Too heavy: every set short of what was asked and of the range twice in a row, or once by 3 reps at a load just
//      stepped up to; one bad day at a load done before is not, nor a workout left early, nor one with a set in the range.
//   3  One number of reps missed three workouts in a row: about 10% off, then the usual steps back, never past the old load,
//      and the lift is not called stalled on the way.
//   4  A stalled lift on a rep range: "Back Off" on its card, by taps: what it says, its Undo, the next workouts' targets;
//      not on a lift that isn't stalled, on one number of reps, once a set is done, or on a lighter day.
//   5  A hold by the same rules, in seconds.
//   6  26 weeks of lifters who do what is asked (NEXTLOAD_PART=1/4 runs a part): none stuck past three workouts on one
//      number of reps (where no load is near a tenth off, none with not one set at the reps), none asked for a load their equipment hasn't, none ending under where they began.
//   7  About a tenth off, one rule for a deload, a lighter day and a first session back: 25 loads worked out by hand.
// NEXTLOAD_ONLY=1,6 runs some sections.
const { open } = require('./h');
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 1200) : ''); } else console.log('ok  ', m); return !!c; };
const FILE = process.argv[2] || 'index.html';
const ONLY = process.env.NEXTLOAD_ONLY ? process.env.NEXTLOAD_ONLY.split(',') : null;
const run = n => !ONLY || ONLY.includes(String(n));
const wait = ms => new Promise(r => setTimeout(r, ms));
const TODAY = '2026-12-07';

/* One lift's workouts, a week apart, the last a week ago, each [load in lb, reps of each set], or [load, reps, 'left'] for
   one left early; and what is asked today: the load in lb, the goal and the words. */
const asks = (P, cases) => P.page.evaluate(([cases, TODAY]) => {
  const L = window.__ironlog, LB = 0.45359237, base = JSON.parse(JSON.stringify(L.state));
  return cases.map(([id, [sets, lo, hi], log, opts]) => {
    const s = JSON.parse(JSON.stringify(base)); s.draft = null; s.settings.unit = 'lb'; s.settings.rirMode = 'off'; s.bodyweights = [{ id: 'bw', date: '2026-10-01', kg: 180 * LB }];
    s.sessions = log.map(([w, rs], i) => ({ id: 'k' + i, date: new Date(Date.parse(TODAY + 'T12:00:00Z') - (log.length - i) * 7 * 864e5).toISOString().slice(0, 10), dayIdx: 0, dayId: 'A', dayName: 'x', routineId: 'R1', notes: '', ex: [{ exId: id, rr: [lo, hi], ps: sets, sets: rs.map(r => ({ w: w * LB, u: 'lb', r, rir: null })) }] }));
    L.state = L.normalize(s); L.invalidate();
    const q = L.suggest(id, { sets, repMin: lo, repMax: hi, rir: 1, rest: 90 }, opts || {}), t = q.tgt || {};
    return { w: q.w == null ? null : Math.round((q.w / LB) * 100) / 100, kind: t.kind, min: t.repMin, total: t.total, to: t.to ? Math.round(t.to / LB) : null, build: q.buildTo || null, text: q.text.replace(/^Last \([^)]*\): [^.]*\. /, '') };
  });
}, [cases, TODAY]);
/** Each case: what it is, the lift, its plan, its workouts, what must be asked, and how it is asked (a deload), if not as usual. */
async function table(P, list) {
  const got = await asks(P, list.map(([, id, plan, log, , opts]) => [id, plan, log, opts]));
  list.forEach(([what, , , , want], i) => ok(want(got[i]), what, got[i]));
}
const same = (n, w, r) => Array.from({ length: n }, () => [w, r]);

(async () => {
  const P = await open(FILE, { clock: TODAY + 'T10:00:00', rir: 'hide' });
  // ---- 1. Every set at the top of the range.
  if (run(1)) await table(P, [
    ['1. a guard: bench 5 x 5 at 225 lb goes up the usual 10', 'bench', [5, 5, 5], [[205, [5, 5, 5, 5, 5]], [215, [5, 5, 5, 5, 5]], [225, [5, 5, 5, 5, 4]], [225, [5, 5, 5, 5, 5]]], a => a.w === 235 && a.min === 5],
    // 65 x 5 is an estimate of 75.8 lb: at 75 there is no rep left in it, at 70 there are 2.5, within 3 of the 5.
    ['1. a press of 65 lb x 5: 5 lb more, as 10 would land under one rep', 'ohp', [3, 5, 5], [[60, [5, 5, 5]], [65, [4, 5, 5]], [65, [5, 5, 5]], [65, [5, 5, 5]]], a => a.w === 70 && a.min === 5],
    ['1. bench 185 x 8, down from 195 after two short workouts there: 5 lb more this time', 'bench', [3, 6, 8], [[185, [8, 8, 8]], [195, [4, 4, 3]], [195, [4, 4, 3]], [185, [7, 7, 7]], [185, [8, 8, 8]]], a => a.w === 190],
    // 10 lb x 15 is an estimate of 15 lb: nothing for 15 lb, and dumbbells 5 lb apart have no half. For 9 reps at 15, 28 at 10.
    ['1. a lateral raise at 10 lb x 15 on 12-15, dumbbells 5 lb apart: it stays, building to 28', 'dbLateral', [3, 12, 15], [[10, [12, 12, 12]], [10, [13, 13, 12]], [10, [14, 14, 13]], [10, [15, 15, 15]]], a => a.w === 10 && a.kind === 'reps' && a.build === 28],
    ['1. the same at 10 lb x 20: it still stays, never "15 lb for 3+"', 'dbLateral', [3, 12, 15], [[10, [12, 12, 12]], [10, [15, 15, 15]], [10, [18, 18, 18]], [10, [20, 20, 20]]], a => a.w === 10 && a.build === 28],
    ['1. a guard: at 10 lb x 30 the step fits, and is taken', 'dbLateral', [3, 12, 15], [[10, [12, 12, 12]], [10, [15, 15, 15]], [10, [25, 25, 25]], [10, [30, 30, 30]]], a => a.w === 15],
    // 5 lb x 30 is an estimate of 10 lb: nothing for 10 lb even then.
    // A stack is taken to move 10 lb, but this log holds 20 and 25: it moves 5 (NEW-422).
    ['1. a cable raise at 25 lb x 20 on 12-20, 20 lb before it: the next is 30, so one rep more first, not five', 'cableLateral', [3, 12, 20], [[20, [18, 18, 17]], [20, [20, 20, 20]], [25, [16, 15, 15]], [25, [20, 20, 20]]], a => a.w === 25 && a.build === 21 && /next step, 5\slb/.test(a.text)],
    ['1. its deload: 20 lb, the lighter of two as near nine tenths, not 15', 'cableLateral', [3, 12, 20], [[20, [18, 18, 17]], [20, [20, 20, 20]], [25, [16, 15, 15]], [25, [20, 20, 20]]], a => a.w === 20, { deload: true }],
    ['1. at 5 lb x 30, where the next pair is still out of reach: harder reps, no step', 'dbLateral', [3, 12, 15], [[5, [15, 15, 15]], [5, [20, 20, 20]], [5, [25, 25, 25]], [5, [30, 30, 30]]], a => a.w === 5 && /slow|harder|pause/i.test(a.text)]
  ]);
  // One number to build to: whoever reaches it gets the load, not a higher number (20 lb curls on 8-12: 13, then 15 once there).
  if (run(1)) {
    const moved = await P.page.evaluate(TODAY => {
      const L = window.__ironlog, LB = 0.45359237, base = JSON.parse(JSON.stringify(L.state)), out = { built: 0, moved: [] };
      base.draft = null; base.settings.unit = 'lb'; base.settings.rirMode = 'off'; base.bodyweights = [{ id: 'bw', date: '2026-06-01', kg: 180 * LB }];
      const LIFTS = { dbCurl: [10, 15, 20, 25, 30, 40], dbLateral: [5, 10, 15, 20, 25], cableLateral: [10, 20, 30, 40], latPulldown: [60, 100, 150], bbCurl: [45, 55, 70, 95], ohp: [45, 65, 95], bench: [95, 135, 225], dbBench: [20, 40, 80], legExt: [50, 100], pullup: [0, 10, 25] };
      for (const [id, ws] of Object.entries(LIFTS)) for (const w of ws) for (const [lo, hi] of [[5, 5], [3, 5], [5, 8], [6, 10], [8, 12], [12, 15], [12, 20]]) for (const before of [0, 1, 3]) {
        // All sets alike, a week apart, `before` workouts on the way up to the top of the range, then each one rep more until the number is reached.
        const log = []; for (let k = before; k > 0; k--) log.push(Math.max(lo, hi - k)); log.push(hi);
        let goal = null; const path = [];
        for (let k = 0; k < 20; k++) {
          const s = JSON.parse(JSON.stringify(base));
          s.sessions = log.map((r, i) => ({ id: 'k' + i, date: new Date(Date.parse(TODAY + 'T12:00:00Z') - (log.length - i) * 7 * 864e5).toISOString().slice(0, 10), dayIdx: 0, dayId: 'A', dayName: 'x', routineId: 'R1', notes: '', ex: [{ exId: id, rr: [lo, hi], ps: 3, sets: [r, r, r].map(r => ({ w: w * LB, u: 'lb', r, rir: null })) }] }));
          L.state = L.normalize(s); L.invalidate(); const q = L.suggest(id, { sets: 3, repMin: lo, repMax: hi, rir: 1, rest: 90 }, {}), last = log[log.length - 1];
          path.push(`${last} done: ${Math.round((q.w / LB) * 10) / 10} lb, ${q.buildTo || 'no number'}`);
          if (Math.abs(q.w - w * LB) > 1e-6 || !q.buildTo) break;
          if (goal == null) out.built++; else if (q.buildTo > goal) { out.moved.push([id, w, `${lo}-${hi}`, path]); break; }
          goal = q.buildTo; log.push(k % 2 ? Math.max(goal, last + 1) : last + 1);
        }
      }
      return out;
    }, TODAY);
    ok(moved.built > 300 && !moved.moved.length, `1. the number of reps to build to before a load never goes up once reached: ${moved.built} lifts building, ${moved.moved.length} moved`, moved.moved.slice(0, 3));
  }
  // ---- 2. Too heavy.
  if (run(2)) await table(P, [
    ['2. a guard: one bad day, 195 x 5 where 6s were done: the target stays, 18 at 195 to beat', 'bench', [3, 6, 8], [[185, [8, 8, 8]], [195, [6, 6, 6]], [195, [6, 6, 6]], [195, [5, 5, 5]]], a => a.w === 195 && a.total === 18],
    // 195 x 4 is an estimate of 221 lb: 178 for 6 with one in reserve and its last set's rep, so 175. But 185 was done.
    ['2. 195 x 4 twice in a row on 6 to 8, after 185 x 8, 8, 8: down to 185, the load done, not to the 175 of the estimate', 'bench', [3, 6, 8], [[185, [8, 8, 8]], [195, [7, 7, 6]], [195, [4, 4, 4]], [195, [4, 4, 3]]], a => a.w === 185 && a.min === 6],
    ['2. a guard: the same with nothing done under 195: down to 175', 'bench', [3, 6, 8], [[195, [7, 7, 6]], [195, [7, 6, 6]], [195, [4, 4, 4]], [195, [4, 4, 3]]], a => a.w === 175 && a.min === 6],
    ['2. a guard: then 185 x 4, 4, 4 as well, so 185 is done no more: the estimate decides, under 185', 'bench', [3, 6, 8], [[185, [8, 8, 8]], [195, [4, 4, 4]], [195, [4, 4, 3]], [185, [4, 4, 4]]], a => a.w < 175 && a.w >= 155 && a.min === 6],
    ['2. 195 x 3, 3, 3, then 5, 5, 4, more than was asked: not lowered, and 6 in every set, never one rep more than a bad day', 'bench', [3, 6, 8], [[185, [8, 8, 8]], [195, [7, 7, 6]], [195, [3, 3, 3]], [195, [5, 5, 4]]], a => a.w === 195 && a.kind === 'load' && a.min === 6],
    ['2. 195 x 3 the first time after 185 x 8, 8, 8: back to 185 at once', 'bench', [3, 6, 8], [[185, [7, 7, 7]], [185, [8, 8, 7]], [185, [8, 8, 8]], [195, [3, 3, 3]]], a => a.w === 185 && a.min === 6],
    ['2. overhead press 95 x 8, 8, 8, then 100 x 3, 3, 3: back to 95', 'ohp', [3, 6, 8], [[95, [7, 7, 7]], [95, [8, 8, 7]], [95, [8, 8, 8]], [100, [3, 3, 3]]], a => a.w === 95],
    ['2. a guard: 195 x 4 the first time after 185, 2 short of 6: 195 again', 'bench', [3, 6, 8], [[185, [7, 7, 7]], [185, [8, 8, 7]], [185, [8, 8, 8]], [195, [4, 4, 3]]], a => a.w === 195],
    ['2. a guard: a load done before is not one just stepped up to: 195 x 3 after a day at 185, 6s at 195 before it: 195 again', 'bench', [3, 6, 8], [[195, [7, 7, 7]], [195, [7, 7, 7]], [185, [8, 8, 8]], [195, [3, 3, 3]]], a => a.w === 195],
    ['2. a guard: a new lift, 32.5 lb x 9, 8, 8, then a bad day of 5, 5, 5: its second workout lowers nothing', 'hammer', [3, 8, 12], [[32.5, [9, 8, 8]], [32.5, [5, 5, 5]]], a => a.w === 32.5 && a.total === 25],
    ['2. a guard: a new lift, 32.5 lb x 5, 5, 5 on 8 to 12, never done there: lighter at once', 'hammer', [3, 8, 12], [[32.5, [5, 5, 5]]], a => a.w < 32.5 && a.min === 8],
    ['2. a guard: short twice, the second left early: leaving early is not failing', 'bench', [3, 6, 8], [[185, [8, 8, 8]], [195, [7, 6, 6]], [195, [5, 5, 5]], [195, [5]]], a => a.w === 195],
    ['2. short twice, then two sets of the range done in a workout left early: 195 stays', 'bench', [3, 6, 8], [[185, [8, 8, 8]], [195, [6, 6, 6]], [195, [4, 4, 4]], [195, [4, 4, 4]], [195, [7, 6]]], a => a.w === 195]
  ]);
  // ---- 3. Stuck on one number of reps, then back.
  if (run(3)) {
    const short = w => [[w - 5, [10, 10, 10]], [w, [10, 10, 9]], [w, [10, 10, 9]], [w, [10, 10, 9]]];
    const S = [[185, [5, 5, 5, 5, 5]], [195, [5, 5, 5, 4, 4]], [195, [5, 5, 5, 4, 3]], [195, [5, 5, 4, 4, 4]]];
    await table(P, [
      ['3. 5 x 5 at 195 with reps missed three workouts in a row: down to 175, a rule of thumb, to get back to 195', 'bench', [5, 5, 5], S, a => a.w === 175 && a.min === 5 && a.to === 195 && /three workouts in a row.*[Dd]own to 175\slb.*a rule of thumb/i.test(a.text)],
      ['3. a guard: two workouts in a row are not three', 'bench', [5, 5, 5], S.slice(0, 3), a => a.w === 195],
      ['3. a guard: the third left early, with a rep missed: not three', 'bench', [5, 5, 5], [...S.slice(0, 3), [195, [5, 4]]], a => a.w === 195],
      // At 180 lb, 225 lb moved: a tenth off is 202.5, 22.5 lb of it added, 20 on the lift's steps.
      ['3. a pull-up at 45 lb on 5 x 5, stuck: 10% of the whole load, bodyweight with it', 'pullup', [5, 5, 5], [[35, [5, 5, 5, 5, 5]], [45, [5, 5, 4, 4, 4]], [45, [5, 5, 4, 4, 4]], [45, [5, 5, 4, 4, 4]]], a => a.w === 20 && a.to === 45],
      // About 10% off is the load nearest it, never one far under: 49.5 is 50 on a bar, 58.5 is 60, and 27 is 25 on dumbbells 5 lb apart.
      ['3. a 55 lb press on 3 x 10, a rep short three times: 50, not 45', 'ohp', [3, 10, 10], short(55), a => a.w === 50 && a.to === 55],
      ['3. a 65 lb press: 60, not 55', 'ohp', [3, 10, 10], short(65), a => a.w === 60 && a.to === 65],
      ['3. 30 lb dumbbell curls: 25', 'dbCurl', [3, 10, 10], short(30), a => a.w === 25 && a.to === 30],
      ['3. 25 lb lateral raises: 20, the lighter of two loads as near a tenth off', 'dbLateral', [3, 10, 10], short(25), a => a.w === 20 && a.to === 25],
      // Where the next load down is further from it than staying is, there is nothing about 10% off: the reps go on being built.
      ...[['dbLateral', 10], ['dbLateral', 15], ['dbLateral', 20], ['ohCableExt', 20]].map(([id, w]) => [`3. ${id} at ${w} lb, whose next load down is more than a fifth off: it stays, to beat the 29 reps done`, id, [3, 10, 10], short(w), a => a.w === w && a.kind === 'reps' && a.total === 29]),
      // None near it, and no set has made the reps in three workouts: the load is too heavy, however slowly the sets are getting better.
      ['3. 15 lb dumbbells on 5 x 5, not one set at 5 in three workouts, each a little better: back to 10', 'dbLateral', [5, 5, 5], [[10, [5, 5, 5, 5, 5]], [15, [3, 3, 2, 2, 1]], [15, [4, 3, 3, 2, 2]], [15, [4, 4, 3, 2, 2]]], a => a.w === 10 && a.min === 5 && /stopped at 4 reps/.test(a.text)],
      ['3. a guard: one set at 5 in the last of them, and it stays', 'dbLateral', [5, 5, 5], [[10, [5, 5, 5, 5, 5]], [15, [3, 3, 2, 2, 1]], [15, [4, 3, 3, 2, 2]], [15, [5, 4, 3, 2, 2]]], a => a.w === 15],
      // A cable or a machine has no load under its first pin: a lighter one is that, never 0 lb.
      ...[['deload', { deload: true }], ['light', { light: true }]].flatMap(([k, o]) => [['ohCableExt', 10], ['machPress', 10], ['ohCableExt', 5]].map(([id, w]) => [`3. ${id} at ${w} lb on a ${k} day: ${w}, not 0`, id, [3, 8, 12], [[w, [10, 10, 10]], [w, [11, 10, 10]]], a => a.w === w, o]))
    ]);
    // Done as asked, each workout as Finish keeps it: up by the usual 10 to 195, then by 5, as the 10 from 185 had to be taken back.
    const way = await P.page.evaluate(([S, TODAY]) => {
      const L = window.__ironlog, LB = 0.45359237, s = JSON.parse(JSON.stringify(L.state)); s.draft = null; s.settings.unit = 'lb'; s.settings.rirMode = 'off';
      const plan = { sets: 5, repMin: 5, repMax: 5, rir: 1, rest: 90 }, day = k => new Date(Date.parse(TODAY + 'T12:00:00Z') + (k - 10) * 7 * 864e5).toISOString().slice(0, 10);
      const kept = [], put = (k, ex) => kept.push({ id: 'k' + k, date: day(k), dayIdx: 0, dayId: 'A', dayName: 'x', routineId: 'R1', notes: '', ex: [{ ...ex, ps: 5 }] });
      S.forEach(([w, rs], k) => put(k, { exId: 'bench', rr: [5, 5], sets: rs.map(r => ({ w: w * LB, u: 'lb', r, rir: null })) }));
      const out = [];
      for (let k = S.length; k < 10; k++) {
        L.state = L.normalize(JSON.parse(JSON.stringify({ ...s, sessions: kept }))); L.invalidate();
        const b = L.newBlock('bench', { ...plan }, { before: day(k) });
        out.push([Math.round(b.sw / LB), !!(L.IDX().exStats.bench || {}).stalled]);
        b.sets.forEach(x => { x.w = b.sw; x.u = 'lb'; x.r = 5; x.rir = null; x.done = true; }); put(k, L.savedEx(b));
      }
      return out;
    }, [S, TODAY]);
    ok(way.map(x => x[0]).join() === '175,185,195,200,205,210', '3. every set done from there: 185, then 195, then 5 lb at a time', way);
    ok(!way.slice(1).some(x => x[1]), '3. a guard: the lift is not called stalled on the way back', way);
  }
  await P.ctx.close(); await P.browser.close();

  // ---- 4. "Back Off" on a stalled lift, by taps.
  if (run(4)) {
    const CLOCK = `(()=>{const R=Date;let off=new R('${TODAY}T10:00:00').getTime()-R.now();window.__setClock=t=>{off=new R(t).getTime()-R.now();};class D extends R{constructor(...a){if(a.length)super(...a);else super(R.now()+off);}static now(){return R.now()+off;}}window.Date=D;})();`;
    const lift = async ({ rr = [6, 10], log, light = false, sets = 3, w = 390, id = 'bench' }) => {
      const Q = await open(FILE, { w, h: 844, rir: 'off', setup: ctx => ctx.addInitScript(CLOCK) });
      await Q.page.evaluate(([rr, log, sets, TODAY, id]) => {
        const L = window.__ironlog, S = L.state, LB = 0.45359237;
        Object.assign(S.settings, { onboarded: true, unit: 'lb', autoDone: false, timerMode: 'off', rirMode: 'off', loadFill: 'grey' });
        S.routines = [{ id: 'R1', name: 'M', schedule: 'weekly', days: [{ id: 'D1', name: 'Day', items: [{ uid: 'u1', exId: id, sets, repMin: rr[0], repMax: rr[1], rir: 2, rest: 120, ss: null }] }] }]; S.activeRoutineId = 'R1';
        S.sessions = log.map(([w, rs], i) => ({ id: 'h' + i, date: new Date(Date.parse(TODAY + 'T12:00:00Z') - (log.length - i) * 7 * 864e5).toISOString().slice(0, 10), dayIdx: 0, dayId: 'D1', dayName: 'Day', routineId: 'R1', notes: '', ex: [{ exId: id, rr, ps: sets, sets: rs.map(r => ({ w: w * LB, u: 'lb', r, rir: null })) }] }));
        for (const k of ['installLater', 'tipWake', 'rirTip']) localStorage.setItem(L.KEY + '.' + k, '1');
        L.state = L.normalize(S); L.invalidate(); L.saveNow(); L.ui.tab = 'today'; L.render();
      }, [rr, log, sets, TODAY, id]);
      await begin(Q, light); return Q;
    };
    const begin = async (Q, light) => {
      await Q.page.evaluate(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.ui.tab = 'today'; L.render(); }); await wait(100);
      if (light) await Q.page.evaluate(() => window.__ironlog.ACT.startSession({ dataset: { day: '0', light: '1' } })); else await Q.page.click('#view .hero [data-act="startSession"]:not([data-light="1"])');
      await wait(200);
    };
    const card = Q => Q.page.evaluate(() => {
      const one = s => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; }, off = document.querySelector('#blk-0 [data-act="bBackOff"]');
      return { target: one('#blk-0 .hint b'), offer: off ? off.closest('#tp-0').innerText.replace(/\s+/g, ' ').trim() : '', high: off ? (r => [-20, 20].every(k => document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2 + k) === off) ? 40 : 0)(off.getBoundingClientRect()) : 0, rowY: Math.round(document.querySelector('#blk-0 .sg:not(.head)').getBoundingClientRect().y), loads: [...document.querySelectorAll('#blk-0 .sg:not(.head) [data-f="w"]')].map(e => e.value || e.placeholder).join(), toast: one('#toast') };
    });
    const setsDone = async (Q, rs) => { for (let k = 0; k < rs.length; k++) { await Q.page.fill(`#view input[data-f="r"][data-b="0"][data-s="${k}"]`, String(rs[k])); await Q.page.evaluate(() => document.activeElement && document.activeElement.blur()); await wait(100); await Q.page.click(`#view [data-act="sDone"][data-b="0"][data-s="${k}"]`); await wait(120); } };
    const next = async (Q, date) => {
      await Q.page.click('#view [data-act="finish"]');
      for (let k = 0; k < 6; k++) { await wait(200); if (!(await Q.page.evaluate(() => { const m = window.__ironlog.ui.modal; return !!(m && m.kind === 'confirm'); }))) break; await Q.page.click('#modal [data-act="mOk"]'); }
      await wait(200); await Q.page.evaluate(d => window.__setClock(d + 'T10:00:00'), date); await begin(Q); return card(Q);
    };
    const FLAT = same(8, 185, [8, 7, 7]);
    const Q = await lift({ log: FLAT }), a = await card(Q);
    // 185 less a tenth is 166.5: 165 on the bar.
    if (ok(/^Stalled\. Back Off to 165\slb/.test(a.offer) && /185\slb/.test(a.target) && a.loads === '185,185,185', '4. eight weeks at 185 x 8, 7, 7 on 6 to 10: the usual target, and "Back Off to 165 lb" under it', a)) {
      ok(a.high >= 40, '4. its button takes a thumb over 40 px of height', a);
      await Q.page.click('#blk-0 [data-act="bBackOff"]'); await wait(250); const b = await card(Q);
      ok(/165\slb for 6\+ reps in every set/.test(b.target) && b.loads === '165,165,165' && !b.offer && b.rowY === a.rowY && /Undo/.test(b.toast), '4. one tap: 165 lb for 6 or more in every set, in gray in all three, the sets where they were, with Undo', b);
      await Q.page.click('#toast [data-act="undo"]'); await wait(250); const c = await card(Q);
      ok(c.loads === '185,185,185' && c.offer === a.offer && c.target === a.target, '4. Undo: as it was', c);
      await Q.page.click('#blk-0 [data-act="bBackOff"]'); await wait(200); await setsDone(Q, [10, 10, 10]);
      const n = await next(Q, '2026-12-14');
      ok(/^(Today: )?175\slb for 6\+/.test(n.target) && !n.offer, '4. done at the top of the range: 175 next, and the lift is not called stalled', n);
      await setsDone(Q, [10, 10, 10]); const m = await next(Q, '2026-12-21');
      ok(/^(Today: )?185\slb for 6\+/.test(m.target) && !m.offer, '4. then 185, the load it was taken down from', m);
    }
    await Q.ctx.close(); await Q.browser.close();
    // The offer goes with the first set done, and the sets under the finger stay where they are.
    for (const w of [390, 320]) {
      const Z = await lift({ log: FLAT, w }), y0 = await card(Z); await setsDone(Z, [8]); const y1 = await card(Z);
      ok(!!y0.offer && !y1.offer && y0.rowY === y1.rowY, `4. at ${w} px, the first set done takes the offer away and moves no set`, { before: y0.rowY, after: y1.rowY });
      await Z.ctx.close(); await Z.browser.close();
    }
    // The narrowest phone and the longest load: the line keeps to the card, and the page to the screen.
    const N = await lift({ id: 'dbBench', log: same(8, 125, [8, 7, 7]), w: 320 }), n0 = await card(N);
    const n1 = await N.page.evaluate(() => { const e = document.querySelector('#tp-0'), c = document.querySelector('#blk-0').getBoundingClientRect(), last = [...e.children].map(x => x.getBoundingClientRect().right); return { page: (document.getElementById('page') || document.documentElement).scrollWidth, screen: innerWidth, line: Math.max(...last), card: c.right }; });
    ok(/^Stalled\. Back Off to 1\d\d(\.5)?\slb/.test(n0.offer) && n1.page <= n1.screen && n1.line <= n1.card, '4. at 320 px, three-digit dumbbells: "Back Off" fits its card, and the page the screen', { ...n1, offer: n0.offer });
    await N.ctx.close(); await N.browser.close();
    for (const [what, o, then] of [
      ['a lift getting stronger', { log: [[165, [8, 8, 8]], [165, [10, 10, 10]], [175, [8, 8, 8]], [175, [10, 10, 10]], [185, [7, 7, 6]], [185, [8, 7, 7]], [185, [8, 8, 8]]] }],
      ['one number of reps, whose 10% is taken by itself', { log: same(8, 185, [5, 5, 5]).map((x, i) => (i === 7 ? [185, [5, 5, 4]] : x)), rr: [5, 5] }],
      ['a lighter day', { log: FLAT, light: true }],
      ['a first set done', { log: FLAT }, Z => setsDone(Z, [8])]
    ]) { const Z = await lift(o); if (then) await then(Z); const z = await card(Z); ok(!z.offer && !!z.loads, `4. a guard: no "Back Off" on ${what}`, z); await Z.ctx.close(); await Z.browser.close(); }
  }

  // ---- 5. Holds, a tenth of the time for a rep.
  if (run(5)) {
    const H = await open(FILE, { clock: TODAY + 'T10:00:00', rir: 'hide' });
    await table(H, [
      ['5. a plank on 45 to 60 s, 30 s at BW+20 twice in a row: one step lighter', 'plank', [3, 45, 60], [[0, [60, 60, 60]], [10, [60, 60, 60]], [15, [50, 50, 50]], [20, [30, 30, 28]], [20, [30, 29, 28]]], a => a.w < 20 && a.w > 0 && a.min === 45],
      ['5. 30 s, then 40, more than was asked, at a load held for 50 before: 45 s in every hold', 'plank', [3, 45, 60], [[0, [60, 60, 60]], [10, [55, 52, 50]], [10, [30, 30, 30]], [10, [40, 40, 38]]], a => a.w === 10 && a.kind === 'load' && a.min === 45],
      ['5. a fourth, shorter hold past the plan holds no step back', 'plank', [3, 45, 60], [[10, [50, 50, 50]], [10, [55, 55, 50]], [10, [60, 55, 55]], [10, [60, 60, 60, 30]]], a => a.w > 10 && a.min === 45]
    ]);
    await H.ctx.close(); await H.browser.close();
  }

  // ---- 6. 26 weeks, a workout a week, done as asked. A lifter's strength is a model: a one-rep max growing a little each
  // week, a rep short of failure, half a rep lost a set, good and bad days.
  if (run(6)) {
    const [part, parts] = (process.env.NEXTLOAD_PART || '1/1').split('/').map(Number);
    const LIFTS = [['ohp', 85, 185], ['bench', 110, 300], ['backSquat', 135, 440], ['bbCurl', 55, 130], ['dbBench', 40, 115], ['dbLateral', 15, 42], ['cableLateral', 18, 55], ['latPulldown', 90, 260], ['legPress', 200, 800], ['standCalf', 120, 380]];
    const all = [];
    for (const [id, ...rms] of LIFTS) for (const [n, lo, hi] of [[5, 5, 5], [3, 3, 3], [4, 3, 5], [3, 6, 10], [3, 12, 20]]) for (const rm of rms) for (const u of ['lb', 'kg']) for (const g of [0.15, 0.6]) all.push({ id, n, lo, hi, rm, u, g });
    const mine = all.filter((_, i) => i % parts === part - 1), W = await open(FILE, { clock: TODAY + 'T10:00:00', rir: 'hide' }), res = [];
    for (let k = 0; k < mine.length; k += 20) res.push(...await W.page.evaluate(cs => {
      const L = window.__ironlog, LB = 0.45359237, base = JSON.parse(JSON.stringify(L.state)); base.draft = null; base.sessions = []; base.settings.rirMode = 'off';
      return cs.map(c => {
        const U = c.u === 'kg' ? 1 : LB, s0 = JSON.parse(JSON.stringify(base)); s0.settings.unit = c.u;
        let seed = [...JSON.stringify(c)].reduce((a, x) => (a * 31 + x.charCodeAt(0)) >>> 0, 7); const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
        L.state = L.normalize(s0); L.invalidate();
        const plan = { sets: c.n, repMin: c.lo, repMax: c.hi, rir: 1, rest: 90 }, bar = L.EX(c.id).equip === 'barbell', step = L.incOf(L.EX(c.id), plan), rm0 = c.rm * LB;
        let w0 = Math.max(step, Math.floor(rm0 / (1 + ((c.lo + c.hi) / 2 + 3) / 30) / step) * step); if (bar) w0 = Math.max(w0, c.u === 'kg' ? 20 : 45 * LB);
        const S = [], path = []; let runs = 0, stuck = 0, prev = null, odd = null;
        for (let k = 0; k < 26; k++) {
          const date = new Date(Date.parse('2026-06-08T12:00:00Z') + k * 7 * 864e5).toISOString().slice(0, 10);
          L.state = L.normalize(JSON.parse(JSON.stringify({ ...s0, sessions: S }))); L.invalidate();
          const b = L.newBlock(c.id, { ...plan }, { before: date }), w = b.sw == null || !S.length ? w0 : b.sw, most = Math.max(c.hi, +((/build every set to (\d+)/.exec(b.last + ' ' + (L.suggest(c.id, plan, { before: date }).text)) || [])[1] || 0));
          const rm = rm0 * (1 + (c.g / 100) * k) * (1 + (rnd() + rnd() + rnd() - 1.5) * 0.03), x = w / U;
          // A bar holds pairs of 2.5 lb or 1.25 kg plates; everything else moves by the lift's own step from where it began.
          const g = bar ? (c.u === 'kg' ? 2.5 : 5) : step / U, from = bar ? 0 : w0 / U;
          if (!(w > 0) || Math.abs((x - from) / g - Math.round((x - from) / g)) > 1e-4) odd = odd || [k, x];
          b.sets.forEach((q, i) => { q.w = w; q.u = c.u; q.r = Math.max(1, Math.min(most, Math.floor(30 * (rm / w - 1) - 1 - i * 0.5 + 1e-9))); q.rir = null; q.done = true; });
          S.push({ id: 'k' + k, date, dayIdx: 0, dayId: 'A', dayName: 'x', routineId: 'R1', notes: '', free: false, ex: [{ ...L.savedEx(b), ps: c.n }] });
          // With no load near a tenth off (the next one down a fifth off or more), a lift stays while a set still makes the reps.
          const rs = b.sets.map(q => q.r), near = g < x / 5 - 1e-9, miss = near ? rs.some(r => r < c.lo) : rs.every(r => r < c.lo);
          runs = miss ? (prev != null && Math.abs(prev - w) < 1e-6 ? runs + 1 : 1) : 0; stuck = Math.max(stuck, runs); prev = w; path.push(`${Math.round(x * 100) / 100}x${rs}`);
        }
        const full = path.map(q => q.split('x')).filter(([, r]) => r.split(',').every(v => +v >= c.lo)).map(([q]) => +q);
        return { who: `${c.id} ${c.n}x${c.lo}-${c.hi} ${c.rm} ${c.u} ${c.g}`, fixed: c.lo === c.hi, stuck, odd, first: full[0] ?? 0, most: Math.max(0, ...full), end: full.length ? Math.max(...full.slice(-4)) : 0, path: path.join(' ') };
      });
    }, mine.slice(k, k + 20)));
    const bad = f => res.filter(f).map(r => [r.who, r.path.slice(0, 420)]);
    const stuck = bad(r => r.fixed && r.stuck > 3), odd = res.filter(r => r.odd).map(r => [r.who, r.odd]), weak = bad(r => r.end < r.first - 1e-6);
    ok(!stuck.length, `6. ${res.length} lifters, 26 weeks: on one number of reps, none misses reps at one load more than three workouts in a row, or every set there where the next load down is a fifth off or more (${stuck.length} do)`, stuck.slice(0, 2));
    ok(!odd.length, `6. a guard: every load asked is one their equipment has (${odd.length} aren't)`, odd.slice(0, 4));
    ok(!weak.length, `6. a guard: none lifts less for the whole range at the end than at the start (${weak.length} do)`, weak.slice(0, 2));
    await W.ctx.close(); await W.browser.close();
  }
  // ---- 7. About a tenth off: one rule for a deload, a lighter day, a first session back and "Back Off". Worked out by hand:
  // nine tenths of the load, then the nearest one the lift has, the lighter of two as near, and the same load where no
  // lighter one is as near, since 5 lb dumbbells are half of 10 and no lifter's lighter day is that.
  if (run(7)) {
    const HAND = {
      lb: { dbLateral: [[5, 5], [10, 10], [15, 15], [20, 20], [25, 20], [30, 25], [55, 50], [80, 70]], latPulldown: [[10, 10], [20, 20], [40, 40], [50, 40], [60, 50], [100, 90]],
        bench: [[45, 45], [55, 50], [65, 60], [95, 85], [135, 120], [185, 165], [225, 205], [315, 285]], pullup: [[0, 0], [10, 0], [45, 20], [90, 65]], assistPullup: [[-20, -35], [-50, -65], [-90, -100]] },
      kg: { bench: [[20, 20], [40, 35], [60, 55], [100, 90]] }
    };
    const cases = Object.entries(HAND).flatMap(([u, lifts]) => Object.entries(lifts).flatMap(([id, l]) => l.map(([w, want]) => ({ u, id, w, want }))));
    const W = await open(FILE, { clock: TODAY + 'T10:00:00', rir: 'hide' });
    const got = await W.page.evaluate(([cases, TODAY]) => {
      const L = window.__ironlog, LB = 0.45359237, base = JSON.parse(JSON.stringify(L.state)), ago = n => new Date(Date.parse(TODAY + 'T12:00:00Z') - n * 864e5).toISOString().slice(0, 10);
      return cases.map(({ u, id, w }) => {
        const k = u === 'kg' ? 1 : LB, at = days => {
          const s = JSON.parse(JSON.stringify(base)); s.draft = null; s.settings.unit = u; s.settings.rirMode = 'off'; s.bodyweights = [{ id: 'bw', date: ago(3), kg: 180 * LB }];
          s.sessions = days.map((d, i) => ({ id: 'k' + i, date: ago(d), dayIdx: 0, dayId: 'A', dayName: 'x', routineId: 'R1', notes: '', ex: [{ exId: id, rr: [8, 12], ps: 3, sets: [9, 9, 8].map(r => ({ w: w * k, u, r, rir: null })) }] }));
          L.state = L.normalize(s); L.invalidate();
        }, ask = o => { const q = L.suggest(id, { sets: 3, repMin: 8, repMax: 12, rir: 1, rest: 90 }, o); return { w: Math.round(q.w / k * 100) / 100, text: q.text }; };
        at([14, 7]); const light = ask({ light: true }), deload = ask({ deload: true }); at([49, 42]); const back = ask({});
        return { light, deload, back };
      });
    }, [cases, TODAY]);
    for (const [how, name] of [['light', 'a lighter day'], ['deload', 'a deload'], ['back', 'the first session after six weeks off']]) {
      const bad = cases.map((c, i) => [c.id, c.u, c.w, got[i][how].w, c.want]).filter(([, , , g, w]) => g !== w);
      ok(!bad.length, `7. ${name}, ${cases.length} loads worked out by hand: the load nearest nine tenths, the same one where nothing lighter is near (${bad.length} differ)`, bad);
    }
    // The words say the load, and that it is the same one where it is.
    const mute = cases.map((c, i) => [c, got[i]]).filter(([c, g]) => c.w > 0 && c.w === c.want && !(/same weight, half the sets/.test(g.light.text) && /same weight, half the sets/.test(g.deload.text) && /the same \d/.test(g.back.text)));
    ok(!mute.length, '7. where the load stays, the line says "same weight, half the sets", and after a break "the same"', mute.map(([c, g]) => [c.id, c.w, g]).slice(0, 2));
    await W.ctx.close(); await W.browser.close();
  }
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL crash', e.stack); process.exit(1); });
