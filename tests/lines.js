// Plans with more than one kind of set, weeks and percentages (src/app/lines.ts): the rules alone, with no log in them, so
// a feature suite (CLAUDE.md, Tests). No answer here is read from the app or worked out by its code: they come from the
// same rule written and run outside it, tried on made-up lifters whose reps at a load come from published tables
// (docs/EVIDENCE.md), from cases worked by hand, and from plain limits.
//   1  4,780 worked answers, tests/cases/lines.jsonl, on ten kinds of equipment (tests/cases/gear.json), lb and kg, a stack
//      in 20s, added weight and assisted lifts: which line is the heaviest, where each one's load comes from, what a style
//      fills in, every line's load, a lighter week's too, what the others follow on a bad day, the most a later set may be,
//      an all-out set's reps at another load and its next load, a max's start, finding, offer and next, the end of a round.
//   2  Cases worked by hand.
//   3  Limits, on every load of every kind of equipment: a load the lifter has; a line at a share never over the heaviest,
//      nor down as it goes up; more reps on an all-out set never less, a quarter more at most; a max always moves.
const { open } = require('./h');
const fs = require('fs'), path = require('path');
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 1200) : ''); } else console.log('ok  ', m); return !!c; };
const FILE = process.argv[2] || 'index.html';

/** The loads there are of each kind of equipment, [lightest, heaviest, apart], how far one goes up from a load, and the body weight it moves. */
const GEAR = require('./cases/gear.json');
/** How many answers of each kind the file holds, so one can't go missing unseen. */
const HOLDS = { lead: 18, from: 18, fill: 30, loads: 648, today: 728, held: 910, outreps: 182, find: 20, offer: 71, guess: 720, next: 399, round: 20, start: 10, over: 6, days: 6, same: 4, out: 990 };
const WHAT = { lead: 'which line is the heaviest', from: 'where each line\'s load comes from', fill: 'what a style fills in', loads: 'every line\'s load', today: 'what the others follow today', held: 'the most a later set may be', outreps: 'what an all-out set at another load counts for', find: 'the max a first workout finds', offer: 'the higher max offered', guess: 'a load guessed from today\'s sets', next: 'the next round\'s max', round: 'how a round ended', start: 'a max from the estimate', over: 'whether a round is over', days: 'which workouts say something', same: 'which lines ask the same', out: 'the next load after an all-out set' };

