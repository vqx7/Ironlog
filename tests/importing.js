// A log brought in from elsewhere (2.97, items 8 and 60). The rule: weigh-ins come in with it, one a day, never over one
// the lifter has; a workout that matches a day of the routine in use, by its name or its lifts, joins that day unless the
// lifter says otherwise; a log brought in reads on every screen as the same log written here; and one Undo takes it all back.
const { open, everyScreen: tabsAndTargets, screensApart } = require('./h');

const fails = [];
const ok = (c, m, x) => {
  console.log(c ? 'ok  ' : 'FAIL', m, c || x === undefined ? '' : JSON.stringify(x).slice(0, 1500));
  if (!c) fails.push(m);
};
const file = process.argv[2] || 'index.html';
const T = '2026-12-18';
const wait = ms => new Promise(r => setTimeout(r, ms));
/** A repeatable stream of numbers from 0 to 1. */
const stream = seed => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
};
const day = n => {
  const d = new Date(T + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const near = (a, b) => a != null && Math.abs(a - b) < 0.006;
const LB = 0.45359237;
/** A day of a routine: its name and lifts, three sets of 8 to 12 each. */
const dayOf = (id, name, lifts) => ({
  id,
  name,
  rest: !lifts.length,
  items: lifts.map(exId => ({ uid: `${id}-${exId}`, exId, sets: 3, repMin: 8, repMax: 12, rir: 1, rest: 120 }))
});
const PUSH = ['bench', 'ohp', 'pressdown'],
  PULL = ['bbRow', 'latPulldown', 'dbCurl'],
  LEGS = ['backSquat', 'rdl', 'legExt'];
const CYCLE = {
  id: 'R',
  name: 'My Split',
  schedule: 'cycle',
  days: [dayOf('a', 'Push', PUSH), dayOf('b', 'Pull', PULL), dayOf('c', 'Legs', LEGS), dayOf('z', 'Rest', [])]
};
/** A workout as the app saves it: three sets of 8 of each lift, in lb. */
const done = (id, date, i, R, lifts, w = 100) => ({
  id,
  date,
  dayIdx: i,
  dayId: R.days[i].id,
  dayName: R.days[i].name,
  routineId: R.id,
  notes: '',
  ex: (lifts || R.days[i].items.map(x => x.exId)).map(exId => ({
    exId,
    rr: [8, 12],
    sets: [1, 2, 3].map(() => ({ w: w * LB, r: 8, rir: null, u: 'lb' }))
  }))
});

(async () => {
  const P = await open(file, { clock: `${T}T10:00:00` });
  const { page, errors } = P;
  const ev = (f, a) => page.evaluate(f, a);
  const part = async (name, f) => {
    try {
      await f();
    } catch (e) {
      ok(false, `${name} ran to its end`, e.message);
    }
  };
  /** Puts a log on the phone: a routine (or Freestyle), its workouts, and weigh-ins. */
  const load = (o = {}) =>
    ev(q => {
      const L = window.__ironlog;
      const s = L.normalize(null);
      Object.assign(s.settings, { onboarded: true, unit: q.unit || 'lb', ...(q.free ? { todayStart: 'free' } : {}) });
      if (q.R) {
        s.routines = [q.R];
        s.activeRoutineId = q.R.id;
      }
      s.sessions = q.sessions || [];
      s.bodyweights = (q.bw || []).map(([date, kg, demo], i) => ({ id: `b${i}`, date, kg, demo: !!demo }));
      L.state = L.normalize(s);
      L.saveNow();
      L.ui.modal = null;
      L.invalidate();
      L.ui.tab = 'history';
      L.render();
    }, o);
  /** Pastes a text into Import Workouts and reads it: what the check screen says, or the error said. */
  const read = async text => {
    await ev(() => window.__ironlog.ACT.impOpen());
    await page.fill('#impText', text);
    await page.click('[data-act="impRead"]');
    await wait(120);
    return ev(() => {
      const m = window.__ironlog.ui.modal || {};
      const q = s => [...document.querySelectorAll(`#modal ${s}`)].map(x => x.textContent.replace(/\s+/g, ' ').trim());
      return {
        step: m.res && m.res.needMap ? 'columns' : m.step,
        said: q('.sheet-scroll').join(' '),
        weighIns: q('#impWeighIns')[0] || '',
        days: q('#impDays')[0] || '',
        go: q('[data-act="impGo"]')[0] || '',
        off: !!document.querySelector('#modal [data-act="impGo"]')?.disabled,
        unit: m.unit,
        known: m.unitKnown,
        lost: q('details li').join('; '),
        tiles: q('.kpi')
      };
    });
  };
  const go = async () => {
    await page.click('[data-act="impGo"]');
    await wait(150);
    return ev(() => document.getElementById('toast').innerText.replace(/\s+/g, ' '));
  };
  const bws = () =>
    ev(() => window.__ironlog.state.bodyweights.map(b => [b.date, Math.round(b.kg * 100) / 100]).sort());
  const undo = async () => {
    await ev(() =>
      window.__ironlog.ACT.undoLast
        ? window.__ironlog.ACT.undoLast()
        : document.querySelector('#toast [data-act]').click()
    );
    await wait(150);
  };

  await part('1', async () => {
    // A scale's list, newest first, two weigh-ins on one day: the day's last is kept.
    await load({ R: CYCLE });
    let r = await read(
      'Date,Weight (lb),Fat mass (lb)\n2026-12-10 21:00:00,184.2,30\n2026-12-10 07:10:00,182.4,30\n2026-12-03 07:00:00,183,30'
    );
    ok(
      r.weighIns === '2 weigh-ins: Dec 3 at 183 lb to Dec 10 at 184.2 lb.' && r.go === 'Import 2 Weigh-Ins' && r.known,
      "1. a scale's dates and weights are read as weigh-ins, one a day, the day's last",
      r
    );
    let said = await go();
    let b = await bws();
    ok(
      b.length === 2 && near(b[0][1], 183 * LB) && near(b[1][1], 184.2 * LB) && /Imported 2 weigh-ins/.test(said),
      '1. ... and saved',
      { b, said }
    );
    const where = await ev(() => ({ tab: window.__ironlog.ui.tab, chart: !!document.getElementById('chBW') }));
    ok(where.tab === 'dash' && where.chart, '1. ... Stats opens, with the bodyweight chart', where);

    // The same file again adds nothing.
    r = await read('Date,Weight (lb)\n2026-12-10,150\n2026-12-03,183');
    ok(
      r.off && /2 weigh-ins skipped: your log has one on those days\./.test(r.said) && !r.weighIns,
      '1. a day with a weigh-in keeps the one it has',
      r
    );
    await ev(() => window.__ironlog.ACT.mClose());

    // The unit: from the column's name, a cell, a column of units, or asked.
    for (const [text, kg, known, what] of [
      ['"date","weight_kg","fat_percent"\n"10 Dec 2026, 07:00","82.5",""', 82.5, true, 'weight_kg'],
      ['Date,Weight\n2026-12-10,82.5 kg', 82.5, true, 'a unit in the cell'],
      ['Date,Weight,Unit\n2026-12-10,82.5,kg', 82.5, true, 'a column of units'],
      ['Date;Weight\n10/12/2026;82,5\n28/11/2026;83,1', 82.5 * LB, false, 'no unit, a comma for the point, days first'],
      ['Date\tBodyweight\n2026-12-10\t182.4', 182.4 * LB, false, 'a pasted Bodyweight column, no unit']
    ]) {
      await load({ R: CYCLE });
      r = await read(text);
      if (r.step === 'preview') await go();
      b = await bws();
      const got = (b.find(x => x[0] === '2026-12-10') || [])[1];
      ok(near(got, kg) && r.known === known, `1. read: ${what}`, { got, kg, r });
    }
    // Changing the unit reads them again; one no scale shows is said, not saved.
    await load({ R: CYCLE });
    await read('Date,Weight\n2026-12-10,82.5\n2026-12-11,1800\n2027-02-01,83');
    await page.click('#modal [data-act="impUnit"][data-v="kg"]');
    await wait(100);
    const kgs = await ev(() => document.querySelector('#modal .sheet-scroll').textContent.replace(/\s+/g, ' '));
    ok(
      /1 weigh-in: Dec 10 at 181\.9\slb\./.test(kgs) &&
        /2 weigh-ins left out: the weight or the date can't be right/.test(kgs),
      '1. the unit picked reads them again, and one no scale shows or in the future is left out, and said',
      kgs
    );
    await go();
    b = await bws();
    ok(b.length === 1 && near(b[0][1], 82.5), '1. ... and only the right one is saved', b);

    // Beside the sets of a workout sheet, whatever the order of its columns, "Body Weight" is never the lift's load.
    await load({ R: CYCLE });
    r = await read(
      'Date,Body Weight,Exercise,Weight,Reps\n2026-12-10,182,Bench Press,185,8\n2026-12-10,182,Bench Press,185,7\n2026-12-12,181,,,\n2026-12-12,,Barbell Row,135,10'
    );
    await go();
    const both = await ev(() => ({
      s: window.__ironlog.state.sessions.map(x => [
        x.date,
        x.ex.map(e => [e.exId, e.sets.map(q => [Math.round(q.w / 0.45359237), q.r])])
      ]),
      b: window.__ironlog.state.bodyweights.map(x => [x.date, Math.round(x.kg / 0.45359237)])
    }));
    ok(
      JSON.stringify(both) ===
        '{"s":[["2026-12-10",[["bench",[[185,8],[185,7]]]]],["2026-12-12",[["bbRow",[[135,10]]]]]],"b":[["2026-12-10",182],["2026-12-12",181]]}',
      '1. a Body Weight column beside the sets gives the weigh-ins, and the lifts keep their loads',
      { both, r }
    );
    // A sheet of one lift's weights is not a list of weigh-ins: the columns are asked, and Bodyweight can be one.
    r = await read('Date,Bench Press Weight,Bench Reps\n2026-12-10,185,8');
    ok(r.step === 'columns', "1. a sheet of a lift's weights asks which column is which", r);
    await load({ R: CYCLE });
    r = await read('Date,Morning Weight\n2026-12-10,182.4');
    const cols = await ev(() => [...document.querySelectorAll('#modal select[data-mapf]')].map(s => s.dataset.mapf));
    if (cols.includes('bw')) {
      await page.selectOption('#modal select[data-mapf="bw"]', '1');
      await page.click('[data-act="impMapDone"]');
      await wait(120);
      await go();
    }
    b = await bws();
    ok(
      r.step === 'columns' && b.length === 1 && near(b[0][1], 182.4 * LB),
      '1. a column picked as Bodyweight is read as one',
      { cols, b }
    );
  });

  await part('2', async () => {
    // Notes. Each case: the lines, the weigh-ins expected, and the sets the lifts keep.
    const N = 'Dec 10\n';
    for (const [text, want, sets, what, unread] of [
      [`${N}Bodyweight 182\nBench press 185x8, 185x7`, [['12-10', 182]], 2, 'before the lifts'],
      [`${N}Bench press 185x8, 185x7\nBodyweight: 182.4`, [['12-10', 182.4]], 2, 'after a lift, with a colon'],
      [`${N}Bench press 185x8\nBW 182 lb`, [['12-10', 182]], 1, 'BW, with its unit'],
      [`${N}Bench press 185x8\nWeighed in at 181.6`, [['12-10', 181.6]], 1, 'in words'],
      [
        `Dec 10, Push, bodyweight 182\nBench press 185x8\nDec 12 BW 181`,
        [
          ['12-10', 182],
          ['12-12', 181]
        ],
        1,
        "on the date's line"
      ],
      [`${N}Weight 182\nBench press 185x8`, [['12-10', 182]], 1, 'Weight, before any lift'],
      [
        `${N}Upper\nBodyweight 182\nBench press 185x8, 185x8`,
        [['12-10', 182]],
        2,
        "after the workout's name on a line of its own",
        'Upper'
      ],
      [`${N}Upper\nBodyweight 82\nBench press 185x8`, [['12-10', 82]], 1, 'the same, in kilograms', 'Upper'],
      [
        `${N}Bench press 185x8, 185x8\nBodyweight 182`,
        [['12-10', 182]],
        2,
        'after a lift, with nothing but the number'
      ],
      [`${N}Upper\nBench press 185x8`, [], 1, 'a line with no sets before a lift is listed, not dropped', 'Upper'],
      [`${N}Push-ups\nBW 50`, [], null, 'BW 50 under a lift is no weigh-in'],
      [`${N}Pull-ups\nBW x 12\nBW x 10`, [], 2, 'BW under a lift is its sets'],
      [`${N}Pull-ups BW x 12, BW x 10`, [], 2, 'BW with reps is a set'],
      [`Dec 10 bench press weight 185\n8, 8, 8`, [], null, "a lift's weight on the date's line is no weigh-in"]
    ]) {
      await load({ R: CYCLE });
      const r = await read(text);
      if (!r.off) await go();
      const got = await ev(() => ({
        b: window.__ironlog.state.bodyweights
          .map(x => [x.date.slice(5), Math.round((x.kg / 0.45359237) * 10) / 10])
          .sort(),
        n: window.__ironlog.state.sessions.reduce((a, s) => a + s.ex.reduce((c, e) => c + e.sets.length, 0), 0),
        day: window.__ironlog.state.sessions.map(s => s.dayName)
      }));
      const one = r.tiles.some(x => /^1[a-z]+s$/.test(x));
      ok(
        JSON.stringify(got.b) === JSON.stringify(want) &&
          (sets == null || got.n === sets) &&
          (unread == null || r.lost.includes(unread)) &&
          !one,
        `2. notes: ${what}`,
        {
          got,
          lost: r.lost,
          tiles: r.tiles,
          said: r.said.slice(0, 500)
        }
      );
      await ev(() => window.__ironlog.ui.modal && window.__ironlog.ACT.mClose());
    }
  });

  await part('3', async () => {
    // One Undo takes back all of it; a sample's weigh-in gives way, the lifter's own never does.
    const FILE =
      'Date,Workout Name,Exercise,Weight,Reps,Bodyweight\n2026-12-01,Push,Bench Press,185,8,182\n2026-12-08,Push,Bench Press,185,9,181\n2026-12-15,Push,Bench Press,185,10,180';
    await load({
      R: CYCLE,
      bw: [
        ['2026-12-01', 80],
        ['2026-12-08', 70, true]
      ]
    });
    const before = await ev(() =>
      JSON.stringify([window.__ironlog.state.bodyweights, window.__ironlog.state.sessions])
    );
    await read(FILE);
    const said = await go();
    const b = await bws();
    ok(
      b.length === 3 && near(b[0][1], 80) && near(b[1][1], 181 * LB) && near(b[2][1], 180 * LB),
      "3. the lifter's own weigh-in stays, a sample's gives way",
      b
    );
    ok(/Imported 3 workouts, 2 weigh-ins/.test(said), '3. what came in is said', said);
    await page.click('#toast button');
    await wait(200);
    const after = await ev(() => JSON.stringify([window.__ironlog.state.bodyweights, window.__ironlog.state.sessions]));
    ok(after === before, '3. one Undo takes back the workouts and the weigh-ins', after);
  });

  const onDays = () =>
    ev(() =>
      window.__ironlog.state.sessions
        .filter(s => /^2026-1[12]/.test(s.date))
        .sort((a, b) => (a.date < b.date ? -1 : 1))
        .map(s => [s.date.slice(5), s.dayName, s.free ? 'free' : `${s.routineId}/${s.dayId}/${s.dayIdx}`])
    );
  const row = (d, name, lifts) => lifts.map(l => `2026-${d},${name},${l},100,8`).join('\n');
  const HEAD = 'Date,Workout Name,Exercise,Weight,Reps\n';
  const NAMES = {
    bench: 'Bench Press',
    ohp: 'Overhead Press',
    bbRow: 'Barbell Row',
    latPulldown: 'Lat Pulldown',
    dbCurl: 'Dumbbell Curl',
    backSquat: 'Back Squat'
  };
  const n = ids => ids.map(i => NAMES[i]);
  const LATER =
    HEAD +
    [
      row('11-30', 'Push', n(['bench', 'ohp'])),
      row('12-02', 'Evening Workout', n(['bbRow', 'latPulldown', 'dbCurl'])),
      row('12-04', 'LEGS', n(['backSquat'])),
      row('12-06', 'Arms', n(['dbCurl']))
    ].join('\n');

  await part('4', async () => {
    const own = [done('s1', '2026-10-05', 0, CYCLE)];
    await load({ R: CYCLE, sessions: own });
    let r = await read(LATER);
    ok(
      /3 of 4 workouts match a day of My Split\./.test(r.days) &&
        /Add to Those Days/.test(r.days) &&
        /Keep as Freestyle/.test(r.days),
      "4. a later import says how many of its workouts match the routine's days, with the choice",
      r
    );
    ok(/Evening Workout, on Pull/.test(r.said), '4. ... and which day each is on where its name does not say', r.said);
    await go();
    let d = await onDays();
    ok(
      JSON.stringify(d) ===
        '[["11-30","Push","R/a/0"],["12-02","Evening Workout","R/b/1"],["12-04","LEGS","R/c/2"],["12-06","Arms","free"]]',
      '4. joined by name, or by at least half their lifts; the one that matches none stays freestyle',
      d
    );
    const next = await ev(() => {
      const L = window.__ironlog;
      L.ui.tab = 'today';
      L.ui.todayDay = null;
      L.render();
      return document.querySelector('#view .hero h2').textContent.trim();
    });
    ok(next === 'Push', '4. the cycle goes on from the last of them: after Legs, Push', next);

    await load({ R: CYCLE, sessions: own });
    await read(LATER);
    const freeBtn = await page.$('[data-act="impJoin"][data-v="0"]');
    if (freeBtn) await freeBtn.click();
    await wait(100);
    await go();
    d = await onDays();
    ok(
      !!freeBtn && d.length === 4 && d.every(x => x[2] === 'free'),
      '4. Keep as Freestyle keeps every one freestyle',
      d
    );

    // Fixed weekdays: of two days of one name, the one with more of the lifts, then the one on the date's weekday.
    const W = {
      id: 'W',
      name: 'Week',
      schedule: 'weekly',
      days: [
        dayOf('mon', 'Push', ['bench', 'ohp']),
        dayOf('tue', 'Pull', ['bbRow', 'latPulldown']),
        dayOf('wed', 'Rest', []),
        dayOf('thu', 'Push', ['bench', 'ohp']),
        dayOf('fri', 'Push', ['bench', 'pressdown']),
        dayOf('sat', 'Rest', []),
        dayOf('sun', 'Rest', [])
      ]
    };
    await load({ R: W, sessions: [done('s1', '2026-10-05', 0, W)] });
    // Dec 3 and 10 are Thursdays, Nov 30 a Monday, Dec 5 a Saturday.
    await read(
      HEAD +
        [
          row('11-30', 'Push', n(['bench', 'ohp'])),
          row('12-03', 'Push', n(['bench', 'ohp'])),
          `${row('12-05', 'Push', n(['bench']))}\n2026-12-05,Push,Tricep Pushdown,50,10`
        ].join('\n')
    );
    await go();
    d = await onDays();
    ok(
      JSON.stringify(d.map(x => x[2])) === '["W/mon/0","W/thu/3","W/fri/4"]',
      '4. on fixed weekdays, of the days of one name the most alike, then the one on its weekday',
      d
    );

    // Freestyle, and a first run, are asked nothing.
    await load({ R: CYCLE, sessions: own, free: true });
    r = await read(LATER);
    const free = await ev(() => window.__ironlog.freeMode());
    ok(free && r.days === '', '4. in Freestyle nothing is offered', { free, r });
    await ev(() => window.__ironlog.ACT.mClose());
    await load({});
    r = await read(LATER);
    ok(r.days === '' && r.step === 'preview', '4. on a first run nothing is offered: the import makes the routine', r);
    await ev(() => window.__ironlog.ACT.mClose());
  });

  /* Every screen read (h.js everyScreen), on 3.0's: a lift's history is its own page where its sheet was (h.js READS), read
     under the same key with its records and what is behind its i's, and History's row for what was deleted is left out of
     the reading, as its section was (tests/whole-log.js reads them the same way). */
  const everyScreen = async page => {
    const out = await tabsAndTargets(page);
    const ids = Object.keys(out).filter(k => / sheet$/.test(k));
    const pages = await page.evaluate(
      ids =>
        ids.map(k => {
          const x = window.__t.lift(k.replace(/'s sheet$/, ''));
          return [x.text, x.tip, x.why, x.records].join(' ');
        }),
      ids
    );
    ids.forEach((k, i) => (out[k] = pages[i]));
    out.history = out.history.replace(/ Recently Deleted \d+(?= Import Workouts )/, '');
    return out;
  };

  await part('5', async () => {
    /* A log written here, exported, and brought in on another phone with the same routine: every screen says the same. */
    const rnd = stream(8);
    const base = {
      bench: 185,
      ohp: 95,
      pressdown: 60,
      bbRow: 155,
      latPulldown: 140,
      dbCurl: 30,
      backSquat: 225,
      rdl: 185,
      legExt: 120
    };
    const sessions = [];
    let i = 0;
    for (let ago = 70; ago >= 2; ago -= 2 + (i % 3 === 0 ? 1 : 0), i++) {
      const s = done(`s${i}`, day(-ago), i % 3, CYCLE);
      for (const b of s.ex) {
        const step = Math.floor((70 - ago) / 14) * 5;
        b.ps = 3;
        b.sets = b.sets.map((x, k) => ({
          ...x,
          w: (base[b.exId] + step) * LB,
          r: 8 + Math.floor(rnd() * 5) - (k === 2 ? 1 : 0)
        }));
      }
      s.durMin = 55;
      sessions.push(s);
    }
    const bw = [];
    for (let ago = 70; ago >= 0; ago -= 7) bw.push([day(-ago), 82 - (70 - ago) * 0.01]);
    await load({ R: CYCLE, sessions, bw });
    const here = await everyScreen(page);
    const csv = await ev(async () => {
      const L = window.__ironlog;
      let text = '';
      const make = URL.createObjectURL;
      URL.createObjectURL = b => {
        b.text().then(t => (text = t));
        return make.call(URL, b);
      };
      L.exportCSV();
      for (let k = 0; k < 40 && !text; k++) await new Promise(r => setTimeout(r, 50));
      URL.createObjectURL = make;
      return text;
    });
    await wait(200);
    await load({ R: CYCLE, sessions: [], bw });
    const r = await read(csv);
    await go();
    const there = await everyScreen(page);
    ok(
      new RegExp(`${sessions.length} of ${sessions.length} workouts match a day of My Split`).test(r.days),
      '5. every workout of the file is on its day',
      r.days
    );
    const apart = screensApart(here, there);
    ok(
      Object.keys(here).length === 4 + 2 * 9,
      '5. (the reading covers four tabs, and nine lifts with their sheets and targets)',
      Object.keys(here)
    );
    ok(!apart.length, '5. a log brought in reads on every screen as the same log written here', apart);
  });

  ok(!errors.length, 'no page error', errors.slice(0, 2));
  await P.browser.close();
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => {
  console.log('FAIL crash', e.stack);
  process.exit(1);
});
