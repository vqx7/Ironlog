// Plans with more than one kind of set, and percentages (2.98; src/app/lines.ts): the rules alone, before any screen uses
// them, so a feature suite (CLAUDE.md, Tests). No answer here is read from the app or worked out by its code: they come
// from the same rule written and run outside it, tried on made-up lifters whose reps at a load come from published
// tables (docs/EVIDENCE.md), from cases worked by hand, and from plain limits.
//   1  4,546 worked answers, tests/cases/lines.jsonl, on six kinds of equipment: which line leads, which moves by its own
//      reps, the load of one that follows, what it follows on a bad day, the most a later set may be, an all-out set's
//      next load, the load of a percentage, a max's start, step and next, a light week, the end of a round.
//   2  Cases worked by hand.
//   3  Limits, on every load of six kinds of equipment: a load the lifter has; a line that follows never over the leading
//      one, nor down as it goes up; more reps on an all-out set never less, a quarter more at most; a max always moves.
const { open } = require('./h');
const fs = require('fs'), path = require('path');
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 1200) : ''); } else console.log('ok  ', m); return !!c; };
const FILE = process.argv[2] || 'index.html';

/** The loads there are of each kind of equipment, and how far one goes up: [lightest, heaviest, apart, sizes from a load]. */
const GEAR = { bar_lb: [45, 700, 5, [[500, 20], [100, 10], [0, 5]]], bar_kg: [20, 300, 2.5, [[230, 10], [50, 5], [0, 2.5]]], db_lb: [5, 150, 5, [[0, 5]]], db_kg: [2, 60, 2, [[0, 2]]], stack_lb: [10, 400, 10, [[0, 10]]], stack_kg: [5, 200, 5, [[0, 5]]] };
/** How many answers of each kind the file holds, so one can't go missing unseen. */
const HOLDS = { lead: 8, own: 23, follow: 280, today: 980, held: 1435, share: 350, start: 21, up: 21, next: 126, light: 30, over: 6, days: 6, out: 1260 };
const WHAT = { lead: 'which line leads', own: 'which lines move by their own reps', follow: 'the load of a line that follows', today: 'what the others follow today', held: 'the most a later set may be', share: 'the load of a percentage', start: 'a max to start at', up: 'how far a max goes up', next: 'the max of the next round', light: 'a light week', over: 'the end of a round', days: 'the days that count', out: 'after an all-out set' };

