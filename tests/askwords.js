// The words of what the app asks say the numbers it asks (2.97, NEW-468; askwords.ts): on many made-up logs (wide.js), for every
// lift in them, at several rep ranges, in lb and in kg, with and without Your Gym's racks and plates, on a normal day, a lighter
// day, a deload and a past date, each number in the sentence and in the target is read back and must be the ask's own. Until
// 2.96 a load moved onto the lifter's equipment was swapped inside the finished sentence, digit by digit, so "12-20" could read
// "52-20" and "3 or more in reserve" read "5 or more" (node tests/askwords.js baselines/r154.html).
//   ASKWORDS_LOGS=200 node tests/askwords.js     more logs (default 40)
const { open } = require('./h');
const { wide } = require('./wide');
const FILE = process.argv[2] || 'index.html', N = Number(process.env.ASKWORDS_LOGS || 40);
const fails = [];
const ok = (c, m, x) => { if (!c) fails.push(m); console.log((c ? 'ok   ' : 'FAIL ') + m + (c || x === undefined ? '' : ' ' + JSON.stringify(x).slice(0, 1500))); };

/** In the page: every ask of a log, its words read back against its numbers; how many of each kind were read, and what was wrong. */
const readBack = raw => {
  const L = window.__ironlog, LB = 0.45359237, seen = {}, bad = [];
  /** The fewest reps a load may give at first: two thirds of the plan's bottom, 3 at least, always under it, and one. */
  const fine = lo => Math.max(1, Math.min(lo - 1, Math.max(3, Math.round((lo * 2) / 3))));
  const st = L.normalize(JSON.parse(JSON.stringify(raw)));
  for (const variant of ['as it is', 'the other unit', 'racks and plates']) {
    const s = JSON.parse(JSON.stringify(st)), kg = s.settings.unit === 'kg';
    if (variant === 'the other unit') s.settings.unit = kg ? 'lb' : 'kg';
    if (variant === 'racks and plates') { s.settings.gym = { ...(s.settings.gym || {}), u: kg ? 'kg' : 'lb', db: kg ? { lo: 2.5, hi: 50, st: 2.5 } : { lo: 5, hi: 100, st: 5 }, plates: kg ? [20, 15, 10, 5, 2.5, 1.25] : [45, 35, 25, 10, 5] }; s.settings.rirScale = 'rpe'; }
    L.state = L.normalize(s); L.invalidate();
    const dates = L.state.sessions.map(x => x.date).sort(), mid = dates[Math.floor(dates.length * 0.6)];
    for (const id of new Set(L.state.sessions.flatMap(x => x.ex.map(e => e.exId)))) {
      const ex = L.EX(id), base = L.planFor(id);
      for (const p of [base, { ...base, repMin: 5, repMax: 5, sets: 5 }, { ...base, repMin: 8, repMax: 12 }, { ...base, repMin: 12, repMax: 20, sets: 2 }]) for (const o of [{}, { before: mid }, { light: true }, { deload: true }]) {
        const q = L.suggest(id, p, o), t = q.tgt, said = q.text.slice(q.last && q.text.startsWith(q.last) ? q.last.length : 0);
        const see = (k, right, why) => { seen[k] = (seen[k] || 0) + 1; if (!right) bad.push({ lift: id, plan: `${p.sets}x${p.repMin}-${p.repMax}`, variant, o, why: `${k}: ${why}`, target: q.target, said: said.trim().slice(0, 220) }); };
        // A load as the lift's own label says it, then the note of what it is (per dumbbell, a side).
        const says = (text, w) => text.startsWith(L.loadLabel(ex, w) + (ex.bw ? '' : ' '));
        if (t) {
          const total = /^([\d.]+)(?:s)?\+ (?:reps )?(in one (?:set|hold)|over (?:your first )?(\d+) (?:sets|holds)) at (.*)$/.exec(q.target), each = /^(.*) for ([\d.]+)s?(\+)?(?: reps| or more)?( in every (?:set|hold))?$/.exec(q.target), few = /^(.*) for ([\d.]+(?:-[\d.]+)?) reps, ([\d.]+) or more at first$/.exec(q.target), run = !!q.why.run;
          // Every set asked for one more than last time, their reps said once where they are the same.
          const all = /^(.*) for ([\ds, ]+?)(?: reps)?( in every (?:set|hold))?, (?:one|\d+s) more than last time$/.exec(q.target);
          // "5+" means an all-out set, so a plan of one number is asked for that number, and only fewer or more than it has the plus. Every set is named where there is more than one.
          const every = !!each && +each[2] === t.repMin && (/ or more/.test(q.target) || !!each[3] !== (p.repMin === p.repMax && t.repMin === +p.repMin)) && !!each[4] === (+p.sets > 1) && says(each[1], q.w);
          if (t.more) {
            const same = new Set(t.more).size === 1;
            see('one more on every set', t.more.every(r => r <= Math.max(p.repMax, ...q.why.more.reps)) && !!all && all[2].match(/\d+/g).join() === (same ? `${t.more[0]}` : t.more.join()) && !!all[3] === (same && t.more.length > 1) && says(all[1], q.w) && /goes up by (?:a rep|\d+s) each workout/.test(said), t.more.join());
          }
          else if (t.kind === 'reps') see('a target in total', !!total && +total[1] === t.total + 1 && +(total[3] || 1) === t.n && says(total[4], q.w), `${t.total + 1} over ${t.n}`);
          // Asked for what every set showed three workouts in a row: the fewest that are fine there, and what happens if set 1 is too heavy; with the day of the last of the three where the lift was done since, and never without.
          else if (run) { const m = /3 workouts in a row(, up to [A-Z][a-z]{2} \d+(?:, \d{4})?)?\. If (?:set|hold) 1 is too (?:heavy|hard), your next (?:sets|holds) go back to /.exec(said); see('a target after three alike', every && t.repMin === fine(p.repMin) && !!m && !!m[1] === (q.why.on != null), `${t.repMin} in every set`); }
          else if (t.r != null) see('a target with fewer reps at first', !!few && few[2] === (p.repMin === p.repMax ? `${p.repMin}` : `${p.repMin}-${p.repMax}`) && +few[3] === fine(p.repMin) && t.repMin === (p.repMin === p.repMax ? p.repMin : fine(p.repMin)) && fine(p.repMin) <= t.r && t.r < p.repMin && says(few[1], q.w), `${t.repMin}, ${t.r} expected`);
          else see('a target in every set', every, `${t.repMin} in every set`);
        } else see('no target', q.target === '', 'nothing to beat, so nothing said');
        const span = p.repMin === p.repMax ? `${p.repMin}` : `${p.repMin}-${p.repMax}`;
        let m;
        if ((m = /(?:below your|well past your|too heavy for) (\d+(?:-\d+)?)/.exec(said))) see('the range', m[1] === span, span);
        if ((m = / ([\d.]+) or more is fine at first/.exec(said))) see('the fewest fine at first', !!t && t.r != null && +m[1] === fine(p.repMin), fine(p.repMin));
        // The load that comes next and each way it comes: the reps, the workouts left or the day it is asked again; or that it is too far.
        if (q.why.k === 'more' && q.why.next != null) {
          m = /([−+]?\d+(?:\.\d+)?)[^.]*(?:\.\d[^.]*)* once (?:every (?:set|hold) hits|you hit) ([\d.]+)/.exec(said);
          const { at, left, until, next } = q.why, more = /after (\d) more workouts? like this/.exec(said), day = /from (\w+ \d+) on/.exec(said), far = /is too big a jump from/.test(said);
          const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], when = until && `${months[+until.slice(5, 7) - 1]} ${+until.slice(8)}`;
          see('the next load and when it comes', said.includes(L.loadLabel(ex, next)) && (at != null ? !!m && +m[2] === at : !m && /If your gym has a weight in between, type it\.$/.test(said)) && (left != null ? !!more && +more[1] === left : !more) && (until ? !!day && day[1] === when : !day) && far === (at == null && left == null && !until), `${next} at ${at}, ${left} left, ${until}`);
        }
        if ((m = /(?<!was) for ([\d.]+(?:-[\d.]+)?) reps(?:, with|\.)/.exec(said))) see('the range to lift in', m[1] === span, span);
        if ((m = /with (\d+) or more (?:reps )?(?:in reserve|to spare)/.exec(said))) see('the reps to spare', +m[1] === (q.back ? 2 : 3), 'a lighter day or a return');
        if ((m = /(?:hit|reached) ([\d.]+)(?:s| reps)?(?: at [^:]*)?[:.,]/.exec(said))) see('the top of the range', +m[1] === +p.repMax, p.repMax);
        // Last time's load is quoted as last time's line has it: a load the lifter never did is never said as done.
        if (!ex.timed && q.last && (m = /^ (?:Every set|Top sets) (?:at|fell under [\d.]+ at) (?:BW)?[+−]?([\d.]+)/.exec(said))) see('the load done', (q.last + (q.basis || '')).includes(m[1]) || !!q.basis, q.last);
      }
    }
  }
  return { seen, bad };
};

