// V's rulings about numbers, each as concrete cases with the answer the ruling gives (V, 2026-11-06 22:16: rulings
// enforced by tests, never by memory). One table: a case names its ruling, the history it starts from and the answer
// a lifter is owed. A change that moves a ruled answer fails here and names the ruling. Expected answers come from
// the rulings, never from a build: a case that fails on the current build is a finding, reproduced and reported,
// never an expectation edited to match. claude/ironlog-rulings-register.md (the project) lists every ruling and
// where it is enforced; this suite holds the corners no other suite held (NEW-75: r54's 8 lb was pinned at 12 lb only).
// `node tests/rulings.js [file]`; RULINGS_ONLY=A,B,C runs some sections (A loads and steps, B PRs, C readings and
// weekly targets; since 2.34, 387: E stalls, F trends, G weekly hard sets, H bodyweight lifts, I the coach).
const { open } = require('./h');
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 1200) : ''); } else console.log('ok  ', m); return !!c; };
const FILE = process.argv[2] || 'index.html';
const ONLY = process.env.RULINGS_ONLY ? process.env.RULINGS_ONLY.split(',') : null;
const run = n => !ONLY || ONLY.includes(n);

// Section A: loads and steps. Each case: the ruling, the lift, the unit, the load of three earlier sessions (in the
// unit), the reps of the two before the last (`prev`, 12 each when not given) and of the last (`r`), the option
// (light or deload), and the answer: the next load in the unit, a test of it, or the words the target must hold
// (`text`). A session short of its usual sets the target from the last full session before it (the Guide's Last),
// so the cases that check "the target repeats" have full sessions under the top of the range before the short one.
const PLAN = { sets: 3, repMin: 8, repMax: 12, rir: 1, rest: 120 };
const A = [
  // r54 (V's call, 2026-10-18): lb dumbbells read on a 5 lb rack; 12 steps to 15, 8 to 10, a Lighter day from 12 is 10.
  // The next weight is the rack's (r54); a step large for the load builds reps to it first (NEW-6, V 2026-10-27). The
  // workouts before are short of the top: several in a row at it bring the next pair too (NEW-515).
  { rule: 'r54 and NEW-6: 12 lb dumbbells at the top of the range build reps toward 15 (the step of 3 lb is large, so reps first)', ex: 'dbCurl', u: 'lb', w: 12, prev: [11, 11, 10], r: [12, 12, 12], text: /\b15\slb per dumbbell once every set reaches \d+/, want: 'the next pair named is 15 lb' },
  { rule: 'r54 and NEW-6: 8 lb dumbbells at the top of the range build reps toward 10 (2.29 named 15, NEW-75)', ex: 'dbCurl', u: 'lb', w: 8, prev: [11, 11, 10], r: [12, 12, 12], text: /\b10\slb per dumbbell once every set reaches \d+/, notText: /\b15\slb per dumbbell once/, want: 'the next pair named is 10 lb' },
  { rule: 'r54 (V, 2026-10-18): a Lighter Day from 12 lb dumbbells is 10', ex: 'dbCurl', u: 'lb', w: 12, r: [12, 12, 12], opt: { light: true }, want: 10 },
  // 367 (V's pick, 2026-11-02): the step by how a lift is loaded: 10 lb or 5 kg on a bar or a stack, 5 lb or 2 kg each dumbbell.
  { rule: '367 (V, 2026-11-02): a barbell lift steps 10 lb', ex: 'bench', u: 'lb', w: 135, r: [12, 12, 12], want: 145 },
  { rule: '367 (V, 2026-11-02): a barbell lift steps 5 kg', ex: 'bench', u: 'kg', w: 60, r: [12, 12, 12], want: 65 },
  { rule: '367 (V, 2026-11-02): a stack steps 10 lb', ex: 'latPulldown', u: 'lb', w: 100, r: [12, 12, 12], want: 110 },
  { rule: '367 (V, 2026-11-02): a stack steps 5 kg', ex: 'latPulldown', u: 'kg', w: 50, r: [12, 12, 12], want: 55 },
  { rule: '367 (V, 2026-11-02): dumbbells step 2 kg each', ex: 'dbBench', u: 'kg', w: 20, r: [12, 12, 12], want: 22 },
  { rule: '367 (V, 2026-11-02): dumbbells step 5 lb each', ex: 'dbBench', u: 'lb', w: 45, r: [12, 12, 12], want: 50 },
  // r27 and CLAUDE.md Numbers: lighter loads and deloads are whole steps below, never under the empty bar.
  { rule: 'r27: a Lighter Day at the empty bar stays at the bar', ex: 'bench', u: 'lb', w: 45, r: [12, 12, 12], opt: { light: true }, test: v => v === 45, want: '45' },
  { rule: 'r27: a deload at the empty bar stays at the bar', ex: 'bench', u: 'lb', w: 45, r: [12, 12, 12], opt: { deload: true }, test: v => v === 45, want: '45' },
  { rule: 'r27: a Lighter Day from 95 lb bench is whole 10 lb steps below, never under the bar', ex: 'bench', u: 'lb', w: 95, r: [12, 12, 12], opt: { light: true }, test: v => v >= 45 && v < 95 && Math.abs((95 - v) % 10) < 1e-6, want: '45 to 85 in 10 lb steps' },
  { rule: 'r27: a deload from 60 kg bench is whole 5 kg steps below, never under the bar', ex: 'bench', u: 'kg', w: 60, r: [12, 12, 12], opt: { deload: true }, test: v => v >= 20 && v < 60 && Math.abs((60 - v) % 5) < 1e-6, want: '20 to 55 in 5 kg steps' },
  // V's one rule (2026-10-18) and 387-B3 (V, 2026-11-04): fewer sets, or a missed set (0 reps), repeat the target.
  { rule: 'One rule (control): three full sets at the top after sessions under it steps up', ex: 'bench', u: 'lb', w: 135, prev: [10, 10, 10], r: [12, 12, 12], want: 145 },
  { rule: 'One rule (V, 2026-10-18): two of three sets at the top repeats the target', ex: 'bench', u: 'lb', w: 135, prev: [10, 10, 10], r: [12, 12], want: 135 },
  { rule: '387-B3 (V, 2026-11-04): a missed set (0 reps) never earns a step up', ex: 'bench', u: 'lb', w: 135, prev: [10, 10, 10], r: [12, 12, 0], want: 135 },
  { rule: 'One rule: under the top of the range the load holds', ex: 'bench', u: 'lb', w: 135, prev: [10, 10, 10], r: [10, 10, 10], want: 135 }
];

