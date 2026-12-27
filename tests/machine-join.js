// Two of a lift's machines that are really one (2.97, NEW-402, NEW-403), and one name for one exercise (NEW-406). The
// rule: joined, every number reads as if the lift had always been on one machine; taken apart, or undone, every number is
// as it was; no saved workout changes either way; the app never joins two by itself, and never gives one name twice.
const { open } = require('./h');

const fails = [];
const ok = (c, m, x) => {
  console.log(c ? 'ok  ' : 'FAIL', m, c || x === undefined ? '' : JSON.stringify(x).slice(0, 1200));
  if (!c) fails.push(m);
};
/** A repeatable stream of numbers from 0 to 1. */
const stream = seed => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
};
const file = process.argv[2] || 'index.html';
const T = '2026-12-18';
const day = n => {
  const d = new Date(T + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const LB = 0.45359237;

/** A lifter's leg press: `rows` of [days ago, machine, load in lb, reps], a machine marked new where first used when `marks`. */
function legPress(rows, names, marks) {
  const seen = new Set();
  return {
    names,
    sessions: rows.map(([ago, mc, w, reps], i) => {
      const first = !seen.has(mc) && mc !== '0';
      seen.add(mc);
      return {
        id: first ? mc : `s${i}`,
        date: day(-ago),
        ex: [
          {
            exId: 'legPress',
            rr: [8, 12],
            ps: 3,
            sets: reps.map(r => ({ w: w * LB, r, rir: null, u: 'lb' })),
            ...(first && marks ? { nw: true } : {}),
            mc
          }
        ]
      };
    })
  };
}
/** Eight workouts, four on each of two leg presses the lifter named alike. */
const SPLIT = legPress(
  [
    [56, '0', 270, [10, 10, 10]],
    [49, '0', 270, [12, 11, 10]],
    [42, '0', 270, [12, 12, 12]],
    [35, '0', 290, [9, 9, 8]],
    [28, 'm2', 290, [10, 10, 9]],
    [21, 'm2', 290, [11, 11, 10]],
    [14, 'm2', 290, [12, 12, 12]],
    [7, 'm2', 310, [9, 9, 8]]
  ],
  { 0: 'Hammer Strength', m2: 'Hammer' },
  true
);

(async () => {
  const P = await open(file, { clock: `${T}T10:00:00` });
  const { page, errors } = P;
  const ev = (f, a) => page.evaluate(f, a);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const tap = async (sel, ms = 200) => {
    await page.click(sel);
    await wait(ms);
  };
  await ev(() => {
    const L = window.__ironlog;
    window.Q = {
      load({ sessions, names, is }) {
        const s = L.normalize(null);
        Object.assign(s.settings, { onboarded: true, unit: 'lb' });
        const e = s.exercises.find(x => x.id === 'legPress');
        if (names) e.machines = names;
        if (is) e.machineIs = is;
        s.routines = [
          {
            id: 'R',
            name: 'Plan',
            schedule: 'cycle',
            days: [
              {
                id: 'D',
                name: 'Legs',
                items: [{ uid: 'i1', exId: 'legPress', sets: 3, repMin: 8, repMax: 12, rir: 1, rest: 120 }]
              }
            ]
          }
        ];
        s.activeRoutineId = 'R';
        s.sessions = sessions.map(q => ({
          dayIdx: 0,
          dayId: 'D',
          dayName: 'Legs',
          routineId: 'R',
          notes: '',
          ...structuredClone(q)
        }));
        L.state = L.normalize(s);
        L.saveNow();
        L.ui.modal = null;
        L.invalidate();
        L.render();
      },
      /** Everything the app reads of the leg press: its workouts by machine, target, bests, records, trend and last time. */
      reads() {
        L.invalidate();
        const I = L.IDX(),
          st = I.exStats.legPress;
        const plan = { sets: 3, repMin: 8, repMax: 12, rir: 1 };
        const g = L.suggest('legPress', plan, {});
        return JSON.parse(
          JSON.stringify({
            machines: L.liftMachines('legPress').map(m => [m.date, m.w, m.r]),
            ask: [g.w, g.r, g.hint, g.tgt],
            stat: st && { best: st.best, bestAll: st.bestAll, trend: st.trend, fresh: st.fresh },
            prs: I.prs.map(p => [p.date, p.exId, p.big, p.kind, p.w, p.r]),
            table: L.bestsOf ? L.bestsOf('legPress') : null
          })
        );
      },
      sessions: () => JSON.stringify(L.state.sessions),
      sheet() {
        const m = document.querySelector('#modal .sheet');
        return (
          m && {
            title: (m.querySelector('h3') || {}).textContent,
            text: m.innerText.replace(/\s+/g, ' ').trim(),
            rows: [...m.querySelectorAll('.mcitem')].map(r => r.innerText.replace(/\s+/g, ' ').trim()),
            acts: [...m.querySelectorAll('button[data-act]')].map(b => b.dataset.act),
            name: (m.querySelector('#mcName') || {}).value
          }
        );
      }
    };
  });
  const reads = () => ev(() => window.Q.reads());
  const saved = () => ev(() => window.Q.sessions());
  const sheet = () => ev(() => window.Q.sheet());
  const toast = () =>
    ev(() => (document.querySelector('#toast') || { innerText: '' }).innerText.replace(/\s+/g, ' ').trim());
  const part = async (name, f) => {
    try {
      await f();
    } catch (e) {
      ok(false, `${name}: ran`, String(e.message).split('\n')[0]);
    }
  };
  const start = async log => {
    await ev(l => window.Q.load(l), log);
    await ev(() => {
      const L = window.__ironlog;
      L.ACT.startSession({ dataset: { day: '0', light: '0' } });
    });
    await wait(200);
  };
  const stop = () =>
    ev(() => {
      const L = window.__ironlog;
      L.state.draft = null;
      L.ui.modal = null;
      L.saveNow();
      L.invalidate();
      L.render();
    });
  const openSheet = () => ev(() => window.__ironlog.ACT.machineOpen({ dataset: { b: '0' } }));

  // ---- 1. Joined by taps, undone, joined again and taken apart.
  await part('1', async () => {
    await start(SPLIT);
    const was = await reads(),
      log = await saved();
    await openSheet();
    const two = await sheet();
    ok(two.rows.length === 2 && was.machines.length === 2, '1. two leg presses in the log, two in the sheet', two);
    await tap('#modal [data-act="machineNaming"][data-k="0"]');
    await tap('#modal [data-act="machineJoin"]');
    const which = await sheet();
    ok(
      which.rows.length === 1 && /^Hammer Dec 11/.test(which.rows[0]) && /No workout changes/.test(which.text),
      '1. "Join with Another Machine" lists the lift\'s others, and says no workout changes',
      which
    );
    await tap('#modal [data-act="machineSame"][data-k="m2"]');
    const one = await sheet(),
      said = await toast(),
      now = await reads();
    ok(
      one.rows.length === 1 &&
        /^Hammer Strength/.test(one.rows[0]) &&
        /Hammer Strength has 8 workouts/.test(said) &&
        /Undo/.test(said),
      '1. one machine left, under its name, with all 8 workouts, and an Undo',
      { one, said }
    );
    ok(now.machines.length === 1 && (await saved()) === log, '1. no saved workout changed', now.machines);
    ok(
      now.stat.trend.n === 8 && now.stat.trend.word === 'up' && was.stat.trend.ends === null && !!now.stat.trend.ends,
      '1. its trend reads them as one',
      { was: was.stat.trend, now: now.stat.trend }
    );
    const stored = await ev(() => {
      const L = window.__ironlog;
      const e = L.state.exercises.find(x => x.id === 'legPress');
      // As the log keeps it: a field with nothing in it is not in the log.
      return { is: e.machineIs, last: Object.keys(JSON.parse(JSON.stringify(e))).pop() };
    });
    ok(
      JSON.stringify(stored.is) === '{"m2":"0"}' && stored.last === 'machineIs',
      '1. kept on the exercise as one note, last',
      stored
    );
    await ev(() => window.__ironlog.ACT.undo());
    await wait(150);
    const back = await reads();
    ok(JSON.stringify(back) === JSON.stringify(was) && (await saved()) === log, '1. Undo: every number as it was', {
      was,
      back
    });
    // Again, then taken apart from its own sheet.
    await openSheet();
    await tap('#modal [data-act="machineNaming"][data-k="0"]');
    await tap('#modal [data-act="machineJoin"]');
    await tap('#modal [data-act="machineSame"][data-k="m2"]');
    await tap('#modal [data-act="machineNaming"][data-k="0"]');
    const with2 = await sheet();
    ok(
      /Joined with Hammer\b/.test(with2.text) &&
        with2.acts.includes('machineApart') &&
        !with2.acts.includes('machineJoin'),
      '1. the sheet says what it was joined with, and offers "Separate"',
      with2
    );
    await tap('#modal [data-act="machineApart"]');
    const apart = await reads();
    ok(
      JSON.stringify(apart) === JSON.stringify(was) && (await saved()) === log && (await sheet()).rows.length === 2,
      '1. separated: every number as it was, and two in the sheet',
      apart
    );
    await stop();
  });

  // ---- 2. A name already in use, typed for a machine being added, for one renamed, and in a note.
  await part('2', async () => {
    const list = () =>
      ev(() => {
        const L = window.__ironlog;
        return {
          n: L.liftMachines('legPress').length,
          on: L.draftMachine('legPress'),
          names: L.state.exercises.find(x => x.id === 'legPress').machines,
          is: L.state.exercises.find(x => x.id === 'legPress').machineIs || null
        };
      });
    await start(SPLIT);
    await openSheet();
    await tap('#modal [data-act="machineNaming"][data-k="new"]');
    await page.fill('#modal #mcName', 'hammer strength');
    await tap('#modal [data-act="machineNameSave"]');
    const asked = await sheet();
    ok(
      /You already have one named hammer strength\./i.test(asked.text) &&
        asked.acts.includes('machineTaken') &&
        asked.name === 'hammer strength' &&
        (await list()).on === 'm2',
      '2. adding one under a name the lift has, whatever its capitals: asked, and nothing added',
      asked
    );
    await tap('#modal [data-act="machineTaken"]');
    const used = await list();
    ok(used.on === '0' && used.is === null && !(await sheet()), '2. "Use It" puts the lift on that one', used);
    await openSheet();
    await tap('#modal [data-act="machineNaming"][data-k="new"]');
    await page.fill('#modal #mcName', 'Hammer');
    await tap('#modal [data-act="machineNameSave"]');
    await page.fill('#modal #mcName', 'Cybex');
    await tap('#modal [data-act="machineNameSave"]');
    const added = await list();
    ok(
      added.on === 'new' && Object.values(added.names).includes('Cybex'),
      '2. a name of its own typed instead adds it',
      added
    );
    await stop();

    await start(SPLIT);
    await openSheet();
    await tap('#modal [data-act="machineNaming"][data-k="m2"]');
    await page.fill('#modal #mcName', 'Hammer Strength');
    await page.fill('#modal #mcSet', 'Seat 4');
    await tap('#modal [data-act="machineNameSave"]');
    const rename = await sheet();
    ok(
      /You already have one named Hammer Strength\..*join them/i.test(rename.text) &&
        (await list()).names.m2 === 'Hammer',
      "2. renaming one to the other's name: asked, and nothing renamed",
      rename
    );
    await tap('#modal [data-act="machineTaken"]');
    const joined = await list();
    const setup = await ev(() => window.__ironlog.state.exercises.find(x => x.id === 'legPress').machineSet);
    ok(
      joined.n === 1 && JSON.stringify(joined.is) === '{"m2":"0"}' && joined.on === '0' && setup['0'] === 'Seat 4',
      '2. "Join Them" joins them, and the setup typed goes with it',
      { joined, setup }
    );
    await stop();

    await start(SPLIT);
    await ev(() => window.__ironlog.ACT.bNote({ dataset: { b: '0' } }));
    await wait(150);
    await page.fill('#modal #mcName', 'Hammer Strength');
    await page.fill('#modal #mNote', 'Felt good');
    await tap('#modal [data-act="noteSave"]');
    const noted = await sheet();
    ok(
      /You already have one named Hammer Strength\./.test(noted.text) &&
        (await ev(() => window.__ironlog.state.draft.ex[0].note)) === 'Felt good' &&
        (await list()).names.m2 === 'Hammer',
      "2. the same name typed in the note's sheet: the note saved, then asked",
      noted
    );
    await stop();
  });

  // ---- 3. On made-up lifters: joined reads as if it had always been one machine; apart reads as before.
  await part('3', async () => {
    const u = stream(402),
      bad = [],
      moved = [];
    let changed = 0;
    for (let k = 0; k < 60; k++) {
      const keys = ['0', 'm2', 'm3'].slice(0, 2 + Math.floor(u() * 2)),
        rows = [];
      let ago = 6 + Math.floor(u() * 5),
        w = 200 + 10 * Math.floor(u() * 12);
      const n = 6 + Math.floor(u() * 14);
      for (let i = 0; i < n; i++) {
        rows.unshift([
          ago,
          keys[Math.floor(u() * keys.length)],
          w,
          Array.from({ length: 3 }, () => 7 + Math.floor(u() * 6))
        ]);
        ago += u() < 0.08 ? 24 : 3 + Math.floor(u() * 5);
        w = Math.max(100, w - (u() < 0.5 ? 10 : 0));
      }
      const [a, b] = u() < 0.5 ? ['0', 'm2'] : ['m2', '0'];
      const names = { 0: 'One', m2: 'Two', m3: 'Three' };
      const split = legPress(rows, names, false),
        whole = {
          names,
          sessions: split.sessions.map(q => ({ ...q, ex: q.ex.map(x => ({ ...x, mc: x.mc === b ? a : x.mc })) }))
        };
      const [apart, one, really] = await ev(
        ([split, whole, is]) => {
          const Q = window.Q;
          Q.load(split);
          const apart = Q.reads();
          Q.load({ ...split, is });
          const one = Q.reads();
          Q.load(whole);
          return [apart, one, Q.reads()];
        },
        [split, whole, { [b]: a }]
      );
      if (JSON.stringify(one) !== JSON.stringify(really)) bad.push({ k, one, really });
      if (JSON.stringify(one) !== JSON.stringify(apart)) changed++;
      else moved.push(k);
    }
    ok(
      !bad.length,
      '3. 60 made-up lifters: two joined read, in target, bests, records and trend, exactly as one machine all along',
      bad.slice(0, 1)
    );
    ok(changed > 40, '3. (joining moves something in most of them)', { changed, same: moved.length });
  });

  // ---- 4. The note as every phone reads it.
  await part('4', async () => {
    const r = await ev(() => {
      const L = window.__ironlog;
      const read = is => {
        const s = L.normalize(null);
        const e = s.exercises.find(x => x.id === 'legPress');
        e.machineIs = is;
        return L.normalize(s).exercises.find(x => x.id === 'legPress').machineIs;
      };
      return {
        chain: read({ c: 'b', b: 'a' }),
        circle: [read({ a: 'b', b: 'a' }), read({ b: 'a', a: 'b' })],
        tail: read({ c: 'b', b: 'a', a: 'b' }),
        junk: [read({ a: 'a' }), read({ 'a b': 'c', d: 7, e: 'no good' }), read([]), read('x')],
        none: JSON.stringify(L.normalize(null)).includes('machineIs')
      };
    });
    ok(
      JSON.stringify(r.chain) === '{"c":"a","b":"a"}',
      '4. one joined into one joined into a third counts as the third',
      r.chain
    );
    ok(
      r.circle.every(x => JSON.stringify(x) === '{"b":"a"}') && JSON.stringify(r.tail) === '{"c":"a","b":"a"}',
      '4. two phones that joined the same two the other way about read one and the same',
      r
    );
    ok(
      r.junk.every(x => x === undefined) && !r.none,
      '4. anything else is no join, and a lift with none has no field for it',
      r.junk
    );
  });

  // ---- 5. What was told of either machine, an edit of an old workout, and two phones' logs joined.
  await part('5', async () => {
    await start(SPLIT);
    const r = await ev(() => {
      const L = window.__ironlog,
        e = () => L.state.exercises.find(x => x.id === 'legPress');
      e().machineKind = { m2: 'stack' };
      e().machineSet = { m2: 'Seat 4' };
      L.saveNow();
      L.invalidate();
      const plates = L.EX('legPress').equip;
      L.ui.modal = { kind: 'machine', b: 0, naming: '0', join: true };
      L.ACT.machineSame({ dataset: { k: 'm2' } });
      return { kind: e().machineKind, set: e().machineSet, names: e().machines, plates };
    });
    ok(r.kind['0'] === 'stack' && r.set['0'] === 'Seat 4' && r.names['0'] === 'Hammer Strength', '5. the one kept has its own name, and the setup and the stack only the other was told', r);
    await stop();
    // A workout saved on the one joined into it, opened to edit: another rep saved, and its machine as it was saved.
    const log = JSON.parse(await saved());
    const edited = await ev(() => {
      const L = window.__ironlog,
        s = L.state.sessions.find(x => x.date === '2026-12-04');
      L.ACT.histEdit({ dataset: { id: s.id } });
      const d = L.state.draft;
      const on = L.draftMachine('legPress');
      d.ex[0].sets[0].r = 13;
      L.ACT.finishNow();
      return { on, id: s.id, open: !!L.state.draft };
    });
    await wait(200);
    const now = JSON.parse(await saved()),
      at = l => l.find(s => s.id === edited.id).ex[0];
    ok(edited.on === '0' && at(now).sets[0].r === 13 && at(now).mc === at(log).mc && at(now).nw === at(log).nw, '5. an old workout edited shows the machine it counts as, and keeps the one it was saved on', { edited, was: at(log), now: at(now) });
    const both = await ev(() => {
      const L = window.__ironlog,
        e = L.normalize(null).exercises.find(x => x.id === 'legPress');
      const j = (a, b) => L.normalize({ ...L.normalize(null), exercises: L.joinExercises([{ ...e, machineIs: a }], [{ ...e, machineIs: b }]) }).exercises.find(x => x.id === 'legPress').machineIs;
      return [j({ c: 'b' }, { b: 'a' }), j({ b: 'a' }, { c: 'b' }), j({ a: 'b' }, { b: 'a' }), j({ b: 'a' }, { a: 'b' }), j({ b: 'a' }, {}), j(undefined, { b: 'a' })];
    });
    ok(both.slice(0, 2).every(x => JSON.stringify(Object.entries(x).sort()) === '[["b","a"],["c","a"]]') && both.slice(2).every(x => JSON.stringify(x) === '{"b":"a"}'), '5. a log on the phone and the account\'s joined at a first sign-in: every join of both, the same whichever is first', both);
  });

  // ---- 6. One name, one exercise.
  await part('6', async () => {
    await stop();
    const make = async name => {
      await ev(() => window.__ironlog.ACT.exNew());
      await wait(150);
      await page.fill('#modal [data-ebind="name"]', name);
      await tap('#modal [data-act="exSave"]');
      return {
        n: await ev(
          n =>
            window.__ironlog.state.exercises.filter(e => !e.archived && e.name.toLowerCase() === n.toLowerCase())
              .length,
          name
        ),
        open: await ev(() => (window.__ironlog.ui.modal || {}).kind),
        said: await toast()
      };
    };
    const taken = await make('seated cable row');
    ok(
      taken.n === 1 &&
        taken.open === 'exEdit' &&
        /^An exercise already has that name\. Pick another\./.test(taken.said),
      '6. "New Exercise" with a library exercise\'s name: refused, the sheet kept',
      taken
    );
    await ev(() => window.__ironlog.ACT.mClose());
    const fresh = await make('Reverse Grip Shrug');
    ok(fresh.n === 1 && fresh.open !== 'exEdit', '6. a name of its own is taken', fresh);
    // Renamed to one in use: refused. Saved with its own name, or one it already shared, it is not asked about.
    const id = await ev(() => window.__ironlog.state.exercises.find(e => e.name === 'Reverse Grip Shrug').id);
    const edit = async name => {
      await ev(i => window.__ironlog.ACT.exEdit({ dataset: { ex: i, id: i } }), id);
      await wait(150);
      await page.fill('#modal [data-ebind="name"]', name);
      await tap('#modal [data-act="exSave"]');
      const r = {
        name: await ev(i => window.__ironlog.state.exercises.find(e => e.id === i).name, id),
        open: await ev(() => (window.__ironlog.ui.modal || {}).kind)
      };
      await ev(() => {
        window.__ironlog.ui.modal = null;
        window.__ironlog.render();
      });
      return r;
    };
    const re = await edit('Leg Press');
    ok(re.name === 'Reverse Grip Shrug' && re.open === 'exEdit', '6. renamed to one in use: refused', re);
    await ev(i => {
      const L = window.__ironlog;
      L.state.exercises.find(e => e.id === i).name = 'Leg Press';
      L.saveNow();
    }, id);
    const shared = await edit('Leg Press');
    ok(
      shared.name === 'Leg Press' && shared.open !== 'exEdit',
      '6. two that already share a name can still be edited',
      shared
    );
    await ev(i => {
      const L = window.__ironlog;
      const e = L.state.exercises.find(e => e.id === i);
      e.name = 'Gone Shrug';
      e.archived = true;
      L.saveNow();
    }, id);
    const free = await make('Gone Shrug');
    ok(free.n === 1 && free.open !== 'exEdit', "5. a deleted exercise's name is free again", free);
  });

  ok(!errors.length, 'no page error', errors.slice(0, 2));
  await P.browser.close();
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => {
  console.log('FAIL crash', e.stack);
  process.exit(1);
});
