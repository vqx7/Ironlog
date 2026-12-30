// Looking back: which way a lift is going, its PRs and bests, the week's sets, the lighter week and the bodyweight
// rate. Every right answer here comes from outside the app: an independent line and word written in this file from the
// rule's own sentences (docs/RULES.md, "Looking back"), lifters whose real change is known because they are made from
// published reps tables, and plain facts (more weight and more reps is the better set).
//   1. a workout that matches or beats every one before it never reads as a loss, at 1 to 60 reps and any weight
//   2. the best set shown is never beaten on both weight and reps by a set in the log
//   3. ratings change no PR and no word; a weigh-in changes no dated record
//   4. lifters who gain, hold and lose are read as what they are, and the word is the independent one's
//   5. a change is said in sets the lifter did, never in pounds of an estimated max
//   6. the same routine and log read the same however the routine came to be in use; a ready-made plan done to the
//      letter is never told to add anything
//   7. one page gives one thing to do for a muscle
//   8. who is offered a lighter week, and who is not
//   9. one workout never turns a word, and no gain is said until 8 weeks after a PR; two weigh-ins give no rate
//  10. weekly sets: a set rated 4 left counts in full and one at 5 doesn't, a plan raised today asks nothing of last
//      month, a break is judged from the return, 40 sets is far above the range, a rotation followed to the day keeps
//      its streak
//  11. Pick for Me dates a muscle's last hard set by the set, and not by the last workout with that muscle in it
const { open } = require('./h');
const fails = [];
const ok = (c, m, x) => {
  if (c) console.log('ok  ', m);
  else {
    fails.push(m);
    console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 700) : '');
  }
};
const LB = 0.45359237,
  T = '2026-12-05'; // a Saturday
const iso = d => d.toISOString().slice(0, 10);
const add = (s, n) => {
  const d = new Date(s + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
};
/** A repeatable random stream, with a normal draw. */
function stream(seed) {
  let a = seed >>> 0;
  const u = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  u.n = () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u());
  u.pick = xs => xs[Math.floor(u() * xs.length)];
  return u;
}

/* ---------- the independent reading ---------- */

/* Brzycki 1993 to 10 reps, Epley 1985 past them. */
const oneRm = (w, r) => (r <= 10 ? w / (1.0278 - 0.0278 * r) : w * (1 + 0.0333 * r));
/* The 95th percentile of Student's t, found by adding up its density. */
const tCache = {};
function t95(df) {
  if (tCache[df]) return tCache[df];
  const lnG = z => {
    let s = 0;
    for (; z < 20; z++) s -= Math.log(z);
    return s + (z - 0.5) * Math.log(z) - z + 0.5 * Math.log(2 * Math.PI) + 1 / (12 * z);
  };
  const c = Math.exp(lnG((df + 1) / 2) - lnG(df / 2)) / Math.sqrt(df * Math.PI),
    f = x => c * Math.pow(1 + (x * x) / df, -(df + 1) / 2);
  let area = 0.5,
    x = 0;
  const h = 0.0005;
  while (area < 0.95) {
    area += ((f(x) + 4 * f(x + h / 2) + f(x + h)) * h) / 6;
    x += h;
  }
  return (tCache[df] = x);
}
/* Least squares by its normal equations, a column a level and one for the days, solved by elimination. */
function fit(p) {
  const all = p.reduce((m, q) => m.set(q.k, [...(m.get(q.k) || []), q]), new Map());
  const use = [...all.values()].filter(a => a.length > 1);
  if (!use.length) return null;
  const rows = use.flatMap((a, i) => {
    const top = a.reduce((s, q) => s + q.v, 0) / a.length;
    return a.map(q => ({ x: [q.d, ...use.map((_, j) => (i === j ? 1 : 0))], y: (100 * q.v) / top }));
  });
  const n = rows.length,
    k = use.length + 1;
  if (n - k < 1) return null;
  const A = Array.from({ length: k }, (_, i) => [
    ...Array.from({ length: k }, (_, j) => rows.reduce((s, r) => s + r.x[i] * r.x[j], 0)),
    rows.reduce((s, r) => s + r.x[i] * r.y, 0),
    ...Array.from({ length: k }, (_, j) => (i === j ? 1 : 0))
  ]);
  for (let i = 0; i < k; i++) {
    let b = i;
    for (let j = i + 1; j < k; j++) if (Math.abs(A[j][i]) > Math.abs(A[b][i])) b = j;
    [A[i], A[b]] = [A[b], A[i]];
    if (Math.abs(A[i][i]) < 1e-9) return null;
    const d = A[i][i];
    A[i] = A[i].map(v => v / d);
    for (let j = 0; j < k; j++) if (j !== i) A[j] = A[j].map((v, c) => v - A[j][i] * A[i][c]);
  }
  const beta = A.map(r => r[k]);
  const rss = rows.reduce((s, r) => s + (r.y - r.x.reduce((t, v, i) => t + v * beta[i], 0)) ** 2, 0);
  return {
    week: 7 * beta[0],
    margin: 7 * t95(n - k) * Math.sqrt(((rss / (n - k)) * A[0][k + 1])),
    days: p[p.length - 1].d - p[0].d
  };
}
/* The word, sentence by sentence: up or down when the whole 90% range is on one side of zero, down only for 3% or more;
   no gain from 8 weeks when the range rules out 3% in 12; nothing under 6 workouts or 4 weeks. `edge`: too near a limit
   to hold the app to, since the two formulas' published coefficients differ in the third digit. */
function wordAlone(p) {
  const f = p.length >= 6 ? fit(p) : null;
  if (!f || f.days < 28) return { w: 'early', f };
  const near = v => Math.abs(v) < 0.02;
  const fell = (-f.week * f.days) / 7;
  const edge =
    near(f.week - f.margin) ||
    near(f.week + f.margin) ||
    near(f.week + f.margin - 0.25) ||
    Math.abs(fell - 3) < 0.05;
  if (f.week > f.margin) return { w: 'up', edge, f };
  if (f.week < -f.margin && fell >= 3) return { w: 'down', edge, f };
  return { w: f.days >= 56 && f.week + f.margin < 0.25 ? 'flat' : 'unclear', edge, f };
}
/* A rise or a fall is over once the last 8 weeks, 6 workouts at least, went on at under half its pace: those weeks are
   then read alone. The last 8 weeks begin with the last workout done 8 weeks ago or more. */
function wordOnce(p) {
  const a = wordAlone(p);
  if (a.w !== 'up' && a.w !== 'down') return a;
  const back = p[p.length - 1].d - 56,
    old = p.filter(q => q.d <= back).length;
  const from = Math.min(old - 1, p.length - 6);
  if (from <= 0) return a;
  const b = wordAlone(p.slice(from));
  if (!b.f) return a;
  const share = b.f.week / a.f.week;
  const edge = a.edge || b.edge || Math.abs(share - 0.5) < 0.02;
  return share < 0.5 ? { ...b, edge } : { ...a, edge };
}
/* One odd workout isn't on the line: 7% or more over both the one before it and the one after, or 7% or more under both,
   at its own rep range and machine. The latest is odd by the one before it alone, and only where
   it is under it: a good day counts at once. After an odd one the next is held to the
   workout before it, not to the odd one. */