(async () => {
  const P = await open(FILE);
  const cases = fs.readFileSync(path.join(__dirname, 'cases', 'lines.jsonl'), 'utf8').trim().split('\n').map(x => JSON.parse(x));
  await P.page.evaluate(GEAR => {
    const { planLines: Q, nextLoad: N } = window.__ironlog;
    const list = g => { const [a, b, s] = GEAR[g].loads, o = []; for (let x = a; x <= b + 1e-9; x += s) o.push(+x.toFixed(2)); return o; };
    const lists = Object.fromEntries(Object.keys(GEAR).map(g => [g, list(g)]));
    /** A lift on this equipment, for these reps. */
    const lift = (g, [lo, hi] = [5, 5]) => ({ lo, hi, body: GEAR[g].body || 0, reads: true, free: null, below: w => lists[g].filter(x => x < w - 1e-9).pop() ?? null, above: w => lists[g].find(x => x > w + 1e-9) ?? null, sizes: w => { const s = GEAR[g].sizes, i = s.findIndex(([from]) => Math.abs(w) >= from); return s.slice(i).map(x => x[1]); } });
    /** A line as written: "3x8-10", "1x5+" all-out, "1x5 top" marked, "3x5 -10%" lighter, "1x5 85%" of the max. */
    const line = t => { const m = t.match(/^(\d+)x(\d+)(?:-(\d+))?(\+)?(?: (top)| -([\d.]+)%| ([\d.]+)%)?$/), o = { n: +m[1], lo: +m[2], hi: +(m[3] || m[2]) }; if (m[4]) o.out = true; if (m[5]) o.top = true; if (m[6]) o.off = +m[6] / 100; if (m[7]) o.pc = +m[7] / 100; return o; };
    const lines = t => t.split(', ').map(line), pct = x => +(x * 100).toFixed(1);
    const show = p => `${p.n}x${p.lo}${p.hi !== p.lo ? '-' + p.hi : ''}${p.out ? '+' : ''}${p.top ? ' top' : p.off != null ? ` -${pct(p.off)}%` : p.pc != null ? ` ${pct(p.pc)}%` : ''}`;
    const unit = g => g.endsWith('kg') ? 2.5 : 5, done = s => s.map(([w, r]) => ({ w, r }));
    const next = (g, w, plan, reps) => { const says = Q.outSays(reps, plan[1]); return N.goOn(lift(g, plan), { w, felt: says.reps }, says.out ? { out: 2 } : {}); };
    const F = {
      lead: t => Q.leadOf(lines(t)), from: t => { const l = lines(t); return l.map((_, i) => Q.sourceOf(l, i)); },
      fill: (s, t) => Q.fillStyle(s, line(t)).map(w => w.lines.map(show).join(', ')).join(' / '),
      loads: (g, t, own, max, off) => Q.loadsOf(lift(g), lines(t), { own: i => own[i], max, off }),
      today: (g, w, plan, reps) => Q.leadToday(lift(g, plan), w, reps), held: (g, w, r, num, then) => Q.heldTo(lift(g), w, r, num, then),
      outreps: (g, asked, w, r) => Q.outReps(lift(g), asked, { w, r }), find: (g, s) => Q.findMax(lift(g), done(s), unit(g)), offer: (g, max, s) => Q.offerMax(lift(g), max, done(s), unit(g)),
      guess: (g, s, [lo, hi], cap) => Q.firstGuess(lift(g), done(s), { lo, hi }, cap),
      next: (g, m, r, none) => { const q = Q.maxNext(lift(g), m, r.split(' '), unit(g), { none }); return [q.max, q.why]; },
      round: (s, all) => { const q = Q.roundOf(s.map(([lo, r]) => ({ lo, r })), all); return [q.end, q.none]; }, start: (g, est) => Q.maxStart(lift(g), est, unit(g)),
      over: d => Q.roundOver(d.map(([on, ago, last]) => ({ on: !!on, ago, last: !!last }))),
      days: (d, lo) => { const all = d.split(' ').map((x, i) => ({ i, held: x[0] === 'h', reps: x.replace('h', '').split('/').map(Number) })); return Q.heldDays(all, lo).map(x => x.i); },
      same: (a, b) => Q.sameAsk(line(a), line(b)), out: (g, w, plan, o) => next(g, w, plan, [plan[1], plan[1], o]).w
    };
    window.__t = { Q, N, F, lists, lift, lines, next, unit };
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
    const { F, Q, lift, next } = window.__t, by = { 1: 300, 2: 285, 3: 270, 5: 225, 8: 185, 10: 170, 12: 155 };
    /** The loads of lines whose own numbers are `by`. */
    const at = (t, max = null, off = 0) => { const l = window.__t.lines(t); return Q.loadsOf(lift('bar_lb'), l, { own: i => by[l[i].lo] ?? null, max, off }); };
    return {
      unsaid: [at('1x5, 3x15'), at('1x5, 3x15', null, 0.2)], heavy: at('1x5, 3x5 -10%'), three: at('1x5, 1x5, 1x5'), waves: at('1x3, 1x2, 1x1, 1x3, 1x2, 1x1'), back: at('1x5, 3x8, 1x5'), ramp: at('1x5, 1x5, 1x5, 1x5, 1x5 top'), updown: at('1x10, 1x8, 1x5, 1x8, 1x10'),
      first: at('3x5 -10%, 1x5'), alone: at('3x3 -10%'), week: [at('2x5', null, 0.2), at('1x5, 3x8', null, 0.2)],
      wendler: [at('1x5 65%, 1x5 75%, 1x5+ 85%', 270), at('1x3 70%, 1x3 80%, 1x3+ 90%', 270), at('1x5 75%, 1x3 85%, 1x1+ 95%', 270)], after: at('1x3 70%, 1x3 80%, 1x3+ 90%, 5x5 70%', 270), wait: at('1x5 65%, 1x5 75%, 1x5+ 85%'),
      fills: ['3x8-10', '3x3', '3x12-15'].map(t => [F.fill('heavy', t), F.fill('pyramid', t)]), f531: F.fill('531', '3x8-10'),
      bad: [F.today('bar_lb', 225, [5, 5], [2]), F.today('bar_lb', 225, [5, 5], [5]), F.today('bar_lb', 225, [5, 5], [2, 5])],
      held: [F.held('bar_lb', 225, 3, 5, 5), F.held('bar_lb', 225, 4, 5, 5), F.held('bar_lb', 155, 11, 12, 6), F.held('bar_lb', 225, 0, 5, 5) < 225, F.held('bar_lb', 160, 6, 10, 8), F.held('bar_lb', 160, 6, 10, 6)],
      out: [[5, 5, 4], [5, 5, 5], [5, 5, 10], [5, 5, 12], [5, 5, 20], [4, 5, 12]].map(r => { const a = next('bar_lb', 225, [5, 5], r); return [a.k, a.w]; }),
      max: [F.start('bar_lb', 302), Q.maxUp(lift('bar_lb'), 270, 5), F.next('bar_lb', 270, 'made', false)[0], F.next('bar_lb', 270, 'short', false)[0], F.next('bar_lb', 270, 'short short', false)[0], F.next('bar_lb', 270, 'short', true)[0], F.next('bar_lb', 270, 'just', false)[0], F.next('bar_lb', 270, 'just just just', false)[0], Q.maxNext(lift('bar_lb'), 270, ['made'], 5, { by: 10 }).max, F.start('bar_kg', 140)],
      none: Q.maxNext(lift('bar_lb'), 270, [], 5),
      guess: [F.guess('bar_lb', [[135, 5]], [8, 10], 135), ...[10, 8, 6].reduce(([o, d], r) => { const w = F.guess('bar_lb', d, [r, r], null); return [[...o, w], [...d, [w, r]]]; }, [[], [[100, 12]]])[0], F.guess('bar_lb', [[200, 0]], [8, 10], null)],
      find: [F.find('bar_lb', [[95, 5], [135, 5], [185, 5]]), F.find('bar_lb', [[95, 5]]), F.find('bar_kg', [[40, 5], [60, 5], [80, 5]]), F.find('pull_lb', [[0, 5], [10, 5], [25, 5]]), F.find('stack20_lb', [[40, 5], [60, 5], [80, 5]])],
      // 180 lb of body, 50 lb of help for 5: 130 lb moved, a best single of 146. 90% of it is 131, so 49 lb of help; 65% of that is 85, 95 lb of help.
      assist: [F.find('assist_lb', [[-90, 5], [-70, 5], [-50, 5]]), Q.shareLoad(lift('assist_lb'), -50, 0.65), Q.shareLoad(lift('assist_lb'), -50, 0.95), F.next('assist_lb', -50, 'made', false)[0], F.next('assist_lb', -50, 'short short', false)[0]],
      pull: [F.next('pull_lb', 90, 'made', false)[0], F.next('pull_lb', 90, 'short short', false)[0], F.share, Q.shareLoad(lift('pull_lb'), 90, 0.65), Q.shareLoad(lift('pull_lb'), 90, 0.85)].filter(x => x != null),
      offer: [F.offer('bar_lb', 200, [[180, 11]]), F.offer('bar_lb', 200, [[180, 20]]), F.offer('bar_lb', 200, [[180, 7]])],
      counts: [F.outreps('bar_lb', 235, 230, 8) >= 5, F.outreps('bar_lb', 245, 200, 3) < 3, F.outreps('bar_lb', 245, 200, 10) >= 3, F.outreps('bar_lb', 235, 235, 15) === 15, F.outreps('bar_lb', 235, 230, 0) === 0], quiet: [F.days('5 h5/5', 5), F.days('5 h5/3', 5)]
    };
  });
  const eq = (m, a, b) => ok(JSON.stringify(a) === JSON.stringify(b), `2. ${m}`, a);
  eq('a heavy 5 at 225 lb and the rest "Lighter by 10%": 200', hand.heavy, [225, 200]);
  eq('15s nothing says a weight for are asked with none, never 0 lb, in a lighter week too', hand.unsaid, [[225, null], [180, null]]);
  eq('5, 5, 5 typed as three lines is one weight', hand.three, [225, 225, 225]);
  eq('waves of 3, 2, 1: the first one steps up to the single, the second goes by its own reps', hand.waves, [240, 270, 300, 270, 285, 300]);
  eq('5, then 3 x 8, then 5 ends on the weight it began with', hand.back, [225, 185, 225]);
  eq('a ramp of fives with the last marked the heaviest set: 10% a set', hand.ramp, [135, 155, 180, 200, 225]);
  eq('a pyramid up and down: 10 and 8 on the way up by the share, on the way down by their own reps', hand.updown, [180, 200, 225, 185, 170]);
  eq('3 x 5 "Lighter by 10%" before a heavy 5: 200, then 225; and left alone with its 10% on it, by its own reps', [hand.first, hand.alone], [[200, 225], [270]]);
  eq('a week lighter by 20%, with no max: 180; with 3 x 8 after it, 180 and 150', hand.week, [[180], [180, 150]]);
  eq('5/3/1 at a max of 270 lb: its three weeks', hand.wendler, [[175, 200, 230], [190, 215, 245], [200, 230, 255]]);
  eq('5 x 5 at 70% after week 2: 190; and with no max yet, no weight', [hand.after, hand.wait], [[190, 215, 245, 190], [null, null, null]]);
  eq('"Heavy, Then Lighter" and "Pyramid" on 3 x 8-10, 3 x 3 and 3 x 12-15', hand.fills, [['1x5, 3x8-10', '1x12, 1x10, 1x8, 1x6'], ['1x3, 3x3 -10%', '1x9, 1x7, 1x5, 1x3'], ['1x8, 3x12-15', '1x16, 1x14, 1x12, 1x10']]);
  eq('5/3/1 as its author writes it, the last set of each week all-out', hand.f531, '1x5 65%, 1x5 75%, 1x5+ 85% / 1x3 70%, 1x3 80%, 1x3+ 90% / 1x5 75%, 1x3 85%, 1x1+ 95%');
  eq('the heavy 5 at 225 gave 2: the others follow 205, not 225; and 225 where any set made it', hand.bad, [205, 225, 225]);
  eq('3 of 5 on the way up: 210 at most after it; 4 of 5, or 11 of 12, says nothing; none, lighter; 6 of 10 at 160: the 8 is 145, the 6 is 160', hand.held, [210, null, null, true, 145, 160]);
  eq('5, 5 and an all-out set at 225: 4 keeps it, 5 goes to 230, 10 to 240, 12 to 250, and 20 is read as 12; a set missed before it keeps it', hand.out, [['beat', 225], ['up', 230], ['up', 240], ['up', 250], ['up', 250], ['beat', 225]]);
  eq('an estimate of 302 starts at 270; up 5; the same after one short round, 240 after two, or after one where no set came near; the same once just made, up the third time; the lifter\'s own 10; 140 kg starts at 125', hand.max, [270, 5, 275, 270, 240, 240, 270, 275, 280, 125]);
  eq('with no round done, the max stays as it is', hand.none, { max: 270, why: 'again' });
  eq('nothing logged: 135 x 5 gives 3 x 8-10 at 115; a first pyramid after 100 x 12 is 100, 105, 110; no rep done gives no guess', hand.guess, [115, 100, 105, 110, null]);
  eq('a max found from three heavier sets of 5: 185 lb gives 185, 80 kg gives 80; not from one set; 25 lb added at 200 lb body weight gives 25 added; a stack in 20s, 80', hand.find, [185, null, 80, 25, 80]);
  eq('an assisted lift, 180 lb of body and 50 lb of help for 5: the max is 50 lb of help, 65% of it 100 (95.5, by tens) and 95% of it 60 (56.5); a good round takes 5 lb of help off, two short ones add 15', hand.assist, [-50, -100, -60, -45, -65]);
  eq('90 lb added at 200 lb of body weight: up 5, or down 30 (10% of all that is moved); 65% of it is body weight alone, 85% 45 lb added', hand.pull, [95, 60, 0, 45]);
  eq('a higher max is offered at 10% over: 180 x 11 on 200, and 20 reps read as 12; not for 7', hand.offer, [220, 225, null]);
  eq('230 x 8 where 235 x 5 was asked made it; 200 x 3 where 245 x 3 was asked did not; 200 x 10 did; 15 at the load asked are 15, and none is none', hand.counts, [true, true, true, true, true]);
  eq('a day held lower with every rep made says nothing of the heavy set; one with a set short does', hand.quiet, [[0], [0, 1]]);

  // ---- 3. Limits.
  const broken = await P.page.evaluate(() => {
    const { F, Q, lists, lift, lines, next, unit } = window.__t, bad = [], B = (...x) => bad.push(x);
    const SH = ['1x5, 3x5 -10%', '1x12, 1x10, 1x8, 1x6', '1x10-12, 1x8-10, 1x6-8', '1x5, 1x5, 1x5, 1x5 top', '3x3 -15%, 1x3'].map(lines);
    let n = 0;
    for (const g in lists) {
      const l = lists[g], has = x => l.includes(x), L = lift(g);
      for (const s of SH) { const k = Q.leadOf(s); s.forEach((p, i) => { if (Q.sourceOf(s, i) !== 'off') return; let was = -Infinity; for (const w of l) { n++; const x = Q.followAt(L, s, i, w); if (!has(x)) B('not a load there is', g, w, x); if (x > w) B('over the heaviest', g, w, x); if (x < was) B('down as the heaviest goes up', g, w, x, was); was = x; } }); }
      if (!L.body) for (const [lo, hi] of [[3, 3], [5, 5], [8, 12]]) l.forEach((w, j) => { let was = 0; for (let o = hi; o <= 40; o++) { n++; const x = next(g, w, [lo, hi], [hi, hi, o]).w; if (!has(x)) B('all-out: not a load there is', g, w, x); if (x < was) B('all-out: lighter for more reps', g, w, o, x, was); if (x > w * 1.25 + 1e-9 && x !== l[j + 1]) B('all-out: over a quarter more', g, w, o, x); was = x; } });
      for (let m = L.body ? l[0] : unit(g); m <= 700; m += unit(g)) { n++; for (const p of [0.4, 0.65, 0.75, 0.95, 1]) if (!has(Q.shareLoad(L, m, p))) B('a percentage: not a load there is', g, m, p); const up = F.next(g, m, 'made', false)[0], back = F.next(g, m, 'short short', false)[0]; if (up <= m) B('a good round, no more', g, m, up); if (back > m || (back === m && m > (L.body ? 0 : unit(g)))) B('two short, no less', g, m, back); if ((up - m) / (m + L.body) > 0.05 + 1e-9 && m + L.body >= 100) B('up over a twentieth', g, m, up); }
    }
    return { n, bad: bad.slice(0, 5), count: bad.length };
  });
  ok(broken.n > 20000 && !broken.count, `3. ${broken.n} cases, ${broken.count} over a limit`, broken.bad);

  await P.browser.close();
  console.log(fails.length ? `\n${fails.length} FAILED` : '\nALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
