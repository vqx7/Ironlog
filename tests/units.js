// Pounds and kilograms, on inputs a script makes (a feature suite, 2.97; items 1, 16 and 131, NEW-379). Nothing here is
// read from the app's own conversions: a pound is 0.45359237 kg, and what a gym in each unit has is written out below.
//   1  4,000 loads typed in each unit: kept to the gram, shown again as typed, and in the other unit as the sum gives it.
//   2  Every lift of the library that takes a load, logged in one unit and asked for in the other, and in its own: a load
//      a gym in that unit has, near the one done, and a step for reps past the plan; and the log says it as it was typed.
//   3  The same training in a gym in kilograms and one in pounds, each load half the number in kilograms (100 kg, 200 lb):
//      the same words, sets, streaks and PRs on every screen, and every next weight half the number too.
// UNITS_ONLY=1,3 runs some; UNITS_SEED for other inputs.
const { open, everyScreen } = require('./h');

const fails = [];
const ok = (c, m, x) => {
  console.log(c ? 'ok  ' : 'FAIL', m, c || x === undefined ? '' : JSON.stringify(x).slice(0, 1800));
  if (!c) fails.push(m);
};
const ONLY = process.env.UNITS_ONLY ? process.env.UNITS_ONLY.split(',') : null;
const run = n => !ONLY || ONLY.includes(String(n));
const SEED = +(process.env.UNITS_SEED || 1);
const TODAY = '2026-12-07';
const LB = 0.45359237;
/** A repeatable stream of numbers from 0 to 1. */
const stream = seed => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
};