(async () => {
  if (run('A')) {
    const D = await open(FILE, { w: 390, h: 844, clock: '2026-11-06T10:00:00' });
    const got = await D.page.evaluate(({ A, PLAN }) => {
      const L = window.__ironlog, LB = 0.45359237;
      let seq = 0;
      return A.map(c => {
        const S = L.state;
        S.settings.onboarded = true; S.settings.unit = c.u; delete S.settings.gym; S.draft = null;
        const kg = c.u === 'lb' ? c.w * LB : c.w;
        seq++;
        S.sessions = ['2026-10-16', '2026-10-23', '2026-10-30'].map((date, i) => ({ id: `a${seq}_${i}`, date, dayIdx: 0, dayName: 'A', notes: '', ex: [{ exId: c.ex, rr: [PLAN.repMin, PLAN.repMax], sets: (i === 2 ? c.r : c.prev || [12, 12, 12]).map(r => ({ w: kg, r, rir: 1, warm: false, drop: false })) }] }));
        L.state = L.normalize(S); L.invalidate();
        try {
          const g = L.suggest(c.ex, PLAN, c.opt || {});
          return { w: g.w == null ? null : Math.round((c.u === 'lb' ? g.w / LB : g.w) * 100) / 100, words: `${g.text || ''} | ${g.target || ''}` };
        } catch (e) { return 'error: ' + e; }
      });
    }, { A: A.map(({ test, text, notText, ...c }) => c), PLAN });
    A.forEach((c, i) => {
      const g = got[i], v = g && g.w;
      const pass = c.text ? c.text.test(g.words) && (!c.notText || !c.notText.test(g.words)) : typeof v === 'number' && (c.test ? c.test(v) : Math.abs(v - c.want) < 1e-6);
      ok(pass, `A. ${c.rule}: ${c.u} ${c.w} x ${c.r.join(', ')}${c.opt ? ' ' + Object.keys(c.opt)[0] : ''} -> ${c.want}`, g);
    });
    ok(!D.errors.length, 'A. no page errors', D.errors);
    await D.browser.close();
  }
  // Section B: PRs, as the PR list counts them (IDX().prs, big: counted and announced). Each case: earlier sessions
  // and the session judged (its own flags), all in kg; the ruling says whether that session counts a PR.
  if (run('B')) {
    const B = [
      { rule: 'A PR is a PR on any day (V, 2026-10-18): a heavier, stronger set on a Lighter Day counts', ex: 'bench', prev: [[100, 8]], set: [110, 8], flags: { light: true }, want: true },
      { rule: 'A PR is a PR on any day (V, 2026-10-18): on a deload day too', ex: 'bench', prev: [[100, 8]], set: [110, 8], flags: { deload: true }, want: true },
      { rule: 'r58: a heavier set that is not stronger is no counted PR (Heaviest yet)', ex: 'bench', prev: [[100, 10]], set: [105, 3], want: false },
      { rule: 'r58: the same load and reps again is no PR', ex: 'bench', prev: [[100, 8]], set: [100, 8], want: false },
      { rule: 'R72-4 (V, 2026-11-04): a rep more past 12 at the same load counts', ex: 'bench', prev: [[60, 13]], set: [60, 14], want: true },
      { rule: '387-B3 (V, 2026-11-04): a missed set (0 reps) is never a PR, however heavy', ex: 'bench', prev: [[100, 8]], set: [140, 0], want: false },
      { rule: 'A change of units is never a PR: the same load shown in lb', ex: 'bench', prev: [[100, 8]], set: [100, 8], unit: 'lb', want: false }
    ];
    const D = await open(FILE, { w: 390, h: 844, clock: '2026-11-06T10:00:00' });
    const got = await D.page.evaluate(B => {
      const L = window.__ironlog;
      return B.map((c, n) => {
        const S = L.state;
        S.settings.onboarded = true; S.settings.unit = 'kg'; delete S.settings.gym; S.draft = null;
        const day = i => ['2026-10-02', '2026-10-09', '2026-10-16', '2026-10-23'][i];
        const mk = (id, date, [w, r], flags) => ({ id, date, dayIdx: 0, dayName: 'A', notes: '', ...(flags || {}), ex: [{ exId: c.ex, rr: [6, 12], sets: [{ w, r, rir: null, warm: false, drop: false }] }] });
        S.sessions = [...c.prev.map((x, i) => mk(`b${n}_${i}`, day(i), x)), mk(`b${n}_x`, '2026-10-30', c.set, c.flags)];
        if (c.unit) S.settings.unit = c.unit;
        L.state = L.normalize(S); L.invalidate();
        return L.IDX().prs.filter(p => p.sid === `b${n}_x` && p.big).map(p => p.type);
      });
    }, B);
    B.forEach((c, i) => ok(got[i].length > 0 === c.want, `B. ${c.rule}`, { counted: got[i] }));
    ok(!D.errors.length, 'B. no page errors', D.errors);
    await D.browser.close();
  }

  // Section C: readings and targets over time, and D: weekly targets.
  if (run('C')) {
    const D = await open(FILE, { w: 390, h: 844, clock: '2026-11-06T10:00:00' });
    const r = await D.page.evaluate(() => {
      const L = window.__ironlog, S = L.state, PLAN = { sets: 3, repMin: 8, repMax: 12, rir: 1, rest: 120 };
      S.settings.onboarded = true; S.settings.unit = 'kg'; delete S.settings.gym; S.draft = null;
      const ses = (id, date, w, r) => ({ id, date, dayIdx: 0, dayName: 'A', notes: '', ex: [{ exId: 'bench', rr: [8, 12], sets: [0, 1, 2].map(() => ({ w, r, rir: null, warm: false, drop: false })) }] });
      // At the top of the range, then more than four weeks off (Sep 4 to Nov 6).
      S.sessions = [ses('c1', '2026-08-28', 100, 12), ses('c2', '2026-09-04', 100, 12)];
      L.state = L.normalize(S); L.invalidate();
      const back = L.suggest('bench', PLAN, {});
      // The same, trained last week: the step up.
      S.sessions = [ses('c3', '2026-10-23', 100, 12), ses('c4', '2026-10-30', 100, 12)];
      L.state = L.normalize(S); L.invalidate();
      const on = L.suggest('bench', PLAN, {});
      return { back: back.w, backText: back.text, on: on.w, chest: L.hasTarget('chest'), calves: L.hasTarget('calves'), forearms: L.hasTarget('forearms'), serratus: L.hasTarget('serratus') };
    });
    ok(r.back != null && r.back <= 100 + 1e-6, 'C. A break of more than four weeks restarts the readings: no step up from the sets before it (CLAUDE.md, Numbers)', r);
    ok(r.on > 100 + 1e-6, 'C. (control) the same sets last week step up', r);
    ok(r.chest === true && r.calves === true, 'D. r58: chest and calves, trained directly for size, have a weekly target by default (TARGETED)', r);
    ok(r.forearms === false && r.serratus === false, 'D. r58: forearms and serratus are tracked only until the lifter gives them a target', r);
    ok(!D.errors.length, 'C. no page errors', D.errors);
    await D.browser.close();
  }


  // Sections E to I (2.34, 387): the written rules for stalls (E), trends (F), weekly hard sets (G), bodyweight lifts
  // (H) and the coach (I), from the Guide and CLAUDE.md's Numbers, each as cases on both sides of its cut-off. The
  // 11-04 audit checked these on 400 generated lifters; these cases keep its answers from moving.
  if (run('E') || run('F') || run('G') || run('H') || run('I')) {
    const D = await open(FILE, { w: 390, h: 844, clock: '2026-11-06T10:00:00' });
    const r = await D.page.evaluate(() => {
      const L = window.__ironlog, out = {};
      // One lift's sessions, weekly, ending 2026-11-05: each [load, reps of every set] (or [load, reps, range]).
      const wk = (n, i) => { const d = new Date(Date.UTC(2026, 10, 5) - 7 * 86400000 * (n - 1 - i)); return d.toISOString().slice(0, 10); };
      const ses = (id, date, items) => ({ id, date, dayIdx: 0, dayName: 'A', notes: '', ex: items.map(([exId, w, reps, rr, extra]) => ({ exId, rr: rr || [8, 12], sets: reps.map(r => ({ w, r, rir: null, warm: false, drop: false, ...(extra || {}) })) })) });
      const lift = (exId, rows, rr, start) => rows.map(([w, reps, r2], i) => ses(`${exId}${start || ''}${i}`, wk(rows.length, i), [[exId, w, reps, r2 || rr]]));
      const put = (sessions, more) => {
        const S = L.state;
        S.settings.onboarded = true; S.settings.unit = 'kg'; delete S.settings.gym; delete S.settings.rirHalf; S.draft = null;
        S.injuries = []; S.bodyweights = []; S.deloadWeek = null;
        S.sessions = sessions;
        if (more) more(S);
        L.state = L.normalize(S); L.invalidate();
        return L.IDX();
      };
      const st = (I, id) => I.exStats[id] || {};
      const flat = Array.from({ length: 10 }, () => [100, [10, 10, 10]]);
      const word = x => (x.trend ? x.trend.word : null);
      // E. No gain.
      out.E1 = word(st(put(lift('bench', flat)), 'bench'));
      out.E2 = word(st(put(lift('bench', [5, 6, 6, 7, 8, 8, 9, 10, 11, 12].map(r => [100, [r, r, r]]))), 'bench'));
      out.E3 = word(st(put(lift('bench', [[100, [10, 10, 10]], [100, [11, 11, 11]], [100, [12, 12, 12]], [105, [8, 8, 8]], [105, [9, 9, 9]], [105, [10, 10, 10]], [105, [11, 11, 11]], [105, [12, 12, 12]], [110, [10, 10, 10]], [110, [11, 11, 11]]])), 'bench'));
      out.E4 = [3, 5, 8].map(n => word(st(put(lift('bench', flat.slice(0, n))), 'bench')));
      out.E5 = st(put(lift('bench', flat), S => { S.injuries = [{ id: 'j1', m: 'chest', note: '', date: '2026-10-20' }]; }), 'bench').trend.word;
      // Three main lifts going down together: a lighter week is an option; two are not enough, nor are three that hold.
      const down = Array.from({ length: 9 }, (_, i) => [120 - 2.5 * i, [10, 10, 10]]);
      const offer = (ids, rows) => { put(ids.flatMap(id => lift(id, rows, null, id))); const c = L.coach(), o = L.lighterOffer(); return { k: o && o.k, act: !!(c.act && c.act.deload), text: c.text }; };
      out.E6 = offer(['bench', 'backSquat', 'bbRow'], down);
      out.E7 = [offer(['bench', 'backSquat'], down), offer(['bench', 'backSquat', 'bbRow'], flat)];
      // F. Trends.
      const up = [100, 102.5, 105, 107.5, 110, 112.5, 115, 117.5].map(w => [w, [10, 10, 10]]);
      let s = st(put(lift('bench', up)), 'bench');
      out.F1 = s.trend;
      s = st(put(lift('bench', up.slice(0, 2))), 'bench');
      out.F2 = s.trend;
      s = st(put(lift('bench', up.slice().reverse())), 'bench');
      out.F3 = s.trend;
      // A heavy day and a light day in one line, each at its own level (2.97): both going down is down, and so is one going
      // down with the other holding, slower; a light day that is only lighter than the heavy one changes nothing.
      const heavy = [120, 117.5, 115, 112.5, 110, 107.5].map((w, i) => ses('h' + i, wk(6, i), [['bench', w, [5, 5, 5], [4, 6]]]));
      const light = [80, 80, 80, 80, 80, 80].map((w, i) => ses('l' + i, (() => { const d = new Date(Date.UTC(2026, 10, 3) - 7 * 86400000 * (5 - i)); return d.toISOString().slice(0, 10); })(), [['bench', w, [12, 12, 12], [10, 12]]]));
      // The ranges in use are the ones the active routine plans the lift in (a heavy day and a light day).
      const hl = S => {
        const item = (uid, lo, hi) => ({ uid, exId: 'bench', sets: 3, repMin: lo, repMax: hi, rir: 1, rest: 150 });
        S.routines = [{ id: 'rHL', name: 'Heavy and light', days: [{ id: 'dH', name: 'Heavy', items: [item('iH', 4, 6)] }, { id: 'dL', name: 'Light', items: [item('iL', 10, 12)] }] }];
        S.activeRoutineId = 'rHL';
      };
      s = st(put([...heavy, ...light], hl), 'bench');
      out.F4 = s.trend;
      const lightDown = [80, 78, 76, 74, 72, 70].map((w, i) => ses('m' + i, (() => { const d = new Date(Date.UTC(2026, 10, 3) - 7 * 86400000 * (5 - i)); return d.toISOString().slice(0, 10); })(), [['bench', w, [12, 12, 12], [10, 12]]]));
      s = st(put([...heavy, ...lightDown], hl), 'bench');
      out.F4c = s.trend;
      const steady = [...[120, 120, 120, 120, 120, 120].map((w, i) => ses('n' + i, wk(6, i), [['bench', w, [5, 5, 5], [4, 6]]])), ...light];
      out.F4s = st(put(steady, hl), 'bench').trend;
      // A break of more than four weeks: the strong sessions before it are not drawn into the trend after it.
      const before = [130, 130, 130, 130].map((w, i) => ses('p' + i, `2026-07-0${1 + i * 2}`, [['bench', w, [10, 10, 10]]]));
      const after = [110, 110, 112.5, 112.5].map((w, i) => ses('q' + i, wk(4, i), [['bench', w, [10, 10, 10]]]));
      s = st(put([...before, ...after]), 'bench');
      out.F5 = s.trend;
      // High-rep work has a trend too.
      s = st(put(lift('legExt', [40, 42.5, 45, 47.5, 50, 52.5, 55].map(w => [w, [18, 18, 18], [15, 20]]), [15, 20])), 'legExt');
      out.F6 = s.trend;
      // G. Weekly hard sets: a working set at RIR 4 or less counts 1 for the main muscle, half for each helper.
      const wkStart = '2026-11-02';
      const g = rir => [ses('g1', '2026-11-03', [['bench', 100, [10, 10, 10], [8, 12], { rir }]])];
      let I = put(g(2));
      const ex = L.EX('bench');
      out.G1 = { main: (I.weekSets[wkStart] || {})[ex.primary], helpers: ex.secondary.map(m => (I.weekSets[wkStart] || {})[m]) };
      I = put(g(5));
      out.G2 = { main: (I.weekSets[wkStart] || {})[ex.primary] || 0 };
      I = put(g(5), S => { S.settings.rirHalf = true; });
      out.G3b = {};
      for (const rir of [4, null]) out.G3b[rir] = (put(g(rir)).weekSets[wkStart] || {})[ex.primary];
      I = put(g(5), S => { S.settings.rirHalf = true; });
      out.G3 = { main: (I.weekSets[wkStart] || {})[ex.primary] || 0 };
      I = put([{ ...ses('g2', '2026-11-03', [['bench', 100, [10, 10, 10], [8, 12], { rir: 2 }]]) }], S => {
        const b = S.sessions[0].ex[0];
        b.sets.push({ w: 60, r: 10, rir: null, warm: true, drop: false });
        b.sets.push({ w: 100, r: 0, rir: null, warm: false, drop: false });
      });
      out.G4 = { main: (I.weekSets[wkStart] || {})[ex.primary] };
      // H. Bodyweight lifts are read at the latest weigh-in on or before the session, and give no estimate without one.
      put([], S => { S.bodyweights = [{ id: 'w1', date: '2026-10-01', kg: 80, demo: false }, { id: 'w2', date: '2026-10-20', kg: 90, demo: false }]; });
      out.H1 = { oct10: L.bwAt('2026-10-10'), oct25: L.bwAt('2026-10-25'), sep: L.bwAt('2026-09-20') };
      s = st(put(lift('pullup', [[0, [8, 8, 8]], [0, [9, 9, 9]], [0, [10, 10, 10]], [0, [10, 10, 10]]])), 'pullup');
      out.H2 = { best: L.allTimeBests('pullup')?.est ?? null };
      // I. The coach: a first line with no sessions, and missed weeks said first.
      put([]);
      out.I1 = L.coach().text;
      // Trained the four weeks from Sep 14, then every other week in the four weeks before this one (Oct 5 to Nov 1).
      put(['2026-09-15', '2026-09-22', '2026-09-29', '2026-10-06', '2026-10-20', '2026-11-03'].map((d, i) => ses('i' + i, d, [['bench', 100, [10, 10, 10]]])));
      out.I2 = L.coach().text;
      // 3.0's coach says a headline and one sentence; the count of the weeks missed is the reason behind them (`why`).
      out.I2why = L.coach().why || '';
      // Trained once in them, then three weeks off and back this week: a break, judged from the return.
      put(['2026-09-15', '2026-09-22', '2026-09-29', '2026-10-06', '2026-11-03'].map((d, i) => ses('i' + i, d, [['bench', 100, [10, 10, 10]]])));
      out.I2b = L.coach().text;
      out.I2bWhy = L.coach().why || '';
      put(lift('bench', flat.slice(0, 4).map(([w], i) => [w + 2.5 * i, [10, 10, 10]])));
      out.I3 = L.coach().text;
      out.I3why = L.coach().why || '';
      return out;
    });
    if (run('E')) {
      ok(r.E1 === 'flat', 'E. No gain: the same sets for ten weeks', r.E1);
      ok(r.E2 === 'up', 'E. reps rising at the same load are up', r.E2);
      ok(r.E3 === 'up', 'E. adding load and dropping reps, then building them (double progression), is up', r.E3);
      ok(r.E4.join() === 'early,early,unclear', 'E. three sessions and five are too few for a word, and eight weeks too short a time to say "No gain"', r.E4);
      ok(r.E5 == null, 'E. a lift that loads a flagged injury is given no word (the app holds its load)', r.E5);
      ok(r.E6.k === 'lifts' && r.E6.act && /^Check sleep and food first\. .+ are down over 8 weeks\. A deload is an option\.$/.test(r.E6.text), 'E. three main lifts going down together: sleep and food first, and a lighter week as an option', r.E6);
      ok(r.E7.every(x => x.k !== 'lifts' && !x.act), 'E. not for two, nor for three that hold still', r.E7);
    }
    if (run('F')) {
      ok(r.F1.word === 'up' && Math.abs(r.F1.week - 2.3) < 0.1, 'F. up: 2.5 kg a week on 100 to 117.5 kg, about 2.3% a week', r.F1);
      ok(r.F2.word === 'early', 'F. too early to tell from 2 sessions', r.F2);
      ok(r.F3.word === 'down' && Math.abs(r.F3.week + 2.3) < 0.1, 'F. down: the same eight weeks the other way', r.F3);
      ok(r.F4s.word !== 'down' && Math.abs(r.F4s.week) < 1e-6, 'F. a heavy day and a light day that both hold: no change, though the light one is lighter', r.F4s);
      ok(r.F4c.word === 'down' && r.F4.week < 0 && r.F4.week > r.F4c.week, 'F. going down on both days is down, and faster than on the heavy day alone', { both: r.F4c, heavy: r.F4 });
      ok(r.F5.word === 'early' && r.F5.n === 4, 'F. stronger sessions before a break of more than four weeks are not drawn into the trend after it', r.F5);
      ok(r.F6.word === 'up', 'F. sets of 18 reps have a trend', r.F6);
    }
    if (run('G')) {
      ok(r.G1.main === 3 && r.G1.helpers.every(x => x === 1.5), 'G. three sets at RIR 2: 3 hard sets for the main muscle, 1.5 for each helper', r.G1);
      ok(r.G2.main === 0, 'G. sets at RIR 5 are not hard sets (Count RIR 5 as Half a Set off)', r.G2);
      ok(r.G3.main === 1.5, 'G. with Count RIR 5 as Half a Set on, three of them count 1.5', r.G3);
      ok(r.G3b[4] === 3 && r.G3b.null === 3, 'G. three sets rated 4, or not rated at all, are 3 hard sets', r.G3b);
      ok(r.G4.main === 3, 'G. a warm-up and a missed set (0 reps) add nothing', r.G4);
    }
    if (run('H')) {
      ok(r.H1.oct10 === 80 && r.H1.oct25 === 90, 'H. a bodyweight lift is read at the latest weigh-in on or before its day', r.H1);
      ok(r.H2.best == null, 'H. with no weigh-in a bodyweight lift has no estimate (NEW-72)', r.H2);
    }
    if (run('I')) {
      ok(/^Log your first workout\./.test(r.I1), 'I. with no sessions the coach asks for a first session', r.I1);
      ok(/^Get a workout in every week\./.test(r.I2) && /^\d of the last \d weeks had none\./.test(r.I2why), 'I. two or more of the last 4 weeks missed are said first', [r.I2, r.I2why]);
      ok(!/Get a workout in every week/.test(r.I2b) && !/of the last \d weeks had none/.test(r.I2bWhy), 'I. (control) back this week after three weeks off: nothing is said of the weeks away', [r.I2b, r.I2bWhy]);
      ok(!/Get a workout in every week/.test(r.I3) && !/of the last \d weeks had none/.test(r.I3why), 'I. (control) training every week says nothing about missed weeks', [r.I3, r.I3why]);
    }
    ok(!D.errors.length, 'E to I. no page errors', D.errors);
    await D.browser.close();
  }
  console.log(fails.length ? `\n${fails.length} FAIL` : '\nALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