function withoutOdd(p) {
  const left = new Set(p);
  for (const k of new Set(p.map(q => q.k))) {
    const a = p.filter(q => q.k === k);
    for (let i = 1; i < a.length; i++) {
      const before = a.slice(0, i).reverse().find(q => left.has(q)),
        after = a[i + 1],
        beside = [before, after].filter(Boolean).map(q => a[i].v / q.v);
      if ((after && beside.every(x => x >= 1.07)) || beside.every(x => x <= 0.93)) left.delete(a[i]);
    }
  }
  return p.filter(q => left.has(q));
}
/* The day of a log's last PR: a set stronger than every one of the workouts before it, or as strong with more reps than any
   as heavy; one of more than 12 reps read as 12 beside one of fewer. `maybe`: too near even for the two formulas' digits to say. */
function lastPr(log) {
  const strong = (p, q) => {
    const n = Math.min(p.r, q.r) > 12 ? 99 : 12;
    return oneRm(p.w, Math.min(p.r, n)) / oneRm(q.w, Math.min(q.r, n));
  };
  const sets = log.map(q => q.reps.map(r => ({ w: q.w, r })));
  const at = { sure: -999, maybe: -999 };
  for (let i = 1; i < log.length; i++) {
    const were = sets.slice(0, i).flat(),
      by = sets[i].map(p => (were.some(q => q.w >= p.w - 1e-6 && q.r >= p.r) ? 0 : Math.min(...were.map(q => strong(p, q)))));
    if (by.some(x => x > 1.002)) at.sure = log[i].d;
    if (by.some(x => x > 0.998)) at.maybe = log[i].d;
  }
  return at;
}
/** The word a lift's log gives: [{d, w, reps, k}], oldest first. */
function wordOf(log) {
  const last = log[log.length - 1].d,
    use = withoutOdd(
      log
        .filter(q => q.d >= last - 84)
        .map(q => ({ d: q.d, k: q.k || '', v: q.reps.reduce((s, r) => s + oneRm(q.w, r), 0) / q.reps.length }))
    );
  const a = wordOnce(use);
  // No gain is never said within 8 weeks of a PR (3.1).
  if (a.w === 'flat') {
    const pr = lastPr(log);
    return last - pr.sure < 56 ? { ...a, w: 'unclear' } : { ...a, edge: a.edge || last - pr.maybe < 56 };
  }
  if (a.w !== 'up' && a.w !== 'down') return a;
  const b = wordOnce(use.slice(0, -1));
  return { w: b.w === a.w ? a.w : b.w === 'early' ? 'early' : 'unclear', edge: a.edge || b.edge };
}

/* ---------- lifters whose real change is known ---------- */

/* Reps a lifter gets at a share of their max: the NSCA's table (Essentials of Strength Training, 4th ed.) to 65%, and
   Nuzzo 2024's averages under it. */
const TABLE = [
  [1, 1],
  [0.95, 2],
  [0.93, 3],
  [0.9, 4],
  [0.87, 5],
  [0.85, 6],
  [0.83, 7],
  [0.8, 8],
  [0.77, 9],
  [0.75, 10],
  [0.7, 11.5],
  [0.67, 12.5],
  [0.65, 15],
  [0.6, 19],
  [0.5, 28],
  [0.4, 42],
  [0.3, 65]
];
function repsAt(share) {
  if (share >= 1) return share > 1.02 ? 0 : 1;
  for (let i = 1; i < TABLE.length; i++) {
    const [a, x] = TABLE[i - 1],
      [b, y] = TABLE[i];
    if (share >= b) return x + ((a - share) / (a - b)) * (y - x);
  }
  return 65;
}
/** A lifter's 26 weeks on one lift: double progression by the book, every set stopped one rep short, `gain` percent a week, 2.5% from one day to the next. */
function trained({ seed, max, step, lo, hi, sets, gain, perWeek, kg }) {
  const u = stream(seed),
    out = [];
  let w = Math.max(step, Math.floor((max * 0.98 * TABLE.find(([, r]) => r >= lo + 2)[0]) / step) * step);
  for (let i = 0; i < 26 * perWeek; i++) {
    const d = Math.round((i * 7) / perWeek),
      today = max * Math.pow(1 + gain / 100, d / 7) * (1 + (u.n() * 2.5) / 100);
    const reps = Array.from({ length: sets }, (_, s) =>
      Math.max(1, Math.floor(repsAt(w / today) * Math.pow(0.95, s) - 1 + u() * 0.6))
    );
    out.push({ d, w: kg ? w : w * LB, reps, k: '' });
    if (reps.every(r => r >= hi)) w += step;
    else if (reps.every(r => r < lo - 1)) w = Math.max(step, w - step);
  }
  return out;
}

