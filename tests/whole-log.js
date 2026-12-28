// The same log, the same numbers (2.97; items 7, 16, 26, 35, 41, 68, 107, 137, 155, 163). Whatever way a log came to be
// what it is, every screen says the same of it: a workout deleted reads as one never logged, restored as before (1); one
// edited, as one logged that way (2); one added late, as one logged in time (3); ratings turned off, as sets never rated,
// and on again as before (4); sets ticked out of order or a superset's partner first, as the same sets in order (5); a
// workout done as Freestyle, the same for every lift (6); a day of one set counts everywhere a workout does (7); kilograms
// and back, as before (8). Random logs (WHOLELOG_LOGS, WHOLELOG_SEED, WHOLELOG_ONLY), every screen read (h.js everyScreen).
const { open, everyScreen: tabsAndTargets, screensApart } = require('./h');

const fails = [];
const ok = (c, m, x) => {
  console.log(c ? 'ok  ' : 'FAIL', m, c || x === undefined ? '' : JSON.stringify(x).slice(0, 1500));
  if (!c) fails.push(m);
};
const file = process.argv[2] || 'index.html';
const ONLY = process.env.WHOLELOG_ONLY ? process.env.WHOLELOG_ONLY.split(',') : null;
const LOGS = +(process.env.WHOLELOG_LOGS || 3);
const SEED = +(process.env.WHOLELOG_SEED || 1);
const T = '2026-12-18';
const LB = 0.45359237;
const wait = ms => new Promise(r => setTimeout(r, ms));
/** Every screen read (h.js everyScreen), on 3.0's screens, which the harness still looks for by 2.98's names: a lift's
    history is its own page where its sheet was (h.js READS, `__t.lift`), read under the same key, and History's row for
    what was deleted is left out of the reading as its section was. */
