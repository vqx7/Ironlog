// Days as they really go (a feature suite, 2.97; items 41, 48, 49 and 61). Each answer below is worked out here from what
// happened, never read from the app.
//   1  A workout that isn't the usual one (item 41): cut short after two sets, one heavy single, two hard sets by plan, one
//      set beside a run, light technique sets. All of it counts toward the week, the weight lifted and History; none of it
//      changes what the full workout before it earned, on any lift, nor is it called a bad day.
//   2  A bad month (item 48): ten weeks up, then four of worse sleep and fewer reps, then back. The loads asked come down no
//      further than the reps say, are back within a month, and the screens say what is so.
//   3  Two workouts in one day (item 49): the evening asks the morning's weight again, never a step; each counts as a
//      workout; a tired evening doesn't take back what the morning earned.
//   4  Several PRs in one workout (item 61): each named once, for the set that made it, the same on the recap, "Records"
//      and Stats; a set that only repeats an earlier one is none.
// REALDAYS_ONLY=1,3 runs some.
const { open } = require('./h');

const fails = [];
const ok = (c, m, x) => {
  console.log(c ? 'ok  ' : 'FAIL', m, c || x === undefined ? '' : JSON.stringify(x).slice(0, 1800));
  if (!c) fails.push(m);
};
const file = process.argv[2] || 'index.html';
const ONLY = process.env.REALDAYS_ONLY ? process.env.REALDAYS_ONLY.split(',') : null;
const run = n => !ONLY || ONLY.includes(String(n));
const T = '2026-12-18';
const LB = 0.45359237;
const day = (n, from = T) => {
  const d = new Date(from + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const wait = ms => new Promise(r => setTimeout(r, ms));
/** What the app says of a log: each lift's next target, the week, the streak and History's lines. */
const read = (P, ids) =>
  P.page.evaluate(ids => {
    const L = window.__ironlog,
      lb = w => (w == null ? null : Math.round((w / 0.45359237) * 10) / 10);
    const R = L.state.routines[0];
    const item = id => R.days.flatMap(d => d.items).find(i => i.exId === id);
    const next = Object.fromEntries(
      ids.map(id => {
        const q = L.suggest(id, item(id), {});
        return [id, { w: lb(q.w), target: q.target, text: q.text, why: (q.why || {}).k, same: !!q.same }];
      })
    );
    const ws = L.sortedSessions();
    return {
      next,
      streak: L.weekStreak(),
      n: ws.length,
      lifted: Math.round(
        ws
          .flatMap(s => s.ex.flatMap(e => e.sets.map(q => L.tonnage(L.EX(e.exId), q, s.date))))
          .reduce((a, x) => a + x, 0) / 0.45359237
      )
    };
  }, ids);
/* What each lift's own page says of it (3.0: the page replaced Stats' line for a lift, which began with the trend's
   word). `words` is how far it has come, which starts "Up" where the lift is going up and never says a fall; `said`
   is that with what is behind its i and the card of what is next, where "Down over N weeks" is said. */
const told = (P, ids) =>
  P.page.evaluate(
    ids => ({
      words: Object.fromEntries(ids.map(id => [id, window.__t.lift(id).came])),
      said: Object.fromEntries(ids.map(id => [id, window.__t.lift(id).said]))
    }),
    ids
  );

(async () => {
  const P = await open(file, { clock: `${T}T18:00:00`, w: 390, h: 844 });
  const { page } = P;
  const PLAN = [
    ['Push', { bench: 185, ohp: 95, pressdown: 60 }],
    ['Pull', { bbRow: 155, latPulldown: 130, dbCurl: 30 }],
    ['Legs', { backSquat: 225, rdl: 185, legExt: 120 }]
  ];
  const IDS = PLAN.flatMap(([, l]) => Object.keys(l));
  /** A workout: [lift, sets of [lb, reps] or a load and its reps in every set, more]. */
  const workout = (date, di, ex, more = {}) => ({
    id: 'w' + date + (more.id || ''),
    date,
    dayIdx: di == null ? null : di * 2,
    dayId: di == null ? null : 'd' + di,
    dayName: di == null ? 'Freestyle' : PLAN[di][0],
    routineId: di == null ? null : 'R',
    notes: '',
    durMin: 50,
    ...more,
    ex: ex.map(([exId, sets, m]) => ({
      exId,
      rr: [8, 12],
      ps: 3,
      sets: sets.map(([w, r]) => ({ w: w * LB, r, rir: null, u: 'lb' })),
      ...m
    }))
  });
  const put = (sessions, o = {}) =>
    page.evaluate(
      q => {
        const L = window.__ironlog,
          s = L.normalize(null);
        Object.assign(s.settings, { onboarded: true, unit: 'lb', rirMode: 'off', timerMode: 'off' });
        s.routines = [
          {
            id: 'R',
            name: 'My Split',
            schedule: 'cycle',
            days: q.PLAN.flatMap(([name, lifts], i) => [
              {
                id: 'd' + i,
                name,
                rest: false,
                items: Object.keys(lifts)
                  .filter(x => !q.only || x === q.only)
                  .map(exId => ({ uid: i + exId, exId, sets: q.sets, repMin: 8, repMax: 12, rir: 1, rest: 120 }))
              },
              ...[0, 1].slice(0, i < 2 ? 1 : 2).map(k => ({ id: `z${i}${k}`, name: 'Rest', rest: true, items: [] }))
            ])
          }
        ];
        s.activeRoutineId = 'R';
        s.sessions = q.sessions;
        s.cardio = q.cardio || [];
        L.state = L.normalize(s);
        L.saveNow();
        L.ui.modal = null;
        L.ui.tab = 'today';
        L.invalidate();
        L.render();
      },
      { sessions, PLAN, sets: 3, ...o }
    );
  const say = f => page.evaluate(f);
  const three = (w, rs) => rs.map(r => [w, r]);
  // Six weeks, three workouts a week, every lift at 10, 10, 9 but the last workout of each, which earned a step.
  const steady = () => {
    const out = [];
    for (let k = 17; k >= 0; k--) {
      const di = (17 - k) % 3;
      const last = k < 3;
      out.push(
        workout(
          day(-3 - Math.round(k * 2.33)),
          di,
          Object.entries(PLAN[di][1]).map(([id, w]) => [id, three(w, last ? [12, 12, 12] : [10, 10, 9])])
        )
      );
    }
    return out;
  };

  if (run(1)) {
    const base = steady();
    await put(base);
    const was = await read(P, IDS);
    const D = day(-1);
    const cases = [
      ['cut short after two sets of the bench press', workout(D, 0, [['bench', three(195, [10, 9])]]), 'bench', 3705],
      ['one heavy single, 225', workout(D, null, [['bench', [[225, 1]]]], { free: true }), 'bench', 225],
      ['one set of curls beside a run', workout(D, null, [['dbCurl', [[30, 12]]]], { free: true }), 'dbCurl', 720],
      [
        'three light sets for technique, 95 x 5',
        workout(D, null, [['backSquat', three(95, [5, 5, 5])]], { free: true }),
        'backSquat',
        1425
      ]
    ];
    for (const [what, w, id, lbs] of cases) {
      await put(
        [...base, w],
        what.includes('run')
          ? { cardio: [{ id: 'c1', date: D, kind: 'Run', min: 30, hr: null, when: '', note: '', demo: false }] }
          : {}
      );
      const now = await read(P, IDS);
      const others = IDS.filter(x => x !== id && JSON.stringify(now.next[x]) !== JSON.stringify(was.next[x]));
      ok(
        !others.length,
        `1. ${what}: the other lifts' targets stay`,
        others.map(x => [was.next[x], now.next[x]])
      );
      ok(now.next[id].w >= was.next[id].w - 0.1, `1. ${what}: the next load is what the last full workout earned`, [
        was.next[id],
        now.next[id]
      ]);
      ok(
        now.n === was.n + 1 && now.lifted - was.lifted === lbs && now.streak >= was.streak,
        `1. ${what}: a workout in the week, ${lbs} lb lifted`,
        { was: [was.n, was.lifted, was.streak], now: [now.n, now.lifted, now.streak] }
      );
    }
  }
  if (run(1)) {
    // Two hard sets by plan are a full workout: 185 x 12, 12 earns the step.
    const two = [9, 6, 2].map((ago, k) =>
      workout(day(-ago), 0, [['bench', three(185, k === 2 ? [12, 12] : [11, 10]), { ps: 2 }]])
    );
    await put(two, { sets: 2, only: 'bench' });
    const q = (await read(P, ['bench'])).next.bench;
    ok(
      q.w === 195 && !/fewer sets/.test(q.text),
      '1. two hard sets by plan: a full workout, and 12 in both brings 195',
      q
    );
  }
  if (run(2)) {
    // What a set can do, from a published table of reps at a share of the most for one, never the app's formula.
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
      [0.7, 11],
      [0.67, 12],
      [0.65, 15],
      [0.6, 20],
      [0.5, 30]
    ];
    const repsAt = share => {
      if (share > 1) return 0;
      for (let i = 1; i < TABLE.length; i++)
        if (share >= TABLE[i][0]) {
          const [a, x] = TABLE[i - 1],
            [b, y] = TABLE[i];
          return x + ((a - share) / (a - b)) * (y - x);
        }
      return 30;
    };
    const MAX = {
      bench: 245,
      ohp: 125,
      pressdown: 85,
      bbRow: 205,
      latPulldown: 175,
      dbCurl: 42,
      backSquat: 305,
      rdl: 250,
      legExt: 165
    };
    // Strength by workout of a lift (one a week): ten weeks up 0.4% each, four 8% down as a bad month goes, then two weeks back to where it was.
    const strength = k =>
      k < 10
        ? 1 + 0.004 * k
        : k < 14
          ? 1.036 * [0.97, 0.94, 0.92, 0.92][k - 10]
          : k < 16
            ? 1.036 * [0.96, 1][k - 14]
            : 1.036 + 0.003 * (k - 16);
    const FROM = '2026-07-06';
    const log = [];
    const seen = Object.fromEntries(IDS.map(id => [id, []]));
    for (let k = 0; k < 24; k++) {
      for (const di of [0, 1, 2]) {
        const date = day(k * 7 + di * 2, FROM);
        await put(log);
        const asked = await page.evaluate(
          ([di, date]) => {
            const L = window.__ironlog;
            return L.state.routines[0].days[di * 2].items.map(i => {
              const q = L.suggest(i.exId, i, { before: date });
              const lb = w => (w == null ? null : w / 0.45359237);
              return { id: i.exId, w: lb(q.w) };
            });
          },
          [di, date]
        );
        log.push(
          workout(
            date,
            di,
            asked.map(a => {
              const w = a.w != null && log.length > 2 ? a.w : PLAN[di][1][a.id];
              const can = repsAt(w / (MAX[a.id] * strength(k))) - 1;
              const rs = [0, 0.7, 1.4].map(t => Math.max(0, Math.min(12, Math.floor(can - t + 0.3))));
              seen[a.id].push({ k, w: Math.round(w * 10) / 10, rs });
              return [a.id, three(w, rs)];
            }),
            { id: di + '-' + k }
          )
        );
      }
    }
    const line = id => `${id} ${seen[id].map(x => `${x.w}x${x.rs.join('/')}`).join('  ')}`;
    // The most a load comes down for reps 8% short: one step of its rack, or 8% with a tenth of it for the rounding.
    const STEP = {
      bench: 10,
      ohp: 5,
      pressdown: 5,
      bbRow: 10,
      latPulldown: 10,
      dbCurl: 5,
      backSquat: 10,
      rdl: 10,
      legExt: 10
    };
    const before = id => seen[id][9].w;
    const deep = IDS.filter(id => seen[id].slice(10).some(x => x.w < before(id) - STEP[id] - 0.1));
    ok(!deep.length, '2. four weeks 8% weaker: no lift comes down by more than one step', deep.map(line));
    const low = IDS.filter(id => seen[id].slice(18).some(x => x.w < before(id) - 0.1 && x.rs.every(r => r >= 12)));
    ok(
      !low.length,
      '2. and a month after it, none is held under the weight from before it once every set is at the top',
      low.map(line)
    );
    const zero = IDS.filter(id => seen[id].slice(10).some(x => x.rs[0] < 5));
    ok(
      !zero.length,
      '2. nothing asked in the bad month gives under two thirds of the bottom of the range',
      zero.map(line)
    );
    // What the screens say with the bad month just over, and two months after it: the log moved to end the day before today.
    const until = async k => {
      const cut = log.slice(0, (k + 1) * 3);
      const off = Math.round((Date.parse(day(-1)) - Date.parse(cut[cut.length - 1].date)) / 864e5);
      await put(cut.map(x => ({ ...x, date: day(off, x.date) })));
      const r = await told(P, IDS);
      return {
        words: r.words,
        said: r.said,
        today: await say(() => document.querySelector('#view').innerText.replace(/\s+/g, ' ')),
        coach: await say(() => window.__ironlog.coach().text)
      };
    };
    const mid = await until(13),
      end = await until(23);
    ok(!IDS.some(id => /^Up/.test(mid.words[id])), '2. at the end of the bad month no lift reads "Up"', mid.words);
    ok(!IDS.some(id => /\bDown over \d+ weeks/.test(end.said[id])), '2. two months later none reads "Down"', end.said);
  }
  if (run(3)) {
    const base = steady();
    // What the last Push earned: 195 lb on the bench press. Done this morning, 12 in every set.
    const push = (id, rs) =>
      workout(
        T,
        0,
        [
          ['bench', three(195, rs)],
          ['ohp', three(100, rs)],
          ['pressdown', three(65, rs)]
        ],
        { id, durMin: 40 }
      );
    const next = d =>
      page.evaluate(d => {
        const L = window.__ironlog,
          q = L.suggest('bench', L.state.routines[0].days[0].items[0], { before: d });
        return { w: Math.round(q.w / 0.45359237), text: q.text };
      }, d);
    const was = await (async () => {
      await put(base);
      return read(P, IDS);
    })();
    await put([...base, push('am', [12, 12, 12])]);
    const am = await read(P, IDS);
    await page.evaluate(() => window.__ironlog.ACT.startSession({ dataset: { day: '0' } }));
    await wait(200);
    const pm = await say(() => ({
      w: +document.querySelector('#view input[data-f="w"][data-b="0"][data-s="0"]').placeholder,
      hint: document.querySelector('#strip-0').innerText
    }));
    ok(
      pm.w === 195 && /Earlier today/.test(pm.hint),
      "3. the same workout again that evening: the morning's 195 lb, not a step on",
      pm
    );
    ok((await next(day(2))).w === 205, '3. and with no evening workout the next one is 205', await next(day(2)));
    await put([...base, push('am', [12, 12, 12]), push('pm', [9, 8, 7])]);
    const both = await read(P, IDS),
      then = await next(day(2));
    ok(then.w === 205, "3. a tired evening, 9, 8, 7, doesn't take back the step the morning earned", then);
    ok(both.n === was.n + 2 && am.n === was.n + 1 && both.streak >= was.streak, '3. each is a workout of its own', [
      was.n,
      am.n,
      both.n
    ]);
  }
  if (run(4)) {
    // Best before: 185 x 8 (a max of about 230 by Brzycki, 185 x 36 / 29) and 205 x 3 (217), the heaviest.
    const base = [21, 14, 7].map((ago, k) =>
      workout(day(-ago), 0, [
        ['bench', k === 1 ? [[205, 3], ...three(185, [8, 8, 7, 7])] : three(185, [8, 8, 7, 7, 7])]
      ])
    );
    for (const [what, sets, told, named, quiet] of [
      // 195 x 8 is a max of 242. 215 x 2 and x 3 (221, 228) are heavier than ever and not stronger.
      [
        'up to heavier, weaker sets',
        [
          [185, 8],
          [195, 8],
          [195, 8],
          [215, 2],
          [215, 3]
        ],
        ['', 'best estimate', '', '', ''],
        // 3.0's recap says the estimate, then the set that made it on a line of its own, then every set of the lift (tests/complete.js, "at two weights the set that made the estimate is named before the list"); 2.98 had a comma between the first two.
        /Best Estimate 242\slb\s195×8/,
        /215×3/
      ],
      // 225 x 3 is a max of 238; 185 x 10, lighter, one of 247.
      [
        'the heaviest first, then more reps than ever',
        [
          [225, 3],
          [185, 10],
          [185, 10],
          [185, 9],
          [185, 8]
        ],
        ['weight pr', 'best estimate', '', '', ''],
        /Weight PR, 225×3/,
        null
      ]
    ]) {
      await put(base, { sets: sets.length, only: 'bench' });
      await page.click('#view [data-act="startSession"]');
      await wait(200);
      const said = [];
      for (const [k, [w, r]] of sets.entries()) {
        for (const [f, v] of [
          ['w', w],
          ['r', r]
        ])
          await page.fill(`#view input[data-f="${f}"][data-b="0"][data-s="${k}"]`, String(v));
        await page.evaluate(() => {
          const e = document.getElementById('toast');
          if (e) e.innerText = '';
        });
        await page.click(`#view [data-act="sDone"][data-b="0"][data-s="${k}"]`);
        await wait(250);
        const t = await say(() => (document.getElementById('toast') || {}).innerText || '');
        said.push((/best estimate|weight pr|rep pr/i.exec(t) || [''])[0].toLowerCase());
      }
      // "Complete Workout": with every set done it saves and the recap follows; its one sheet opens only where sets are left.
      await page.click('[data-act="finish"]');
      await wait(150);
      if (await say(() => (window.__ironlog.ui.modal || {}).kind === 'finish')) await page.click('#modal [data-act="finSave"]');
      await page.waitForFunction(() => (window.__ironlog.ui.modal || {}).kind === 'recap');
      const recap = await say(() => ({
        pr: (document.getElementById('recapPR') || {}).innerText || '',
        all: (document.getElementById('modal') || {}).innerText || ''
      }));
      await page.evaluate(() => {
        const L = window.__ironlog;
        L.ACT.mClose();
        L.ui.tab = 'dash';
        L.render();
      });
      const list = await say(
        () => window.__ironlog.IDX().prs.filter(p => p.exId === 'bench' && p.date === '2026-12-18').length
      );
      ok(
        JSON.stringify(said) === JSON.stringify(told),
        `4. ${what}: a PR is said as its set is checked off, and not again for the same`,
        said
      );
      ok(
        named.test(recap.pr) && (!quiet || (/Heaviest yet/i.test(recap.all) && quiet.test(recap.all))) && list === 1,
        `4. ${what}: the recap and the list name the workout's one PR${quiet ? ', and the heaviest set beside it' : ''}`,
        { recap, list }
      );
    }
  }
  await P.ctx.close();
  await P.browser.close();
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => {
  console.log('FAIL crash', e.stack);
  process.exit(1);
});