(async () => {
  const P = await open(FILE, { setup: async (ctx, page) => { await page.clock.setFixedTime(new Date('2026-10-11T12:00:00')); } });
  const LIB = await P.page.evaluate(() => window.__ironlog.libExercises());
  const seen = {}, bad = [];
  for (let i = 0; i < N; i++) {
    const h = wide(61000 + i, LIB);
    await P.page.clock.setFixedTime(new Date(h.today + 'T12:00:00'));
    const r = await P.page.evaluate(readBack, h.raw);
    for (const k of Object.keys(r.seen)) seen[k] = (seen[k] || 0) + r.seen[k];
    bad.push(...r.bad.map(b => ({ log: i, ...b })));
  }
  for (const k of ['a target in total', 'a target in every set', 'one more on every set', 'a target after three alike', 'a target with fewer reps at first', 'the fewest fine at first', 'the next load and when it comes', 'no target', 'the range', 'the range to lift in', 'the reps to spare', 'the top of the range', 'the load done']) {
    const off = bad.filter(b => b.why.startsWith(k + ':'));
    ok(seen[k] > (/at first$/.test(k) ? 50 : /every set$|three alike$/.test(k) ? 1 : 100) && !off.length, `${k}, in the words as in the ask: ${seen[k] || 0} read on ${N} logs`, { wrong: off.length, first: off[0] });
  }
  /* The one it was found on: Hammer Curl, 2 sets of 12 to 20, done once at 8 lb and too heavy, with dumbbells from 5 lb in fives. */
  const one = await P.page.evaluate(() => {
    const L = window.__ironlog, LB = 0.45359237, s = JSON.parse(JSON.stringify(L.state));
    Object.assign(s.settings, { unit: 'lb', rirScale: undefined, gym: { u: 'lb', db: { lo: 5, hi: 100, st: 5 } } });
    s.draft = null; s.injuries = []; s.sessions = [{ id: 'h1', date: '2026-10-05', dayName: 'Arms', notes: '', ex: [{ exId: 'hammer', rr: [12, 20], sets: [{ w: 8 * LB, r: 7, u: 'lb' }, { w: 8 * LB, r: 7, u: 'lb' }] }] }];
    L.state = L.normalize(s); L.invalidate();
    const q = L.suggest('hammer', { sets: 2, repMin: 12, repMax: 20, rir: 2, rest: 60, inc: 5 * LB }, {});
    return { text: q.text, target: q.target, w: Math.round(q.w / LB) };
  });
  ok(one.w === 5 && /\b8\slb per dumbbell was too heavy for 12-20 reps\./.test(one.text) && /\b5\slb per dumbbell for 20\+ reps in every set/.test(one.target), 'Hammer Curl, 12 to 20, 8 lb for 7 with dumbbells in fives: "too heavy for 12-20 reps", "5 lb per dumbbell for 20+ reps in every set", the reps 7 at 8 lb says', one);
  ok(!P.errors.length, 'no page errors', P.errors.slice(0, 3));
  await P.browser.close();
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL crash', e); process.exit(1); });