const everyScreen = async page => {
  const out = await tabsAndTargets(page);
  const ids = Object.keys(out).filter(k => / sheet$/.test(k));
  const pages = await page.evaluate(ids => ids.map(k => window.__t.lift(k.replace(/'s sheet$/, '')).text), ids);
  ids.forEach((k, i) => (out[k] = pages[i]));
  out.history = out.history.replace(/ Recently Deleted \d+(?= Import Workouts )/, '');
  return out;
};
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
const PLAN = [
  ['Push', { bench: 185, ohp: 95, pressdown: 60 }],
  ['Pull', { bbRow: 155, pullup: 0, dbCurl: 30 }],
  ['Legs', { backSquat: 225, rdl: 185, legExt: 120 }]
];
const ROUTINE = {
  id: 'R',
  name: 'My Split',
  schedule: 'cycle',
  days: [
    ...PLAN.map(([name, lifts], i) => ({
      id: `d${i}`,
      name,
      rest: false,
      items: Object.keys(lifts).map(exId => ({ uid: `${i}${exId}`, exId, sets: 3, repMin: 8, repMax: 12, rir: 1, rest: 120 }))
    })),
    { id: 'z', name: 'Rest', rest: true, items: [] }
  ]
};
/** A made-up lifter: ten weeks of workouts in the plan's order, some sets rated, some warm-ups, drops and misses. */
function lifter(seed) {
  const rnd = stream(seed);
  const pick = a => a[Math.floor(rnd() * a.length)];
  const sessions = [];
  let i = 0;
  const rates = rnd() < 0.7;
  for (let ago = 70; ago > 1; ago -= pick([1, 2, 2, 3]), i++) {
    const di = i % 3,
      [name, lifts] = PLAN[di];
    const up = Math.floor((70 - ago) / 14) * 5;
    const extra = rnd() < 0.15;
    sessions.push({
      id: `s${i}`,
      date: day(-ago),
      dayIdx: di,
      dayId: `d${di}`,
      dayName: name,
      routineId: 'R',
      notes: '',
      durMin: 40 + Math.floor(rnd() * 30),
      ex: Object.entries(lifts).map(([exId, w]) => {
        const kg = (w ? w + up : 0) * LB;
        const n = extra ? 2 : 3;
        const sets = [...Array(n)].map(() => ({
          w: kg,
          r: rnd() < 0.03 ? 0 : 7 + Math.floor(rnd() * 6),
          rir: rates && rnd() < 0.7 ? pick([0, 1, 1, 2, 3, 4, 5]) : null,
          u: 'lb'
        }));
        if (w && rnd() < 0.3) sets.unshift({ w: kg / 2, r: 8, rir: null, u: 'lb', warm: true });
        if (w && rnd() < 0.2) sets.push({ w: kg * 0.7, r: 9, rir: null, u: 'lb', drop: true });
        return { exId, rr: [8, 12], ps: 3, sets };
      })
    });
  }
  return { sessions, bw: [70, 56, 42, 28, 14, 3].map(ago => [day(-ago), 80 + rnd()]) };
}

(async () => {
  const P = await open(file, { clock: `${T}T10:00:00` });
  const { page, errors } = P;
  const ev = (f, a) => page.evaluate(f, a);
  const part = async (n, f) => {
    if (ONLY && !ONLY.includes(String(n))) return;
    for (let k = 0; k < LOGS; k++) {
      const seed = SEED + k;
      try {
        await f(lifter(seed), stream(seed * 7919), `${n}. log ${seed}:`);
      } catch (e) {
        ok(false, `${n}. log ${seed} ran to its end`, e.message);
      }
    }
  };
  /** Puts a log on the phone, as saved. `set` are settings of its own. */
  const load = ({ sessions, bw }, set = {}) =>
    ev(
      q => {
        const L = window.__ironlog;
        const s = L.normalize(null);
        Object.assign(s.settings, { onboarded: true, unit: 'lb', rirMode: 'on', ...q.set });
        s.routines = [q.R];
        s.activeRoutineId = 'R';
        s.sessions = structuredClone(q.sessions);
        s.bodyweights = q.bw.map(([date, kg], i) => ({ id: `b${i}`, date, kg, demo: false }));
        L.state = L.normalize(s);
        L.saveNow();
        L.ui.modal = null;
        L.ui.tab = 'today';
        L.invalidate();
        L.render();
      },
      { sessions, bw, set, R: ROUTINE }
    );
  const same = (a, b, what) => {
    const d = screensApart(a, b);
    ok(!d.length, what, d);
  };
  const act = (name, data) => ev(([n, d]) => window.__ironlog.ACT[n]({ dataset: d }), [name, data]);
  const yes = async () => {
    await page.click('#modal [data-act="mOk"]');
    await wait(120);
  };
  /** Saves the workout open, answering what Finish asks with its first choice, and closes the recap. */
  const finish = async () => {
    await ev(() => window.__ironlog.ACT.finishNow());
    for (let k = 0; k < 4; k++) {
      await wait(80);
      if (!(await ev(() => window.__ironlog.ui.modal && window.__ironlog.ui.modal.kind === 'confirm'))) break;
      await page.click('#modal [data-act="mOk"]');
    }
    await ev(() => {
      const L = window.__ironlog;
      if (L.ui.modal) L.ACT.mClose();
    });
    await wait(80);
  };

  await part(1, async (log, rnd, at) => {
    // Deleted, a workout was never there; restored, it always was.
    const x = log.sessions[Math.floor(rnd() * log.sessions.length)];
    await load({ ...log, sessions: log.sessions.filter(s => s !== x) });
    const never = await everyScreen(page);
    await load(log);
    const before = await everyScreen(page);
    await act('histDel', { id: x.id });
    await yes();
    same(never, await everyScreen(page), `${at} the workout of ${x.date} deleted reads as one never logged`);
    await act('restore', { id: x.id, k: 'session' });
    await wait(80);
    same(before, await everyScreen(page), `${at} ... and restored, as before`);
    ok(screensApart(never, before).length > 0, `${at} (a control: with it the screens say something else)`);
  });

  await part(2, async (log, rnd, at) => {
    // A set corrected from History reads as one logged right the first time; corrected back, as before.
    const i = Math.floor(rnd() * log.sessions.length),
      x = log.sessions[i],
      b = Math.floor(rnd() * x.ex.length),
      k = x.ex[b].sets.findIndex(q => !q.warm);
    const to = x.ex[b].sets[k].r + 3;
    const right = structuredClone(log);
    right.sessions[i].ex[b].sets[k].r = to;
    const edit = async r => {
      // 3.0: an edit saved comes back to its card in History, open and in view. History is read as it was left before.
      const left = await ev(() => [window.__ironlog.ui.histOpen, window.__ironlog.ui.histLimit]);
      await act('histEdit', { id: x.id });
      await wait(80);
      await ev(
        ([b, k, r]) => {
          window.__ironlog.state.draft.ex[b].sets[k].r = r;
        },
        [b, k, r]
      );
      await finish();
      await ev(([o, n]) => Object.assign(window.__ironlog.ui, { histOpen: o, histLimit: n }), left);
    };
    await load(right);
    const first = await everyScreen(page);
    await load(log);
    const before = await everyScreen(page);
    await edit(to);
    same(first, await everyScreen(page), `${at} ${x.ex[b].exId} on ${x.date} corrected to ${to} reps reads as logged that way`);
    await edit(to - 3);
    same(before, await everyScreen(page), `${at} ... and corrected back, as before`);
  });

  await part(3, async (log, rnd, at) => {
    // A workout logged late, on its own date, reads as one logged in time.
    const x = log.sessions[Math.floor(rnd() * (log.sessions.length - 1))];
    await load(log);
    const before = await everyScreen(page);
    await load({ ...log, sessions: log.sessions.filter(s => s !== x) });
    await ev(date => {
      const L = window.__ironlog;
      L.ui.modal = { kind: 'past', date };
      L.render();
    }, x.date);
    await page.click(`#modal [data-act="pastGo"][data-day="${x.dayIdx}"]`);
    await wait(120);
    await ev(x => {
      const d = window.__ironlog.state.draft;
      d.durMin = x.durMin;
      for (const b of d.ex) {
        const from = x.ex.find(e => e.exId === b.exId);
        const row = b.sets.find(s => !s.warm);
        b.sets = from.sets.map((s, i) => ({ ...structuredClone(row), rid: `${b.exId}${i}`, w: s.w, r: s.r, rir: s.rir, u: s.u, warm: !!s.warm, drop: !!s.drop, done: true }));
      }
    }, x);
    await finish();
    const n = await ev(() => window.__ironlog.state.sessions.length);
    ok(n === log.sessions.length, `${at} the workout of ${x.date} is saved late`, n);
    same(before, await everyScreen(page), `${at} ... and reads as one logged in time`);
  });

  await part(4, async (log, rnd, at) => {
    // Ratings off: as if no set had been rated. On again: as before, the blank ones still blank.
    await load(log);
    const before = await everyScreen(page);
    const rirTo = v =>
      ev(v => {
        const L = window.__ironlog;
        // 3.0: Settings' page "Workout", a chip for each choice.
        L.ui.tab = 'settings';
        L.ui.pages = [];
        L.render();
        L.ACT.setOpen({ dataset: { g: 'workout' } });
        const el = document.querySelector(`#view [data-act="setTo"][data-s="rirMode"][data-v="${v}"]`);
        if (el) el.click();
        L.ui.pages = [];
        return L.state.settings.rirMode;
      }, v);
    const off = await rirTo('off');
    const without = await everyScreen(page);
    const bare = structuredClone(log);
    for (const s of bare.sessions) for (const b of s.ex) for (const q of b.sets) q.rir = null;
    const on = await rirTo('on');
    same(before, await everyScreen(page), `${at} ratings off and on again: every number as before`);
    await load(bare, { rirMode: 'off' });
    same(await everyScreen(page), without, `${at} ratings off reads as sets never rated`);
    ok(off === 'off' && on === 'on', `${at} (by the switch in Settings)`, { off, on });
  });

  /** The words of a reading in any order, for logs that say the same of each lift and list the lifts another way. */
  const anyOrder = a => Object.fromEntries(Object.entries(a).map(([k, v]) => [k, v.split(' ').sort().join(' ')]));

  await part(5, async (log, rnd, at) => {
    // Sets ticked in any order, the second lift before the first, a superset's partner first: the same sets are saved,
    // so every number is the same; only History lists the lifts as they were done.
    const x = log.sessions.pop();
    const [, lifts] = PLAN[x.dayIdx];
    const ids = Object.keys(lifts);
    const rows = ids.flatMap((id, b) => [0, 1, 2].map(s => ({ b, s, w: lifts[id] ? lifts[id] + 40 : 0, r: 7 + Math.floor(rnd() * 5) })));
    const doIt = async (order, paired) => {
      await load(log);
      await ev(
        ([di, paired]) => {
          const L = window.__ironlog;
          L.state.routines[0].days[di].items.forEach((it, i) => (it.ss = paired && i === 0));
          L.invalidate();
          L.ACT.startSession({ dataset: { day: String(di), light: '0' } });
        },
        [x.dayIdx, paired]
      );
      await wait(150);
      for (const q of order) {
        // The lift is found by its place now, and opened: one finished first folds and moves up, a moment after its tick.
        const open = () =>
          ev(
            ([id, s]) => {
              const b = window.__ironlog.state.draft.ex.findIndex(e => e.exId === id);
              const f = document.querySelector(`#blk-${b} [data-act="bOpen"][aria-expanded="false"]`);
              if (f) f.click();
              return document.querySelector(`#view input[data-f="r"][data-b="${b}"][data-s="${s}"]`) ? b : -1;
            },
            [ids[q.b], q.s]
          );
        let b = await open();
        for (let k = 0; k < 50; k++) {
          await wait(60);
          const now = await open();
          if (now === b && b >= 0) break;
          b = now;
        }
        for (const f of ['w', 'r']) {
          const box = page.locator(`#view input[data-f="${f}"][data-b="${b}"][data-s="${q.s}"]`);
          if (f === 'w' && !q.w) continue;
          await box.fill(String(q[f]));
          await box.blur();
        }
        const done = await ev(([b, s]) => window.__ironlog.state.draft.ex[b].sets[s].done, [b, q.s]);
        if (!done) await page.click(`#view [data-act="sDone"][data-b="${b}"][data-s="${q.s}"]`);
        await wait(30);
      }
      await finish();
      return ev(() => {
        const L = window.__ironlog,
          s = L.state.sessions.reduce((a, q) => (a.date > q.date ? a : q));
        // The minutes and the day's pairing are not what is compared.
        s.durMin = 45;
        delete s.lift;
        L.state.routines[0].days.forEach(d => d.items.forEach(it => delete it.ss));
        L.saveNow();
        L.invalidate();
        L.render();
        return s.ex.map(b => b.sets.map(q => `${b.exId} ${Math.round(q.w / 0.45359237)}x${q.r}`).join(' ')).sort();
      });
    };
    const first = await doIt(rows, false);
    const inOrder = await everyScreen(page);
    const mixed = rows.map(q => [rnd(), q]).sort((a, b) => a[0] - b[0]).map(a => a[1]);
    const second = await doIt(mixed, false);
    ok(JSON.stringify(first) === JSON.stringify(second) && first.join(' ').split(' ').length === 18, `${at} nine sets ticked out of order are saved as the same nine`, { first, second });
    same(anyOrder(inOrder), anyOrder(await everyScreen(page)), `${at} ... and every number is the same`);
    const pairs = [0, 1, 2].flatMap(s => [1, 0].map(b => rows.find(q => q.b === b && q.s === s))).concat(rows.filter(q => q.b === 2));
    const third = await doIt(pairs, true);
    ok(JSON.stringify(first) === JSON.stringify(third), `${at} a superset done partner first saves the same sets`, { first, third });
    same(anyOrder(inOrder), anyOrder(await everyScreen(page)), `${at} ... and every number is the same`);
  });

  await part(6, async (log, rnd, at) => {
    // The same sets in a Freestyle workout: the lift is read, and asked for, the same.
    const i = log.sessions.length - 1 - Math.floor(rnd() * 6);
    await load(log);
    const planned = await everyScreen(page);
    const loose = structuredClone(log);
    Object.assign(loose.sessions[i], { free: true, dayId: null, dayIdx: 0, dayName: 'Freestyle', routineId: '' });
    await load(loose);
    const free = await everyScreen(page);
    const lifts = a => Object.fromEntries(Object.entries(a).filter(([k]) => / /.test(k)));
    ok(Object.keys(lifts(free)).length === 18, `${at} (nine lifts, each with its sheet and its next target)`, Object.keys(lifts(free)));
    same(lifts(planned), lifts(free), `${at} the workout of ${loose.sessions[i].date} as Freestyle: each lift's history and next target the same`);
    const total = a => /Lifted in total ([\d,]+)/.exec(a.dash)?.[1];
    ok(total(planned) && total(planned) === total(free), `${at} ... the weight lifted in total the same`, [total(planned), total(free)]);
    const muscles = a => /Weekly sets, .*? (Chest [\d.]+ .*?) Week by Week /.exec(a.dash)?.[1];
    ok(muscles(planned) && muscles(planned) === muscles(free), `${at} ... and each muscle's weekly sets the same`, [muscles(planned), muscles(free)]);
  });

  await part(7, async (log, rnd, at) => {
    // A day of one set is a workout: in every total, in History and in the streak.
    await load(log);
    const without = await everyScreen(page);
    const reps = 6 + Math.floor(rnd() * 6);
    const one = { id: 'one', date: day(-1), dayIdx: 0, dayId: null, dayName: 'Freestyle', routineId: '', notes: '', free: true, durMin: 5, ex: [{ exId: 'bench', rr: [8, 12], sets: [{ w: 205 * LB, r: reps, rir: null, u: 'lb' }] }] };
    await load({ ...log, sessions: [...log.sessions, one] });
    const withOne = await everyScreen(page);
    const n = (a, tab, re) => Number((re.exec(a[tab])?.[1] ?? 'NaN').replace(/,/g, ''));
    for (const [what, tab, re, by] of [
      // 3.0: History's head counts the workouts, the one place that does (Stats' head counted them too); the week's
      // sets are Today's "This Week" (History has a head for each month, not each week); this week's workouts are
      // Consistency's, on Stats.
      ['workouts in History', 'history', /HISTORY (\d+) workouts/, 1],
      ['the week\u2019s hard sets', 'today', /Weekly Sets i ([\d.]+) of /, 1],
      ['this week\u2019s workouts', 'dash', /Consistency (\d+) of \d+ this week/, 1],
      ['the weight lifted', 'dash', /Lifted in total ([\d,]+)/, 205 * reps]
    ]) {
      const [a, b] = [n(without, tab, re) || 0, n(withOne, tab, re)];
      ok(Math.abs(b - a - by) <= 1, `${at} a day of one set adds ${by} to ${what}`, { a, b });
    }
    // 3.0: a workout's card is its day, its name with its tag, and its sets, under its month's head.
    ok(/ DECEMBER \d+ workouts(?: · \d+ PRs?)? THU 17 Freestyle (?:Fewer Sets )?1 set · /.test(withOne.history), `${at} ... and is in History as a workout of one set`, withOne.history.slice(0, 420));
  });
  if (!ONLY || ONLY.includes('7')) {
    const once = [28, 21, 14, 7, 0].map(ago => ({ id: `w${ago}`, date: day(-ago), dayIdx: 0, dayId: 'd0', dayName: 'Push', routineId: 'R', notes: '', durMin: 5, ex: [{ exId: 'bench', rr: [8, 12], ps: 3, sets: [{ w: 185 * LB, r: 8, rir: null, u: 'lb' }] }] }));
    await load({ sessions: once, bw: [] });
    await ev(() => {
      const L = window.__ironlog,
        R = L.state.routines[0];
      Object.assign(R, { schedule: 'weekly', days: [R.days[0], ...[1, 2, 3, 4, 5, 6].map(i => ({ id: `r${i}`, name: 'Rest', rest: true, items: [] }))] });
      L.saveNow();
      L.invalidate();
    });
    // 3.0: the streak is in Consistency, Stats' last section (it was one of the three tiles at its top).
    const dash = (await everyScreen(page)).dash;
    const said = dash.slice(dash.indexOf(' Consistency ')).slice(0, 200);
    ok(/\b5-week streak/.test(said), '7. five weeks of one workout a week, each of one set, are a streak of five', said);
  }

  await part(8, async (log, rnd, at) => {
    // Kilograms and back: every number returns, and in kilograms every lift is asked for a load it can be loaded to.
    await load(log);
    const before = await everyScreen(page);
    const unitTo = v =>
      ev(v => {
        const L = window.__ironlog;
        // 3.0: Settings' page "Your Gym", a chip for each unit.
        L.ui.tab = 'settings';
        L.ui.pages = [];
        L.render();
        L.ACT.setOpen({ dataset: { g: 'gym' } });
        document.querySelector(`#view [data-act="setTo"][data-s="unit"][data-v="${v}"]`).click();
        L.ui.pages = [];
        L.render();
        return L.state.settings.unit;
      }, v);
    const kg = await unitTo('kg');
    const inKg = await everyScreen(page);
    ok(kg === 'kg' && screensApart(before, inKg).length > 5, `${at} (in kilograms the screens say something else)`);
    // A pair of 1.25 kg plates is the least put on a bar. Dumbbells in kilograms come in steps of 2 kg or of 2.5.
    const asks = await ev(() => {
      const L = window.__ironlog;
      return ['bench', 'ohp', 'bbRow', 'backSquat', 'rdl', 'dbCurl'].map(id => [id, L.askLines(id, L.planFor(id)).lines[0].sg.w]);
    });
    const off = asks.filter(([id, w]) => !(w > 0) || (id === 'dbCurl' ? [2, 2.5] : [2.5]).every(s => Math.abs(w / s - Math.round(w / s)) > 1e-6));
    ok(!off.length, `${at} ... and asks each barbell and dumbbell lift logged in pounds for a load made of kilogram plates and dumbbells`, off);
    await unitTo('lb');
    same(before, await everyScreen(page), `${at} pounds to kilograms and back: every number as before`);
  });

  ok(!errors.length, 'no page error', errors.slice(0, 2));
  await P.browser.close();
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => {
  console.log('FAIL crash', e.stack);
  process.exit(1);
});