(async () => {
  const P = await open(process.argv[2] || 'index.html', { clock: `${TODAY}T10:00:00`, rir: 'hide' });
  const { page, errors } = P;
  const ev = (f, a) => page.evaluate(f, a);
  const rnd = stream(SEED);

  if (run(1)) {
    // A load a lifter can type: up to 1,000 lb or 450 kg, by 0.05, most of them round.
    const typed = Array.from({ length: 4000 }, () => {
      const step = [0.05, 0.25, 0.5, 1, 2.5, 5][Math.floor(rnd() * 6)];
      return { u: rnd() < 0.5 ? 'lb' : 'kg', n: +(Math.max(1, Math.round((rnd() * 450) / step)) * step).toFixed(2) };
    });
    const got = await ev(typed => {
      const L = window.__ironlog,
        ex = L.EX('bench'),
        was = L.state.settings.unit;
      const inU = (u, f) => {
        L.state.settings.unit = u;
        L.invalidate();
        return f();
      };
      const kept = ['lb', 'kg'].map(u => inU(u, () => typed.map(t => (t.u === u ? L.fromDOf(ex, t.n) : null))));
      const kg = typed.map((_, i) => kept[0][i] ?? kept[1][i]);
      const read = ['lb', 'kg'].map(u =>
        inU(u, () => typed.map((t, i) => [L.loadIn(ex, kg[i]), L.setStr(ex, { w: kg[i], r: 5, u: t.u })]))
      );
      L.state.settings.unit = was;
      L.invalidate();
      return typed.map((_, i) => ({ kg: kg[i], lb: read[0][i], inKg: read[1][i] }));
    }, typed);
    const own = i => (typed[i].u === 'lb' ? got[i].lb : got[i].inKg),
      other = i => (typed[i].u === 'lb' ? got[i].inKg : got[i].lb);
    const bad = f => typed.map((t, i) => [t, got[i], i]).filter(([t, g, i]) => f(t, g, i)).slice(0, 5);
    const a = bad((t, g) => Math.abs(g.kg - (t.u === 'lb' ? t.n * LB : t.n)) > 1e-9);
    ok(!a.length, '1. 4,000 loads typed in pounds and kilograms are each kept to the gram', a);
    const b = bad((t, g, i) => Number(own(i)[0]) !== t.n || own(i)[1] !== `${t.n}×5`);
    ok(!b.length, '1. ... shown again in a field and in a list as they were typed', b);
    const c = bad((t, g, i) => Math.abs(Number(other(i)[0]) - (t.u === 'lb' ? t.n * LB : t.n / LB)) > 0.051);
    ok(!c.length, '1. ... in the other unit, the same weight to a tenth', c);
    const d = bad((t, g, i) => other(i)[1] !== `${t.n} ${t.u}×5`);
    ok(!d.length, '1. ... and in a list there, as typed with its unit named', d);
  }

  if (run(2)) {
    const lifts = await ev(() => {
      const L = window.__ironlog;
      return L.state.exercises.filter(e => !e.timed && !e.assist).map(e => ({ id: e.id, name: e.name, mode: e.bw ? 'bw' : L.loadMode(e), equip: e.equip }));
    });
    // What a gym in each unit has of each kind, and a load a lifter would have on it.
    const GYM = {
      lb: { bar: [45, 315, 5], db: [5, 100, 5], stack: [10, 200, 10], kb: [10, 100, 5], other: [10, 200, 5], bw: [0, 60, 5] },
      kg: { bar: [20, 140, 2.5], db: [2, 40, 2], stack: [5, 90, 5], kb: [4, 48, 4], other: [5, 90, 2.5], bw: [0, 25, 2.5] }
    };
    const kindOf = l => (l.mode === 'bw' ? 'bw' : /Kettlebell/.test(l.name) ? 'kb' : l.equip === 'barbell' || l.equip === 'smith' ? 'bar' : l.equip === 'dumbbell' ? 'db' : l.mode === 'stack' ? 'stack' : 'other');
    const cases = [];
    for (const l of lifts)
      for (const u of ['lb', 'kg'])
        for (const on of ['lb', 'kg'])
          for (let k = 0; k < 3; k++) {
            const [a, b, st] = GYM[u][kindOf(l)];
            const w = a + st * Math.floor(rnd() * ((b - a) / st + 1));
            const lo = [5, 6, 8, 10, 12][Math.floor(rnd() * 5)],
              hi = lo + [0, 2, 4, 5][Math.floor(rnd() * 4)];
            const top = rnd() < 0.5;
            cases.push({ id: l.id, kind: kindOf(l), u, on, w, lo, hi, rs: [0, 1, 2].map(() => (top ? hi + Math.floor(rnd() * 3) : Math.max(1, lo - 2 + Math.floor(rnd() * (hi - lo + 3))))) });
          }
    const got = await ev(
      ([cs, LB]) => {
        const L = window.__ironlog,
          base = JSON.parse(JSON.stringify(L.state));
        base.draft = null;
        base.settings.rirMode = 'off';
        base.bodyweights = [{ id: 'b', date: '2026-11-20', kg: 80 }];
        return cs.map(c => {
          const U = c.u === 'kg' ? 1 : LB,
            S = c.on === 'kg' ? 1 : LB;
          const ses = (id, date, rs) => ({ id, date, dayIdx: 0, dayId: 'A', dayName: 'x', routineId: 'R1', notes: '', ex: [{ exId: c.id, rr: [c.lo, c.hi], ps: 3, sets: rs.map(r => ({ w: c.w * U, u: c.u, r, rir: null })) }] });
          L.state = L.normalize({ ...structuredClone(base), settings: { ...base.settings, unit: c.on }, sessions: [ses('k0', '2026-11-23', [c.lo, c.lo, c.lo]), ses('k1', '2026-11-30', c.rs)] });
          L.invalidate();
          const q = L.askLines(c.id, { sets: 3, repMin: c.lo, repMax: c.hi, rir: 1, rest: 90 }, {}).lines[0].sg;
          return { w: q.w == null ? null : Math.round((q.w / S) * 1e4) / 1e4, k: (q.why || {}).k, target: q.target, last: q.last };
        });
      },
      [cases, LB]
    );
    const T = cases.map((c, i) => ({ ...c, name: lifts.find(l => l.id === c.id).name, at: c.u === c.on ? c.w : c.on === 'kg' ? c.w * LB : c.w / LB, g: got[i] }));
    const on = (w, s) => Math.abs(w / s - Math.round(w / s)) < 1e-6;
    // The loads there are in a gym of the unit read in: fives in pounds; 2.5s in kilograms, and dumbbells by 2 and kettlebells by 4.
    const there = c => (c.on === 'lb' ? on(c.g.w, 5) : (c.kind === 'kb' ? on(c.g.w, 4) : on(c.g.w, 2.5) || (c.kind === 'db' && on(c.g.w, 2))));
    const one = c => (c.on === 'lb' ? 10 : 5);
    const no = f => T.filter(f).map(c => `${c.name}: ${c.w} ${c.u} x ${c.rs} of ${c.lo}-${c.hi}, in ${c.on}: ${c.g.target}`);
    ok(T.length > 1900 && new Set(T.map(c => c.id)).size === lifts.length, `2. (${T.length} workouts of ${lifts.length} lifts, each in both units, read in both)`);
    for (const [what, bad] of [
      ['every lift is asked for a load a gym in the unit read in has', no(c => c.g.w == null || !there(c))],
      ['... near the one done: within a quarter of it, or one step', no(c => Math.abs(c.g.w - c.at) > Math.max(c.at / 4, one(c)) + 1e-6)],
      ['... never lighter, but for the rounding, where every set was in the plan', no(c => Math.min(...c.rs) >= c.lo && c.g.w < c.at - one(c) / 2 - 1e-6)],
      ['... and more, where every set was past it by two', no(c => c.lo < c.hi && Math.min(...c.rs) >= c.hi + 2 && c.g.w < c.at - 1e-6)],
      [
        '... and last time is said as it was typed, its unit named where it is the other one',
        no(c => c.g.last.replace(/^Last \([^)]*\): /, '') !== `${c.rs.map(r => `${c.kind === 'bw' ? (c.w ? `BW+${c.w}` : 'BW') : c.w}${c.u === c.on || (c.kind === 'bw' && !c.w) ? '' : ` ${c.u}`}×${r}`).join(', ')}.`)
      ]
    ])
      ok(!bad.length, `2. ${what} (${bad.length} aren't)`, bad.slice(0, 6));
  }

  if (run(3)) {
    // A lifter in pounds and one in kilograms, each load and bodyweight half the number: the same training, so the same
    // words and counts, and every load on a screen half the number, to its last digit shown. Dumbbells are left out: a
    // rack goes by 5 lb and by 2 kg, which are not halves.
    const DAYS = [
      ['Push', { bench: 185, ohp: 105, pressdown: 60 }],
      ['Pull', { bbRow: 155, latPulldown: 120, cableCurl: 50 }],
      ['Legs', { backSquat: 225, rdl: 185, legExt: 120 }]
    ];
    for (let n = 0; n < +(process.env.UNITS_LOGS || 3); n++) {
      const r = stream(SEED * 1000 + n),
        workouts = [],
        pace = [2.5, 5, 0][n % 3];
      for (let ago = 77, i = 0; ago > 0; ago -= 2 + Math.floor(r() * 2), i++) {
        const [name, lifts] = DAYS[i % 3];
        const up = Math.round(((77 - ago) / 7) * pace * 0.2) * 10;
        workouts.push({
          ago,
          i: i % 3,
          name,
          ex: Object.entries(lifts).map(([id, w]) => [id, w + (id === 'bench' || w > 100 ? up : Math.round(up / 20) * 10), [0, 1, 2].map(() => 7 + Math.floor(r() * 6))])
        });
      }
      const readIn = async u => {
        await ev(
          ([u, workouts, DAYS, TODAY, LB]) => {
            const L = window.__ironlog,
              s = L.normalize(null),
              U = u === 'lb' ? LB : 0.5;
            const date = ago => new Date(Date.parse(TODAY + 'T12:00:00Z') - ago * 864e5).toISOString().slice(0, 10);
            Object.assign(s.settings, { onboarded: true, unit: u, rirMode: 'off' });
            s.routines = [{ id: 'R', name: 'Split', schedule: 'cycle', days: DAYS.map(([name, lifts], i) => ({ id: `d${i}`, name, rest: false, items: Object.keys(lifts).map(exId => ({ uid: `${i}${exId}`, exId, sets: 3, repMin: 8, repMax: 12, rir: 1, rest: 120 })) })) }];
            s.activeRoutineId = 'R';
            s.bodyweights = [70, 42, 14, 3].map((ago, i) => ({ id: `b${i}`, date: date(ago), kg: (180 + i) * U, demo: false }));
            s.sessions = workouts.map((w, k) => ({ id: `s${k}`, date: date(w.ago), dayIdx: w.i, dayId: `d${w.i}`, dayName: w.name, routineId: 'R', notes: '', durMin: 60, ex: w.ex.map(([exId, l, rs]) => ({ exId, rr: [8, 12], ps: 3, sets: rs.map(q => ({ w: l * U, r: q, rir: null, u })) })) }));
            L.state = L.normalize(s);
            L.invalidate();
          },
          [u, workouts, DAYS, TODAY, LB]
        );
        // The plates each side of the bar held on each barbell lift, by the day a number of them was first lifted.
        const [bar, by] = u === 'lb' ? [45, 1] : [20, 0.5],
          barbells = {};
        for (const w of workouts)
          for (const [exId, l] of w.ex.filter(([id]) => ['bench', 'ohp', 'bbRow', 'backSquat', 'rdl'].includes(id)))
            for (let n = 1; bar + 2 * n * bar <= l * by; n++) {
              const on = new Date(Date.parse(TODAY + 'T12:00:00Z') - w.ago * 864e5).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
              barbells[exId] ??= [];
              barbells[exId][n - 1] ??= `${n} Plate${n > 1 ? 's' : ''} a Side ${on}`;
            }
        for (const k of Object.keys(barbells)) barbells[k] = barbells[k].sort().join(' | ');
        const read = await everyScreen(page);
        // What each lift is asked next in the words a lifter reads, not in the kilograms the app keeps.
        for (const k of Object.keys(read)) if (/ next target$/.test(k)) delete read[k];
        return Object.assign(
          read,
          // A lift's page (3.0) keeps its records behind folds and sets a date beside a load, so it is read piece by piece, each apart, with what its i's say.
          // Its plates a side go by the gym's own bar and plate, 45 lb or 20 kg, which are no halves: those rows are held to the workouts instead (`barbells`).
          await ev(([u, barbells]) => {
            const L = window.__ironlog,
              was = L.ui.pages.slice(),
              out = {};
            for (const id of new Set(L.state.sessions.flatMap(s => s.ex.map(b => b.exId)))) {
              L.ACT.liftOpen({ dataset: { ex: id } });
              const view = document.getElementById('view'),
                pieces = (el, skip = []) => {
                  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT),
                    said = [];
                  while (w.nextNode()) if (!skip.some(b => b.contains(w.currentNode))) said.push(w.currentNode.data);
                  return said.join(' ').replace(/\s+/g, ' ').trim();
                };
              const rows = [...view.querySelectorAll('[data-act="wkOpen"]')].filter(b => /Plates? a Side/.test(b.textContent));
              const got = rows.map(b => pieces(b)).sort().join(' | ');
              if (got !== (barbells[id] || '')) out[`${id}'s plates in ${u}`] = `${got || 'none'}, not ${barbells[id] || 'none'}`;
              out[`${id}'s page`] = [pieces(view, rows), ...[...view.querySelectorAll('[data-tip]')].map(e => e.dataset.tip)].join(' ').replace(/\s+/g, ' ').trim();
              L.ui.pages = was.slice();
            }
            L.render();
            return out;
          }, [u, barbells]),
          await ev(() => {
            const L = window.__ironlog;
            return Object.fromEntries(
              [...new Set(L.state.sessions.flatMap(s => s.ex.map(b => b.exId)))].map(id => {
                const q = L.askLines(id, L.planFor(id)).lines[0].sg;
                return [`${id}'s next target`, `${q.target} ${q.text} ${q.lastR.join(' ')} ${q.easier ?? ''}`];
              })
            );
          })
        );
      };
      const lb = await readIn('lb'),
        kg = await readIn('kg');
      // A screen's words and numbers, each load with its unit's name read as the same word.
      const parts = t => t.replace(/\b(lb|kg)\b/g, 'UNIT').match(/[\d,]*\.?\d+k?|[^\d\s]+/g) || [];
      const num = t => (/^[\d,]*\.?\d+k?$/.test(t) ? parseFloat(t.replace(/,/g, '')) * (t.endsWith('k') ? 1000 : 1) : null);
      const off = [...Object.entries(lb), ...Object.entries(kg)].filter(([k]) => /'s plates in /.test(k));
      for (const k of Object.keys(lb)) {
        const [a, b] = [parts(lb[k]), parts(kg[k] ?? '')];
        const i = a.findIndex((t, j) => {
          if (t === b[j]) return false;
          const [x, y] = [num(t), num(b[j] ?? '')];
          // Half the number, each rounded as its screen rounds it: a tenth or a whole, and a thousand's tenth or a thousand.
          const slack = /k$/.test(t) ? 1100 : x > 20 || !/\./.test(t) ? 1.5 : 0.15;
          return x == null || y == null || Math.abs(x - 2 * y) > slack;
        });
        if (i >= 0 || a.length !== b.length) off.push([k, a.slice(Math.max(0, i - 9), i + 8).join(' '), b.slice(Math.max(0, i - 9), i + 8).join(' ')]);
      }
      ok(!off.length, `3. log ${n + 1}: ${workouts.length} workouts in pounds, and the same in kilograms at half the numbers, read the same on ${Object.keys(lb).length} screens, sheets and targets`, off);
    }
  }

  ok(!errors.length, 'no page error', errors.slice(0, 2));
  await P.browser.close();
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => {
  console.log('FAIL crash', e.stack);
  process.exit(1);
});