(async () => {
  const P = await open(FILE);
  const cases = fs.readFileSync(path.join(__dirname, 'cases', 'lines.jsonl'), 'utf8').trim().split('\n').map(x => JSON.parse(x));
  await P.page.evaluate(GEAR => {
    const { planLines: Q, nextLoad: N } = window.__ironlog;
    const list = g => { const [a, b, s] = GEAR[g], o = []; for (let x = a; x <= b + 1e-9; x += s) o.push(+x.toFixed(2)); return o; };
    const lists = Object.fromEntries(Object.keys(GEAR).map(g => [g, list(g)]));
    /** A lift on this equipment, for this plan. */
    const lift = (g, [lo, hi] = [5, 5]) => ({ lo, hi, body: 0, reads: true, below: w => lists[g].filter(x => x < w - 1e-9).pop() ?? null, above: w => lists[g].find(x => x > w + 1e-9) ?? null, sizes: w => { const [, , , s] = GEAR[g], i = s.findIndex(([from]) => w >= from); return s.slice(i).map(([, x]) => x); }, free: null });
    const R = ([lo, hi]) => ({ lo, hi }), week = t => t.split('/').map(x => x.split(',').map(y => { const [p, reps] = y.split('x').map(Number); return { p: p / 100, reps }; }));
    const next = (g, w, plan, reps) => { const says = Q.outSays(reps, plan[1]); return N.goOn(lift(g, plan), { w, felt: says.reps }, says.out ? { out: 2 } : {}); };
    const F = {
      lead: l => Q.leadOf(l.map(R)), own: (l, i) => Q.ownLine(l.map(R), i), follow: (g, w, top, p, away, off = null) => Q.followAt(lift(g), { w, top }, R(p), away, off),
      today: (g, w, plan, reps) => Q.leadToday(lift(g, plan), w, reps), held: (g, w, r, num, then) => Q.heldTo(lift(g), w, r, num, then), share: (g, max, p) => Q.shareLoad(lift(g), max, p),
      start: Q.maxStart, up: Q.maxUp, next: Q.maxNext, light: (t, i) => Q.lightWeek(week(t), i), over: d => Q.roundOver(d.map(([on, ago, last]) => ({ on: !!on, ago, last: !!last }))),
      days: (d, lo) => { const all = d.split(' ').map((x, i) => ({ i, held: x[0] === 'h', reps: [+x.replace('h', '')] })); return Q.heldDays(all, lo).map(x => x.i); },
      out: (g, w, plan, o) => next(g, w, plan, [plan[1], plan[1], o]).w
    };
    window.__t = { Q, N, F, lists, lift, R, next, week };
  }, GEAR);

  // ---- 1. The worked answers.
  const got = await P.page.evaluate(cs => cs.map(c => window.__t.F[c[0]](...c.slice(1, -1))), cases);
  for (const f of Object.keys(HOLDS)) {
    const mine = cases.map((c, i) => [c, got[i]]).filter(([c]) => c[0] === f), bad = mine.filter(([c, g]) => JSON.stringify(g) !== JSON.stringify(c[c.length - 1]));
    ok(mine.length === HOLDS[f] && !bad.length, `1. ${WHAT[f]}: ${mine.length} worked answers, ${bad.length} differ`, bad.slice(0, 4).concat(mine.length === HOLDS[f] ? [] : [mine.length]));
  }
  ok(cases.length === Object.values(HOLDS).reduce((a, b) => a + b, 0), '1. and no answer of another kind', cases.length);

  // ---- 2. By hand. 225 lb x 5 is a best single of 253: 200 lb, a tenth off, for 8 of it.
  const hand = await P.page.evaluate(() => {
    const { F, next, Q, R } = window.__t, top = [[5, 5], [5, 5]], up = [[12, 12], [10, 10], [8, 8], [6, 6]];
    return {
      topSet: [F.lead(top), F.own(top, 1), F.follow('bar_lb', 225, 5, [5, 5], 1), F.follow('bar_lb', 225, 5, [5, 5], 1, 0.15)],
      up: [F.lead(up), up.map((p, i) => F.own(up, i)), up.slice(0, 3).map((p, i) => F.follow('bar_lb', 225, 6, p, 3 - i))],
      down: [[6, 8], [8, 10], [10, 12]].map((p, i, l) => F.own(l, i)),
      bad: [F.today('bar_lb', 225, [5, 5], [2]), F.today('bar_lb', 225, [5, 5], [5]), F.today('bar_lb', 225, [5, 5], [2, 5])],
      held: [F.held('bar_lb', 225, 3, 5, 5), F.held('bar_lb', 225, 4, 5, 5), F.held('bar_lb', 155, 11, 12, 6), F.held('bar_lb', 225, 0, 5, 5) < 225],
      out: [[5, 5, 4], [5, 5, 5], [5, 5, 10], [5, 5, 12], [5, 5, 20], [4, 5, 12]].map(r => { const a = next('bar_lb', 225, [5, 5], r); return [a.k, a.w]; }),
      max: [F.start(302, 5), F.up(270, 5), F.next(270, [true], 5), F.next(270, [false], 5), F.next(270, [false, false], 5), Q.maxNext(270, [true], 5, 10), F.start(140, 2.5)],
      share: [F.share('bar_lb', 270, 0.65), F.share('bar_lb', 270, 0.75), F.share('bar_lb', 270, 0.85), F.share('bar_lb', 45, 0.5)],
      light: ['65x5,75x5,85x5/70x3,80x3,90x3/75x5,85x3,95x1/40x5,50x5,60x5', '75x5/80x5/85x5/60x5', '70x5/75x5/80x5/60x5', '75x5'].map(t => t.split('/').map((x, i) => F.light(t, i))),
      follows: Q.ownLine([R([3, 3]), R([3, 3])], 1)
    };
  });
  const eq = (m, a, b) => ok(JSON.stringify(a) === JSON.stringify(b), `2. ${m}`, a);
  eq('5 at 225 lb and 5s after it: the first leads, the others follow a tenth lighter, 200, or the 15% typed, 190', hand.topSet, [0, false, 200, 190]);
  eq('a pyramid of 12, 10, 8 and 6: the 6 leads, and the sets before it follow at 155 (157.5, the lighter of a tie), 180 and 200', hand.up, [3, [false, false, false, true], [155, 180, 200]]);
  eq('6 to 8, 8 to 10, 10 to 12: each moves by its own reps', hand.down, [true, true, true]);
  eq('the top set of 5 at 225 gave 2: the others follow 205, not 225; and 225 where any set made it', hand.bad, [205, 225, 225]);
  eq('3 of 5 on the way up: 210 at most after it; 4 of 5, or 11 of 12, says nothing; none, lighter', hand.held, [210, null, null, true]);
  eq('5, 5 and an all-out set at 225: 4 keeps it, 5 goes to 230, 10 to 240, 12 to 250, and 20 is read as 12; a set missed before it keeps it', hand.out, [['beat', 225], ['up', 230], ['up', 240], ['up', 250], ['up', 250], ['beat', 225]]);
  eq('an estimate of 302 starts at 270; up 5, or the lifter\'s own 10; the same after one round short, 240 after two; 140 kg starts at 125', hand.max, [270, 5, 275, 270, 240, 280, 125]);
  eq('65, 75 and 85% of 270 lb: 175, 200 (the lighter of a tie) and 230; half of 45, the empty bar', hand.share, [175, 200, 230, 45]);
  eq('the fourth week at 40, 50 and 60% is a light one, and so is one at 60% after 75, 80 and 85%; not after 70, nor a round of one week', hand.light, [[false, false, false, true], [false, false, false, true], [false, false, false, false], [false]]);

  // ---- 3. Limits.
  const broken = await P.page.evaluate(() => {
    const { F, Q, lists, R, next } = window.__t, bad = [], B = (...x) => bad.push(x);
    const SH = [[[5, 5], [5, 5]], [[4, 6], [8, 10]], [[12, 12], [10, 10], [8, 8], [6, 6]], [[10, 12], [8, 10], [6, 8]], [[1, 1], [4, 4]], [[3, 3], [8, 8]]];
    let n = 0;
    for (const g in lists) {
      const l = lists[g], has = x => l.includes(x);
      for (const s of SH) { const k = Q.leadOf(s.map(R)); s.forEach((p, i) => { if (i === k) return; let was = 0; for (const w of l) { n++; const x = F.follow(g, w, s[k][1], p, Math.abs(i - k)); if (!has(x)) B('not a load there is', g, w, x); if (x > w) B('over the leading line', g, w, x); if (x < was) B('down as the leading line goes up', g, w, was, x); was = x; } }); }
      for (const [lo, hi] of [[3, 3], [5, 5], [8, 12]]) l.forEach((w, j) => { let was = 0; for (let o = hi; o <= 40; o++) { n++; const x = next(g, w, [lo, hi], [hi, hi, o]).w; if (!has(x)) B('all-out: not a load there is', g, w, x); if (x < was) B('all-out: lighter for more reps', g, w, o, was, x); if (x > w * 1.25 + 1e-9 && x !== l[j + 1]) B('all-out: over a quarter', g, w, o, x); was = x; } });
      const unit = g.endsWith('kg') ? 2.5 : 5;
      for (let m = unit; m <= 700; m += unit) { n++; for (const p of [0.4, 0.65, 0.75, 0.95, 1]) if (!has(F.share(g, m, p))) B('a percentage: not a load there is', g, m, p); const up = Q.maxNext(m, [true], unit), back = Q.maxNext(m, [false, false], unit); if (up <= m || up % unit) B('a max not up in whole steps', m, up); if (m > unit && (back >= m || back % unit)) B('a max not back', m, back); if (Q.maxNext(m, [false], unit) !== m) B('a max moved after one round short', m); }
    }
    return { n, bad: bad.slice(0, 5), count: bad.length };
  });
  ok(broken.n > 20000 && !broken.count, `3. ${broken.n} cases, ${broken.count} over a limit`, broken.bad);

  await P.browser.close();
  console.log(fails.length ? `\n${fails.length} FAILED` : '\nALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