(async () => {
  const { browser, page, errors } = await open(process.argv[2] || 'index.html', { clock: `${T}T12:00:00` });
  const ev = (f, a) => page.evaluate(f, a);
  /** One numbered part; a build without what it reads fails it rather than stopping the suite. */
  const part = async (name, f) => {
    try {
      await f();
    } catch (e) {
      ok(false, `${name}: ran`, String(e.message).split('\n')[0]);
    }
  };
  await ev(() => {
    const L = window.__ironlog;
    window.Q = {
      /** A log in use: `sessions` ({date, ex: [{id, w (kg), reps, rir, u}]}), one routine of `days`, the rest as given. */
      load(o) {
        const s = L.normalize(null);
        Object.assign(s.settings, { onboarded: true, unit: 'lb', rirMode: 'on', ...(o.settings || {}) });
        s.bodyweights = o.bodyweights || [];
        for (const e of s.exercises) if (o.ex && o.ex[e.id]) Object.assign(e, o.ex[e.id]);
        if (o.exercises) s.exercises.push(...o.exercises);
        if (o.routine) {
          s.routines = [o.routine];
          s.activeRoutineId = o.routine.id;
        }
        s.breaks = o.breaks || [];
        s.sessions = o.sessions.map((q, i) => ({
          id: `q${i}`,
          date: q.date,
          dayIdx: q.di || 0,
          dayId: q.dayId || '',
          dayName: q.name || 'Day',
          routineId: q.routineId ?? (o.routine ? o.routine.id : ''),
          ...(q.more || {}),
          notes: '',
          ex: q.ex.map(x => ({
            exId: x.id,
            rr: x.rr || [8, 12],
            ...(x.ps ? { ps: x.ps } : {}),
            sets: x.reps.map((r, j) => ({ w: x.w, r, rir: Array.isArray(x.rir) ? x.rir[j] : (x.rir ?? null), u: x.u || 'lb' }))
          }))
        }));
        L.state = L.normalize(s);
        L.invalidate();
      },
      /** A cycle of days, each a list of [exercise, sets, from, to]. */
      routine: (days, more) => ({
        id: 'R',
        name: 'Plan',
        schedule: 'cycle',
        days: days.map((items, i) => ({
          id: `D${i}`,
          name: items ? `Day ${i + 1}` : 'Rest',
          rest: !items,
          items: (items || []).map(([exId, sets, repMin, repMax], k) => ({ uid: `D${i}_${k}`, exId, sets, repMin, repMax, rir: 1, rest: 120 }))
        })),
        ...more
      }),
      text: m => {
        const d = document.createElement('div');
        d.innerHTML = m == null ? '' : String(m);
        return d.textContent.replace(/\s+/g, ' ').trim();
      },
      word: id => {
        const st = L.IDX().exStats[id];
        return st && st.trend ? st.trend.word : undefined;
      }
    };
  });
  /* A lift's word and what its page says of how it is going, after each of `at` workouts of a log, the last of them
     today. The page says it in three places (3.0): how far the lift has come, under its number (`came`); how its trend
     was read, behind the i beside it, after the sentence on what a best estimate is where the number is one (`read`);
     and, of a lift doing worse, what to do, on the card of what is next, in the line that starts with the reading's own
     words, "Down over 9 weeks." (`worse`; the target over it is tests/nextload.js's). `said` is the three, the reading
     first. */
  const read = (id, log, at, more) =>
    ev(
      ([id, log, at, more, T]) => {
        const L = window.__ironlog,
          Q = window.Q;
        const day = n => {
          const d = new Date(T + 'T12:00:00Z');
          d.setUTCDate(d.getUTCDate() + n);
          return d.toISOString().slice(0, 10);
        };
        return at.map(n => {
          const use = log.slice(0, n),
            last = use[use.length - 1].d;
          Q.load({
            ...more,
            routine: Q.routine([[[id, log[0].reps.length, 8, 12]]]),
            sessions: use.map(q => ({
              date: day(q.d - last),
              dayId: 'D0',
              ex: [{ id: (more && more.id) || id, w: q.w, reps: q.reps, rir: q.rir, u: q.u, rr: q.rr, ps: q.ps }]
            }))
          });
          L.ui.tab = 'dash';
          L.render();
          const pg = window.__t.lift(id),
            read = pg.tip.replace(/^Best estimate, or e1RM: the most you could likely lift once, going by your strongest set\. Not a tested max\.\s*/, '');
          const lead = /^(Up over|Down over|No gain in) [^:.]+/.exec(read),
            at = lead ? pg.next.indexOf(`${lead[0]}.`) : -1,
            worse = at < 0 ? '' : pg.next.slice(at);
          return { word: Q.word(id), came: pg.came, mark: pg.mark, read, worse, said: [read, pg.came, worse].filter(Boolean).join(' ') };
        });
      },
      [id, log, at, more || {}, T]
    );

  // ---- 1. Matching or beating last time.
  await part('1', async () => {
    const u = stream(11),
      bad = [];
    let n = 0;
    for (let k = 0; k < 90; k++) {
      const id = u.pick(['bench', 'dbLateral', 'legPress', 'dbCurl', 'backSquat']);
      let w = u.pick([5, 10, 20, 45, 95, 185, 315, 600]),
        reps = Array.from({ length: 3 }, () => 1 + Math.floor(Math.pow(u(), 2) * 58));
      const every = u.pick([2, 3, 4, 7]),
        log = [];
      for (let i = 0; i < 16; i++) {
        log.push({ d: i * every, w: w * LB, reps: [...reps] });
        // More weight for the same reps, more reps at the same weight, both, or the same again.
        if (u() < 0.3) w += u.pick([2.5, 5, 10]);
        if (u() < 0.4) reps = reps.map(r => Math.min(60, r + (u() < 0.6 ? 1 : 0)));
      }
      const out = await read(id, log, [6, 9, 12, 16]);
      out.forEach((q, i) => {
        n++;
        if (!q.word || q.word === 'down' || /down|lower|n\/a|NaN|undefined|weaker|-\d/i.test(q.said)) bad.push([id, w, reps, i, q]);
      });
    }
    ok(n === 360 && !bad.length, '1. a lift whose every set matches or beats last time, at 1 to 60 reps and 5 to 600 lb, never reads down, lower or blank', bad.slice(0, 3));
  });

  // ---- 2. The best set shown.
  await part('2', async () => {
    const u = stream(22),
      bad = [];
    for (let k = 0; k < 60; k++) {
      const id = u.pick(['bench', 'legPress', 'dbCurl', 'pullup', 'pushup']);
      const sessions = Array.from({ length: 14 }, (_, i) => ({
        date: add(T, -7 * (13 - i)),
        ex: [
          {
            id,
            w: (id === 'pushup' ? 0 : Math.round(u() * 30) * 5) * LB,
            reps: Array.from({ length: 3 }, () => 1 + Math.floor(u() * (u() < 0.3 ? 45 : 14))),
            rir: u.pick([null, 0, 2, 5])
          }
        ]
      }));
      const got = await ev(
        ([id, sessions, bw]) => {
          const L = window.__ironlog;
          window.Q.load({ sessions, bodyweights: bw });
          const b = L.allTimeBests(id),
            t = b && (b.top || b.est || b.e1);
          return b && t && t.p ? { w: t.p.w, r: t.p.r } : null;
        },
        [id, sessions, [{ id: 'b', date: '2026-08-01', kg: 82 }]]
      );
      const sets = sessions.flatMap(s => s.ex[0].reps.map(r => [s.ex[0].w, r]));
      if (!got || sets.some(([w, r]) => w > got.w + 1e-6 && r > got.r)) bad.push([id, got, sets.filter(([w, r]) => got && w > got.w && r > got.r)]);
    }
    ok(!bad.length, '2. no set in the log has both more weight and more reps than the best set shown, over 60 random logs', bad.slice(0, 3));
  });

  // ---- 3. Ratings and weigh-ins.
  await part('3', async () => {
    const u = stream(33);
    const res = await ev(
      ([logs]) => {
        const L = window.__ironlog,
          Q = window.Q;
        return logs.map(({ sessions, ratings, late }) => {
          const see = (rated, bw) => {
            Q.load({ sessions: rated ? sessions.map((s, i) => ({ ...s, ex: s.ex.map((x, j) => ({ ...x, rir: ratings[i][j] })) })) : sessions, bodyweights: bw });
            const I = L.IDX();
            return JSON.stringify({
              prs: I.prs.map(p => [p.exId, p.date, p.type, p.w, p.r, !!p.big]),
              words: Object.fromEntries(Object.keys(I.exStats).map(id => [id, Q.word(id)])),
              best: Object.keys(I.byEx).map(id => {
                const b = L.allTimeBests(id),
                  t = b && (b.top || b.est || b.e1);
                return t && t.p ? [id, t.date, t.p.w, t.p.r] : [id, null];
              })
            });
          };
          const bw = [{ id: 'b0', date: '2026-07-01', kg: 80 }];
          const plain = see(false, bw);
          const dated = JSON.parse(see(false, [...bw, late])),
            was = JSON.parse(plain);
          // A first weigh-in too: the PRs of the days before it stay as judged then, with no bodyweight known.
          const old = t => JSON.stringify(JSON.parse(t).prs.filter(p => p[1] < late.date));
          return { rated: see(true, bw) === plain, prs: was.prs.length, weighed: JSON.stringify([dated.prs, dated.best]) === JSON.stringify([was.prs, was.best]), first: old(see(false, [late])) === old(see(false, [])) };
        });
      },
      [
        Array.from({ length: 40 }, () => {
          const w0 = 20 + Math.round(u() * 60);
          const sessions = Array.from({ length: 16 }, (_, i) => ({
            date: add(T, -5 * (15 - i)),
            ex: [
              { id: 'bench', w: (w0 + (u() < 0.5 ? i : 0)) * 5 * LB, reps: [0, 1, 2].map(() => 3 + Math.floor(u() * 10)) },
              { id: 'pullup', w: u() < 0.3 ? 10 * LB : 0, reps: [0, 1, 2].map(() => 3 + Math.floor(u() * 9)) },
              { id: 'dbLateral', w: 20 * LB, reps: [0, 1, 2].map(() => 10 + Math.floor(u() * 10)) }
            ]
          }));
          return {
            sessions,
            ratings: sessions.map(s => s.ex.map(x => x.reps.map(() => u.pick([null, 0, 1, 2, 3, 4, 5])))),
            late: { id: 'b1', date: T, kg: 74 + u() * 14 }
          };
        })
      ]
    );
    ok(res.every(r => r.rated) && res.reduce((a, r) => a + r.prs, 0) > 200, '3. rating the sets, or not, gives the same PRs, the same best sets and the same word on every lift', res.filter(r => !r.rated).length);
    ok(res.every(r => r.weighed), '3. a new weigh-in changes no PR and no record already dated', res.filter(r => !r.weighed).length);
    ok(res.every(r => r.first), '3. nor does a first weigh-in change a PR of a day before it', res.filter(r => !r.first).length);
    // The two cases V decided on (2026-12-26): weight and reps make a PR, a rating never does.
    const two = await ev(() => {
      const L = window.__ironlog,
        LB = 0.45359237,
        prs = (a, b) => {
          window.Q.load({ sessions: [a, b].map(([r, rir], i) => ({ date: i ? '2026-12-01' : '2026-11-24', ex: [{ id: 'bench', w: 185 * LB, reps: [r], rir }] })) });
          return L.IDX().prs.filter(p => p.big).length;
        };
      return [prs([8, 1], [8, 3]), prs([8, 3], [10, 0])];
    });
    ok(two[0] === 0 && two[1] === 1, '3. 185 x 8 rated 1 left then 185 x 8 rated 3 left is no PR; 185 x 10 after 185 x 8 rated 3 left is one', two);
  });

  // ---- 4. Lifters whose real change is known, against the independent reading.
  await part('4', async () => {
    const LIFTS = [
      ['bench', [135, 225, 315], 5],
      ['backSquat', [185, 315, 405], 10],
      ['dbCurl', [35, 50], 2.5],
      ['latPulldown', [90, 170], 5]
    ];
    const PLANS = [
      [5, 5, 5],
      [6, 10, 3],
      [8, 12, 3]
    ];
    const count = {},
      off = [];
    let seen = 0,
      edges = 0;
    for (const gain of [0.5, 0, -0.5])
      for (const perWeek of [1, 2]) {
        const k = `${gain}/${perWeek}`,
          c = (count[k] = { up: 0, flat: 0, down: 0, unclear: 0, early: 0, n: 0 });
        for (const [li, [id, maxes, step]] of LIFTS.entries())
          for (const [pi, [lo, hi, sets]] of PLANS.entries())
            for (const [mi, max] of maxes.entries()) {
              const log = trained({ seed: 1 + li * 97 + pi * 31 + mi * 7 + Math.round(gain * 10) * 1009 + perWeek * 5003, max, step, lo, hi, sets, gain, perWeek });
              const rows = log.map(q => ({ ...q, rr: [lo, hi] }));
              const at = rows.flatMap((q, i) => (q.d >= 42 && i % 2 === 0 ? [i + 1] : []));
              const out = await read(id, rows, at, {});
              out.forEach((q, i) => {
                c[q.word] = (c[q.word] || 0) + 1;
                c.n++;
                const mine = wordOf(log.slice(0, at[i]));
                if (mine.edge) edges++;
                else {
                  seen++;
                  if (mine.w !== q.word) off.push([id, k, at[i], mine.w, q.word]);
                }
              });
            }
      }
    ok(seen > 1500 && !off.length, `4. the word is the independent line's on every one of ${seen} readings (${edges} too near a limit to say)`, off.slice(0, 5));
    const pct = (k, w) => (100 * count[k][w]) / count[k].n;
    ok(pct('0.5/1', 'flat') < 5 && pct('0.5/2', 'flat') < 5, '4. lifters gaining 0.5% a week read No gain on under 5% of days', count);
    ok(pct('0.5/1', 'down') < 1 && pct('0.5/2', 'down') < 1, '4. lifters gaining 0.5% a week read Down on under 1% of days', count);
    ok(pct('-0.5/1', 'down') > pct('-0.5/1', 'flat') && pct('-0.5/2', 'down') > pct('-0.5/2', 'flat'), '4. lifters losing 0.5% a week read Down more often than No gain', count);
    ok(pct('-0.5/1', 'up') < 1 && pct('-0.5/2', 'up') < 1, '4. and never Up', count);
    ok(pct('0/2', 'flat') > 25 && pct('0/2', 'up') + pct('0/2', 'down') < 15, '4. lifters who hold still are mostly told so or told nothing', count['0/2']);
  });

  // ---- 5. A change is said in sets.
  await part('5', async () => {
    const u = stream(55),
      bad = [];
    let ups = 0;
    for (let k = 0; k < 24; k++) {
      const gain = k % 2 ? 1.2 : -1.2;
      const log = trained({ seed: 700 + k, max: u.pick([150, 225, 300]), step: 5, lo: 6, hi: 10, sets: 3, gain, perWeek: 2 }).map(q => ({ ...q, rr: [6, 10] }));
      const [q] = await read('bench', log, [24]);
      const sets = new Set(log.slice(0, 24).flatMap(x => x.reps.map(r => `${Math.round(x.w / LB)}×${r}`)));
      const said = (q.said.match(/[\d.]+\s*×\s*\d+/g) || []).map(x => x.replace(/\s/g, ''));
      if (q.word === 'up' || q.word === 'down') ups++;
      if (/1RM|estimate|\blb\b.*(up|down)/i.test(q.said) || said.filter(x => !sets.has(x)).length) bad.push(q);
    }
    ok(ups > 12 && !bad.length, '5. a rise or a fall is said in sets that are in the log, with no pounds of an estimated max', bad.slice(0, 3));
    const jump = await read('bench', [95, 95, 115, 115, 135, 135, 155, 165].map((w, i) => ({ d: i * 7, w: w * LB, reps: [10, 10, 10] })), [8]);
    // Under the lift's number, and behind the i beside it with the weeks.
    ok(jump[0].word === 'up' && jump[0].came === '95×10 to 165×10' && jump[0].mark === 'Up' && /^Up over 7 weeks: 95\s*×\s*10 to 165\s*×\s*10/.test(jump[0].said), '5. 95 x 10 to 165 x 10 in 7 weeks, you could hit just that', jump[0]);
  });

  // ---- 6. The same log reads the same by any path, and a plan done to the letter is left alone.
  await part('6', async () => {
    const res = await ev(T => {
      const L = window.__ironlog,
        Q = window.Q;
      const day = n => {
        const d = new Date(T + 'T12:00:00Z');
        d.setUTCDate(d.getUTCDate() + n);
        return d.toISOString().slice(0, 10);
      };
      // Every set of routine `R` done to the letter for `days` days to yesterday, a rep stronger every other week.
      const did = (R, days, every) =>
        Array.from({ length: days }, (_, k) => k).flatMap(k => {
          const date = day(k - days),
            wd = (new Date(date + 'T12:00:00Z').getUTCDay() + 6) % 7,
            i = R.schedule === 'weekly' ? wd : k % R.days.length,
            d = R.days[i];
          if (!d || d.rest || !d.items.length || (every && !every(k))) return [];
          return [{ date, di: i, dayId: d.id, ex: d.items.map(it => ({ id: it.exId, w: 40 + Math.floor(k / 14), reps: Array(+it.sets).fill(+it.repMin + (Math.floor(k / 7) % 2)), rr: [+it.repMin, +it.repMax], ps: +it.sets })) }];
        });
      const say = () => {
        const c = L.coach();
        const avg = L.actualAvg4();
        const st = L.muscleStatus(avg);
        return { coach: Q.text(c.text), under: Object.keys(st).filter(m => st[m].st === 'under'), st: Object.fromEntries(Object.keys(st).map(m => [m, st[m].st])) };
      };
      const out = { letter: [], paths: [] };
      const weekly = R => {
        // The same days pinned to weekdays, as Plan's Fixed Weekdays lays them out, where they fit a week.
        const t = R.days.filter(d => !d.rest);
        if (t.length > 6) return null;
        const at = { 1: [0], 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5] }[t.length];
        return { ...R, schedule: 'weekly', days: Array.from({ length: 7 }, (_, i) => (at.includes(i) ? { ...t[at.indexOf(i)] } : { id: `r${i}`, name: 'Rest', rest: true, items: [] })) };
      };
      for (const t of L.TEMPLATES) {
        const made = L.routineFromTemplate(t.key);
        if (!made) continue;
        for (const R of [made, weekly(made)]) {
          if (!R) continue;
          Q.load({ sessions: did(R, 56), routine: R });
          const a = say();
          out.letter.push({ key: t.key, as: R.schedule, coach: a.coach, under: a.under });
          // The routine as a copy with names and ids of its own.
          const copy = JSON.parse(JSON.stringify(R));
          copy.id = 'mine';
          copy.name = 'Mine';
          copy.days.forEach((d, i) => (d.id = `m${i}`));
          Q.load({ sessions: did(copy, 56), routine: copy });
          const b = say();
          // Picked on the first screen by a build that fitted the stored targets to the plan.
          const fit = Object.fromEntries(Object.entries(L.BANDS).map(([m, [lo, hi]]) => [m, [L.TRACK_ONLY.has(m) ? lo : Math.min(lo, Math.floor(L.plannedSets(R)[m] || 0)), hi]]));
          Q.load({ sessions: did(R, 56), routine: R, settings: { bands: fit, bandsFit: Object.fromEntries(Object.entries(fit).map(([m, [lo]]) => [m, lo])) } });
          const c = say();
          out.paths.push({ key: t.key, as: R.schedule, same: JSON.stringify([a.coach, a.st]) === JSON.stringify([b.coach, b.st]) && JSON.stringify([a.coach, a.st]) === JSON.stringify([c.coach, c.st]), a, b, c });
        }
      }
      return out;
    }, T);
    ok(res.letter.length > 8 && res.letter.every(r => !r.under.length && !/\bAdd\b|below|Get the planned|Hit all|Do every|Finish all/i.test(r.coach)), `6. every ready-made routine, as a cycle and on fixed weekdays, done to the letter for 8 weeks: no muscle below target, nothing to add (${res.letter.length})`, res.letter.filter(r => r.under.length || /\bAdd\b|below|Get the planned|Hit all|Do every|Finish all/i.test(r.coach)).slice(0, 4));
    ok(res.paths.every(p => p.same), '6. the same routine and log read the same as ready-made, as a copy of its own, and as an older build picked it', res.paths.filter(p => !p.same).slice(0, 2).map(p => [p.key, p.as, p.a.coach, p.b.coach, p.c.coach]));
  });

  // ---- 7. One thing to do for a muscle on a page.
  await part('7', async () => {
    const u = stream(77);
    const cases = Array.from({ length: 24 }, (_, k) => ({ made: 1 + u() * 3, sets: 1 + Math.floor(u() * 5), own: k % 3 === 0, k }));
    const bad = [];
    let told = 0;
    for (const c of cases) {
      const seen = await ev(
        ([c, T]) => {
          const L = window.__ironlog,
            Q = window.Q;
          const day = n => {
            const d = new Date(T + 'T12:00:00Z');
            d.setUTCDate(d.getUTCDate() + n);
            return d.toISOString().slice(0, 10);
          };
          const items = [
            ['bench', 4, 6, 10],
            ['backSquat', 4, 6, 10],
            ['latPulldown', 4, 8, 12],
            ['dbCurl', 3, 8, 12],
            ['legCurl', 3, 8, 12]
          ];
          const R = Q.routine([items, null, items, null, items, null, null]);
          const sessions = Array.from({ length: 8 }, (_, w) => Array.from({ length: Math.round(c.made) }, (_, i) => ({ date: day(-7 * (8 - w) - 5 + i * 2), dayId: 'D0', ex: items.map(([id, n, a, b]) => ({ id, w: 50, reps: Array(Math.min(n, c.sets)).fill(a), rr: [a, b], ps: n })) }))).flat();
          Q.load({ sessions, routine: R, settings: { hidden: [], ...(c.own ? { ownTargets: ['chest'], bands: { ...L.BANDS, chest: [20, 26] } } : {}) } });
          const out = [];
          for (const tab of ['today', 'dash']) {
            L.ui.tab = tab;
            L.render();
            document.querySelectorAll('#view details').forEach(d => (d.open = true));
            const t = document.querySelector('#view').innerText.replace(/\s+/g, ' ');
            out.push([...new Set((t.match(/Do every planned set|Hit all your planned workouts first|Add \d+ sets? for [a-z][a-z ]*|Add \d+ sets? a week to [A-Z][^.]*|Add an exercise for [a-z][a-z ]*/g) || []).map(x => (/workouts/.test(x) ? 'the workouts first' : x)))]);
          }
          const a = L.coach();
          return { out, coach: Q.text(a.text) };
        },
        [c, T]
      );
      if (seen.out.some(x => x.length > 1)) bad.push([c, seen]);
      if (seen.out.every(x => x.length)) told++;
    }
    ok(!bad.length, '7. Today and Stats each give one thing to do about the sets a week, never two, over 24 lifters', bad.slice(0, 3));
    ok(told > 12, '7. and both say one to most of them', told);
  });

  // ---- 8. A lighter week is offered, never due.
  await part('8', async () => {
    const run = o =>
      ev(
        ([o, T]) => {
          const L = window.__ironlog,
            Q = window.Q;
          const day = n => {
            const d = new Date(T + 'T12:00:00Z');
            d.setUTCDate(d.getUTCDate() + n);
            return d.toISOString().slice(0, 10);
          };
          const ids = ['bench', 'backSquat', 'latPulldown', 'ohp', 'rdl'];
          const items = ids.map(id => [id, 3, 6, 10]);
          const R = Q.routine(o.plan.map(x => (x ? items : null)));
          const sessions = [];
          for (let w = o.weeks; w >= 1; w--)
            for (let i = 0; i < o.did; i++) {
              const t = o.weeks - w;
              sessions.push({ date: day(-7 * w - 5 + i * 2), dayId: 'D0', ex: ids.map((id, j) => ({ id, w: 60 * (1 + ((o.change[j] || 0) * t) / 100), reps: [8, 8, 8], rr: [6, 10], ps: 3 })) });
            }
          Q.load({ sessions, routine: R, settings: { hidden: [], ...(o.settings || {}) }, bodyweights: (o.scale || []).map(([n, kg], i) => ({ id: `w${i}`, date: day(n), kg })) });
          const f = L.lighterOffer ? L.lighterOffer() : (L.deloadDue && L.deloadDue()) || null;
          L.ui.tab = 'today';
          L.render();
          // Every section of Today open, the Coach's with them.
          document.querySelectorAll('#view details').forEach(d => (d.open = true));
          const page = document.querySelector('#view').innerText;
          // What a lift's own page says to do about it: the card of what is next.
          return { offer: f && (f.k || 'due'), n: f && (f.n || (f.ids || []).length), words: ids.map(id => Q.word(id)), says: /a deload\?|a deload is an option|deload due/i.test(page), due: /deload due/i.test(page), coach: Q.text(L.coach().text), cards: ids.map(id => window.__t.lift(id).next) };
        },
        [o, T]
      );
    const four = [1, 1, 0, 1, 1, 0, 0],
      three = [1, 0, 1, 0, 1, 0, 0];
    const once = await run({ plan: four, did: 1, weeks: 12, change: [] }),
      twice = await run({ plan: [1, 0, 0, 1, 0, 0, 0], did: 2, weeks: 12, change: [] });
    ok(!once.offer && !once.says && !twice.offer && !twice.says, '8. a lifter who comes once or twice a week is offered none, however long the lifts hold still', [once, twice]);
    const misses = await run({ plan: [1, 1, 1, 0, 1, 1, 0], did: 3, weeks: 12, change: [] });
    ok(!misses.offer && !misses.says, '8. nor one who misses two workouts of five every week', misses);
    const rising = await run({ plan: three, did: 3, weeks: 12, change: [1.5, 1.5, 1.5, 1.5, 0] });
    ok(!rising.offer && !rising.says && rising.words.filter(x => x === 'up').length >= 3, '8. nor one with most main lifts up', rising);
    const held = await run({ plan: three, did: 3, weeks: 12, change: [] });
    ok(held.offer === 'weeks' && held.n >= 6 && !held.due, '8. twelve full weeks with nothing up: one is offered, by the weeks, and never called due', held);
    const falls = await run({ plan: three, did: 3, weeks: 10, change: [-1.2, -1.2, -1.2, 0, 0] });
    ok(falls.offer === 'lifts' && falls.n === 3 && /Bench/i.test(falls.coach), '8. three main lifts down at once: offered, with the lifts named', falls);
    // Losing weight is read from the scale: 90 kg down half a percent a week, weighed every third day for five weeks.
    const down3 = { plan: three, did: 3, weeks: 5, change: [-2.5, -2.5, -2.5, 0, 0] },
      scale = Array.from({ length: 12 }, (_, i) => [3 * i - 33, 90 * (1 - (0.005 * 3 * i) / 7)]);
    const cut = await run({ ...down3, scale }),
      steady = await run(down3),
      wish = await run({ ...down3, settings: { bwGoalPct: -0.5 } });
    ok(!cut.offer && !cut.says && steady.offer === 'lifts' && wish.offer === 'lifts', '8. not for lifts down in a lifter the scale shows losing weight; the same lifts at a steady weight are offered one, a goal to lose typed or not', [cut, steady, wish]);
    const fresh = await run({ plan: three, did: 3, weeks: 6, change: [2, 2, 2, 2, 2] });
    ok(!fresh.offer && !fresh.says, '8. nor a beginner six weeks in with every lift going up', fresh);
    // Tiredness shows in every lift. One down while four go up is not sleep, and is told what its own next workout does.
    const one = await run({ plan: three, did: 3, weeks: 10, change: [1.2, 1.2, 1.2, -1.2, 1.2] });
    ok(one.words[3] === 'down' && /^Standing Overhead Press: down over 10 weeks\. /.test(one.coach) && ![one.coach, one.cards[3]].some(x => /sleep/i.test(x)), '8. one lift down while the rest go up is named, on Today and its card, and never put down to sleep', one);
    const both = await run({ plan: three, did: 3, weeks: 10, change: [-1.2, -1.2, 1.2, 0, 0] });
    ok(/sleep/i.test(both.coach) && /sleep/i.test(both.cards[0]) && !/sleep/i.test(both.cards[2]), '8. as many down as up or more: sleep and recovery first', both);
  });

  // ---- 9. One day never decides.
  await part('9', async () => {
    const u = stream(99),
      bad = [];
    for (let k = 0; k < 40; k++) {
      const w = u.pick([95, 185, 275]) * LB;
      const log = Array.from({ length: 18 }, (_, i) => ({ d: i * 4, w, reps: [8, 8, 7].map(r => r + (u() < 0.3 ? 1 : 0) - (u() < 0.3 ? 1 : 0)) }));
      const [a] = await read('bench', log, [18]);
      const shock = k % 2 ? [3, 2, 2] : [14, 13, 12];
      const [b] = await read('bench', [...log, { d: 18 * 4, w, reps: shock }], [19]);
      if (b.word !== a.word && (b.word === 'up' || b.word === 'down')) bad.push([k, a, b]);
    }
    ok(!bad.length, '9. one very good or very bad workout never turns a word to Up or Down', bad.slice(0, 3));
    // Nor takes one away: ten weeks of getting stronger, one bad day or a lighter single set, and the workouts after it.
    const up10 = [[195, [9, 9, 8]], [195, [10, 9, 9]], [195, [10, 10, 10]], [195, [11, 11, 10]], [195, [12, 12, 12]], [205, [9, 8, 8]], [205, [10, 9, 9]], [205, [10, 10, 9]], [205, [11, 10, 10]], [205, [11, 11, 10]]];
    const after = [[205, [11, 11, 11]], [205, [12, 11, 11]]],
      week = rows => rows.map(([w, reps], i) => ({ d: i * 7, w: w * LB, reps }));
    for (const [what, day] of [['205 x 7, 7, 6', [205, [7, 7, 6]]], ['one set of 185 x 9', [185, [9]]]]) {
      const said = await read('bench', week([...up10, day, ...after]), [10, 11, 12, 13]);
      ok(said.every(x => x.word === 'up'), `9. a lift going up, then one day of ${what}: "Up" before it, on that day and after it`, said.map(x => x.said));
    }
    const twice = await read('bench', week([...up10, [205, [7, 7, 6]], [205, [7, 7, 6]]]), [12]);
    ok(twice[0].word === 'unclear', '9. a guard: two such days in a row do count', twice[0].said);
    // A lift that climbed for 8 weeks, then stood still; and one that fell, then held.
    const climb = [[185, 6], [185, 7], [185, 8], [190, 7], [190, 7], [190, 8], [195, 7], [195, 8]].map(([w, r]) => [w, [r, r, r]]);
    const stuck = n => Array.from({ length: n }, (_, i) => [195, [[8, 7, 7], [7, 7, 7], [8, 7, 6]][i % 3]]);
    const fall = [[195, 8], [195, 7], [190, 8], [190, 7], [190, 7], [185, 8], [185, 7], [185, 6]].map(([w, r]) => [w, [r, r, r]]);
    const held = n => Array.from({ length: n }, (_, i) => [185, [[6, 6, 6], [6, 6, 5], [6, 5, 6]][i % 3]]);
    const weekly = rows => rows.map(([w, reps], i) => ({ d: i * 7, w: w * LB, reps }));
    const steps = Array.from({ length: 12 }, (_, i) => i + 8);
    const rose = await read('bench', weekly([...climb, ...stuck(12)]), steps),
      fell = await read('bench', weekly([...fall, ...held(12)]), steps);
    const words = x => x.map(y => y.word).join(' ');
    ok(rose[0].word === 'up' && rose.slice(5).every(x => x.word !== 'up') && rose.slice(0, 8).every(x => x.word !== 'flat') && rose.slice(9).every(x => x.word === 'flat') && /in 9 weeks/.test(rose[9].said), '9. a lift that climbed for 8 weeks and then stood still is never "Up" again after the fifth week, and says "No gain in 9 weeks" the ninth: the weeks since its last PR, never fewer than 8', { words: words(rose), at9: rose[9] });
    // Twelve weeks at the same sets, then a PR: no gain before it, none said with it nor in the weeks after (3.1; "No gain in 12 weeks" and "Back Off" stood beside the week-old PR).
    const same = i => [70, [[9, 8, 7], [9, 9, 7], [9, 8, 8]][i % 3]],
      won = await read('incDb', weekly([...Array.from({ length: 13 }, (_, i) => same(i)), [70, [11, 9, 8]], ...Array.from({ length: 11 }, (_, i) => same(i))]), Array.from({ length: 12 }, (_, i) => i + 13));
    ok(won[0].word === 'flat' && won.slice(1, 9).every(x => x.word !== 'flat' && !/No gain/.test(x.said)) && won[9].word === 'flat' && /in 8 weeks/.test(won[9].said), '9. a lift with no gain that sets a PR is not said to have none until 8 weeks have gone by without another', { words: words(won), said: won.map(x => x.said) });
    ok(fell[0].word === 'down' && fell.slice(7).every(x => x.word !== 'down'), '9. one that fell and then held is not said to be going down from the seventh week on', words(fell));
    const bw = await ev(T => {
      const L = window.__ironlog;
      const day = n => {
        const d = new Date(T + 'T12:00:00Z');
        d.setUTCDate(d.getUTCDate() + n);
        return d.toISOString().slice(0, 10);
      };
      const say = ins => {
        window.Q.load({ sessions: [], bodyweights: ins.map(([d, kg], i) => ({ id: `w${i}`, date: day(d), kg })), settings: { onboarded: true, bwGoalPct: -0.5 } });
        L.ui.tab = 'dash';
        L.render();
        return [...document.querySelectorAll('#view [data-tip], #view p')].map(e => (e.getAttribute('data-tip') || '') + ' ' + e.textContent).filter(x => /\d%? ?(lb|kg)?[^.]{0,30}(a|per) week|early for a rate/i.test(x) && /bodyweight|weigh|rate|goal/i.test(x)).slice(0, 4);
      };
      return { two: say([[-1, 80], [0, 78.6]]), many: say(Array.from({ length: 12 }, (_, i) => [-33 + i * 3, 80 - i * 0.17])) };
    }, T);
    ok(!bw.two.some(x => /[\d.]+ ?(%|lb|kg)/.test(x)) && bw.many.length, '9. two weigh-ins a day apart give no rate a week; twelve over a month do', bw);
    // A weight that isn't changing, a scale's daily swing on it: 30 made-up lifters, and the same with a real loss under it.
    const still = await ev(([T, swings]) => {
      const L = window.__ironlog;
      const day = n => {
        const d = new Date(T + 'T12:00:00Z');
        d.setUTCDate(d.getUTCDate() + n);
        return d.toISOString().slice(0, 10);
      };
      return swings.map(({ at, loss }) => {
        window.Q.load({ sessions: [{ date: day(-2), ex: [{ id: 'bench', w: 60, reps: [8, 8, 8], rr: [6, 10] }] }], bodyweights: at.map((s, i) => ({ id: `w${i}`, date: day(-3 * (at.length - 1 - i)), kg: 80 - loss * i + s })), settings: { onboarded: true } });
        L.state.settings.hidden = [];
        L.ui.folds['today:body'] = true;
        L.ui.tab = 'dash';
        L.render();
        const mark = e => e?.querySelector('.dir')?.getAttribute('aria-label') || '';
        const p = [...document.querySelectorAll('#view [data-mkey="body"] p')].find(e => /give or take/.test(e.textContent)), stats = p ? p.textContent.replace(/\s+/g, ' ').trim() : '', way = mark(p);
        const line = L.bodyRate([...L.state.bodyweights].sort((a, b) => (a.date < b.date ? -1 : 1)), T);
        L.ui.tab = 'today';
        L.render();
        return { stats, way, today: (document.querySelector('#view [data-mkey="body"]') || { textContent: '' }).textContent.replace(/\s+/g, ' ').trim(), wayToday: mark(document.querySelector('#view [data-mkey="body"] .sec-b')), zero: !line || Math.abs(line.week) <= line.margin };
      });
    }, [T, Array.from({ length: 30 }, (_, k) => ({ loss: k % 3 ? 0 : 0.17, at: Array.from({ length: 12 }, () => Math.round((u() - 0.5) * 12) / 10) }))]);
    const said = x => [x.way, x.wayToday].map(w => w === 'Up' || w === 'Down');
    ok(still.filter(x => x.zero).length >= 15 && still.some(x => !x.zero), '9. (the made-up weigh-ins hold both: a range with zero in it, and one without)', still.map(x => x.zero));
    ok(still.every(x => said(x).every(up => up === !x.zero)) && still.filter(x => x.zero).every(x => x.way === "Can't tell yet" && x.wayToday === "Can't tell yet" && /give or take [\d.]+/.test(x.stats)), '9. bodyweight has an arrow only when its range leaves zero out; else the gray dot, on Stats and Today', still.filter(x => said(x).some(up => up !== !x.zero)).slice(0, 3));
  });

  // ---- 10. Weekly sets.
  await part('10', async () => {
    const r = await ev(T => {
      const L = window.__ironlog,
        Q = window.Q;
      const day = n => {
        const d = new Date(T + 'T12:00:00Z');
        d.setUTCDate(d.getUTCDate() + n);
        return d.toISOString().slice(0, 10);
      };
      const weeks = (n, ex, more) => Array.from({ length: n }, (_, k) => ({ date: day(-7 * (n - k) - 2), dayId: 'D0', ex, ...(more ? more(k) : {}) }));
      const chest = (sets, rir, ps) => [{ id: 'bench', w: 60, reps: Array(sets).fill(8), rir, rr: [6, 10], ps: ps || sets }];
      const seven = items => Q.routine([items, null, null, null, null, null, null]);
      const hard = rir => {
        Q.load({ sessions: weeks(7, chest(4, rir)), routine: seven([['bench', 4, 6, 10]]) });
        return L.actualAvg4().chest || 0;
      };
      const out = { hard: { none: hard(null), four: hard(4), five: hard(5) } };
      // A blank set beside sets rated 5 is still a set.
      Q.load({ sessions: weeks(7, chest(4, [5, 5, 5, null])), routine: seven([['bench', 4, 6, 10]]) });
      out.hard.mixed = L.actualAvg4().chest || 0;
      // The plan was 6 sets a week, every one done; today it was raised to 10.
      Q.load({ sessions: weeks(7, chest(6, null, 6)), routine: seven([['bench', 10, 6, 10]]) });
      out.raised = { st: L.muscleStatus(L.actualAvg4()).chest.st, coach: Q.text(L.coach().text) };
      // Six workouts a week for years, three weeks away, two full weeks back.
      const six = Q.routine([[['bench', 2, 6, 10]], [['backSquat', 2, 6, 10]], [['latPulldown', 2, 6, 10]], null]);
      const back = [];
      for (let k = 98; k >= 1; k--) {
        const i = (98 - k) % 4;
        if (i === 3 || (k > 19 && k <= 40)) continue;
        back.push({ date: day(-k), dayId: `D${i}`, ex: [{ id: ['bench', 'backSquat', 'latPulldown'][i], w: 60, reps: [8, 8], rr: [6, 10], ps: 2 }] });
      }
      Q.load({ sessions: back, routine: six });
      out.back = { coach: Q.text(L.coach().text), weeks: L.avgWeeksTxt(L.actualAvg4()), adh: L.adherence() };
      // 40 hard sets a week for chest.
      Q.load({ sessions: Array.from({ length: 35 }, (_, k) => ({ date: day(-36 + k), dayId: 'D0', ex: chest(6) })), routine: Q.routine([[['bench', 6, 6, 10]]]) });
      out.far = { v: L.actualAvg4().chest, st: L.muscleStatus(L.actualAvg4()).chest.st, coach: Q.text(L.coach().text) };
      // Push, pull, legs, rest, rest, followed to the day for 19 weeks and more.
      const ppl = Q.routine([[['bench', 4, 6, 10]], [['latPulldown', 4, 6, 10]], [['backSquat', 4, 6, 10]], null, null]);
      const rot = [];
      for (let k = 140; k >= 1; k--) {
        const i = (140 - k) % 5;
        if (i < 3) rot.push({ date: day(-k), dayId: `D${i}`, ex: [{ id: ['bench', 'latPulldown', 'backSquat'][i], w: 60, reps: [8, 8, 8, 8], rr: [6, 10], ps: 4 }] });
      }
      Q.load({ sessions: rot, routine: ppl });
      out.rot = { streak: L.weekStreak().weeks, need: L.weekStreak().need, coach: Q.text(L.coach().text), adh: L.adherence() };
      return out;
    }, T);
    ok(r.hard.none === 4 && r.hard.four === 4 && r.hard.five === 0, '10. a set rated 4 left counts in full, as an unrated one does; one with 5 or more left doesn\'t', r.hard);
    ok(r.hard.mixed === 1, '10. a set with no rating counts, whatever the sets beside it were rated', r.hard);
    ok(r.raised.st !== 'under' && !/chest/i.test(r.raised.coach), '10. a plan raised from 6 sets to 10 today: the weeks done to the old plan are not short of it', r.raised);
    ok(!/missed|of the last 4|of 4/i.test(r.back.coach + r.back.weeks) && r.back.adh.done >= r.back.adh.need, '10. two full weeks back after three away: judged from the return', r.back);
    ok(r.far.v === 42 && r.far.st === 'over' && /way over the usual range/i.test(r.far.coach), '10. 42 sets a week reads way over the usual range, not at target', r.far);
    ok(r.rot.streak >= 19 && r.rot.need === 3 && r.rot.adh.done >= r.rot.adh.need, '10. push, pull, legs, rest, rest followed to the day keeps its streak, 19 weeks and more, at 3 workouts a week', r.rot);
  });

  // ---- 11. The last hard set.
  await part('11', async () => {
    const r = await ev(T => {
      const L = window.__ironlog,
        Q = window.Q;
      const day = n => {
        const d = new Date(T + 'T12:00:00Z');
        d.setUTCDate(d.getUTCDate() + n);
        return d.toISOString().slice(0, 10);
      };
      // Four hard sets eleven days ago, one heavy single yesterday, and two easy sets today.
      const chest = (n, w, reps, rir) => ({ date: day(n), ex: [{ id: 'bench', w, reps, rir, rr: [6, 10] }] });
      Q.load({
        routine: Q.routine([[['bench', 4, 6, 10]], [['backSquat', 3, 6, 10]]]),
        sessions: [chest(-18, 60, [8, 8, 8, 8]), chest(-11, 60, [8, 8, 8, 8]), chest(-1, 90, [1]), chest(0, 30, [8, 8], 5)]
      });
      const p = L.rankExercises({ ex: [], deload: false, light: false, date: T, dayId: '' }).find(x => x.m === 'chest');
      const rk = L.rankDays(),
        d = rk.rows.find(x => x.day.id === 'D0');
      return { one: p ? L.exReasons(p).map(Q.text).join(' ') : '', day: d ? L.dayWhy(d).map(Q.text).join(' ') : '' };
    }, T);
    ok(/hard yesterday/i.test(r.one + r.day) && !/11 days ago/.test(r.one + r.day), '11. one heavy single yesterday is the last hard day, not the four sets eleven days ago or the easy ones today', r);
  });

  ok(errors.length === 0, 'no page errors', errors.slice(0, 5));
  await browser.close();
  console.log(fails.length ? `FAILED: ${fails.length}\n` + fails.join('\n') : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
