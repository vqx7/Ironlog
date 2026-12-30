// The layout a lifter makes (V, 2026-12-29: "draggability of all the sections or hideability or collapsibility"): which
// sections a tab shows, in what order, open or folded, and Plan's days and exercises moved where they stand.
//   1  A layout from 2.98 opens as it was: hundreds of made-up ones, every tab. What no lifter chose, the order and the hidden
//      rows a new install used to start with, is drawn as new; the first change made here is theirs, that old order included.
//   2  Today and Stats by touch: a title held is dragged, open or folded; a tap folds, a swipe scrolls, a hold let go does nothing.
//   3  "Edit Sections" on every tab: the arrows, the switches, the foot of the tab, "Default Layout" for that tab alone, Undo.
//   4  Plan by touch: a day held changes its place, rest days staying; an exercise held changes its place in the day.
//   5  The exercise library by touch: a lift held is dragged into the open day where it is let go, or onto a folded day.
//   6  Sections stay open or folded as they were left, on this phone; what the app opens to show something is not kept.
// LAYOUT_ONLY=1,2 runs some sections. Every section fails on 3.0 (node tests/layout.js baselines/r158.html).
const { open, touchDriver } = require('./h');
const FILE = process.argv[2] || 'index.html', TODAY = '2026-12-16'; // A Wednesday.
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ''); } else console.log('ok  ', m); return !!c; };
const ONLY = process.env.LAYOUT_ONLY ? process.env.LAYOUT_ONLY.split(',') : null, run = n => !ONLY || ONLY.includes(String(n));
const wait = ms => new Promise(r => setTimeout(r, ms));

/* A lifter with months logged, on the demo's own log, its routine on weekdays or a cycle. */
async function lifter(o = {}) {
  const P = await open(FILE, { w: 390, h: 844, touch: true, clock: TODAY + 'T17:00:00', stateOnce: true });
  P.page.setDefaultTimeout(6000);
  const ev = (f, a) => P.page.evaluate(f, a);
  await ev(o => {
    const L = window.__ironlog; L.state.settings.onboarded = true; L.makeDemo(); for (const s of L.state.sessions) delete s.demo;
    if (o.schedule) L.activeRoutine().schedule = o.schedule;
    Object.assign(L.state.settings, o.settings || {}); L.state = L.normalize(L.state); L.invalidate(); L.saveNow(); L.render();
  }, o);
  await wait(200);
  const T = await touchDriver(P.page); let at = [0, 0];
  const touch = (k, x = at[0], y = at[1]) => { at = [x, y]; return T(k, x, y); };
  const X = { P, page: P.page, ev,
    go: async t => { await ev(t => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.ui.pages = []; L.ui.tab = t; L.render(); L.pageTo(0); }, t); await wait(250); },
    secs: () => ev(() => [...document.querySelectorAll('#view > [data-mkey]')].map(e => e.dataset.mkey)),
    opened: () => ev(() => [...document.querySelectorAll('#view details[data-mkey]')].filter(d => d.open).map(d => d.dataset.mkey)),
    tap: async (s, ms = 250) => { await P.page.locator(s).first().tap(); await wait(ms); },
    // Puts what a selector names well inside the screen, and gives the point on it a finger would hold.
    into: async (s, from = 260) => { await ev(([s, from]) => { const L = window.__ironlog; L.pageTo(L.pageY() + document.querySelector(s).getBoundingClientRect().top - from); }, [s, from]); await wait(200); },
    at: async (s, dx = 90) => { const b = await P.page.locator(s).first().boundingBox(); return [b.x + dx, b.y + Math.min(b.height / 2, 26)]; },
    hold: async (s, ms = 400) => { const [x, y] = await X.at(s); await touch('touchStart', x, y); await wait(ms); return [x, y]; },
    // Moves the finger up or down until the screen shows what is held where it is wanted (`there`) and the page is still, resting at an edge while the
    // page scrolls under it, and once `aim` names a place well inside the screen, where nothing scrolls, to that place.
    carry: async (x, y, by, there, aim) => { for (let k = 0; k < 400; k++) { if (await there()) { const p = await ev(() => window.__ironlog.pageY()); await wait(300); if (await there() && Math.abs(p - await ev(() => window.__ironlog.pageY())) < 1) return true; } const to = aim ? await aim() : null; y = to == null ? Math.max(24, Math.min(812, y + by)) : y + Math.max(-9, Math.min(9, to - y)); await touch('touchMove', x, y + (k % 2)); await wait(22); } return false; },
    drop: async () => { await touch('touchEnd'); await wait(600); },
    touch,
    clean: () => ev(() => !document.querySelector('.sortable-fallback,.sortable-ghost,ul.items>.lb,.pd>.lb') && !document.body.classList.contains('blkdrag') && !document.body.classList.contains('secdrag') && !document.getElementById('view').getAttribute('style') && !String(getSelection())),
    toast: () => ev(() => { const t = document.getElementById('toast'); return t.hidden ? '' : t.innerText.replace(/\s+/g, ' ').trim(); }),
    again: async () => { await wait(300); await P.page.reload(); await P.page.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.sortable); await wait(300); },
    end: async () => { ok(!P.errors.length, 'no page errors', P.errors.slice(0, 3)); await P.browser.close(); }
  };
  return X;
}
const moved = (l, k, before) => { const a = l.filter(x => x !== k); a.splice(a.indexOf(before), 0, k); return a; };

(async () => {
  if (run(1)) {
    const X = await lifter();
    /* 2.98's sections by tab, as its Edit Sections listed them. */
    const r = await X.ev(() => {
      const L = window.__ironlog;
      const OLD = { today: ['moving', 'session', 'map', 'week', 'injuries', 'coach', 'tiles', 'body'], dash: ['toward', 'exercise', 'records', 'volume', 'consistency', 'body'] };
      let seed = 7; const rnd = n => (seed = (seed * 48271) % 2147483647) % n, mix = l => { const a = [...l]; for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
      const drawn = t => { L.ui.pages = []; L.ui.tab = t; L.render(); return [...document.querySelectorAll('#view > [data-mkey]')].map(e => e.dataset.mkey); };
      const put = (hidden, order) => { const S = L.state.settings; delete S.lay; S.hidden = hidden; S.secOrder = order; L.state = L.normalize(JSON.parse(JSON.stringify(L.state))); return L.state.settings; };
      const first = { today: (put([], {}), drawn('today')), dash: drawn('dash') }, bad = [], keep = [];
      let n = 0, hid = 0;
      for (let i = 0; i < 300; i++) {
        const order = Object.fromEntries(Object.entries(OLD).map(([t, l]) => { let o; do o = mix(l); while (o.join() === l.join()); return [t, o]; })), hidden = ['today', 'dash'].flatMap(t => OLD[t].filter(() => !rnd(4)).map(k => `${t}:${k}`)), s = put(hidden, order);
        for (const t of ['today', 'dash']) {
          const got = drawn(t).filter(k => OLD[t].includes(k)), want = order[t].filter(k => first[t].includes(k) && !hidden.includes(`${t}:${k}`)); n++; hid += hidden.length;
          if (got.join() !== want.join()) bad.push([t, order[t], hidden, got]);
        }
        if (JSON.stringify([s.hidden, s.secOrder.today]) !== JSON.stringify([hidden, order.today])) keep.push([hidden, s.hidden]);
      }
      // Never chosen: the orders a new install started with, and Plan's rows it hid.
      put(['program:schedule', 'program:pvol'], { today: OLD.today, dash: OLD.dash });
      const none = { today: drawn('today').join() === first.today.join(), dash: drawn('dash').join() === first.dash.join() }; L.ui.tab = 'program'; L.render();
      none.plan = !!document.querySelector('#view [data-act="schedOpen"]') && !!document.querySelector('#view [data-act="pvolOpen"]');
      return { n, hid, bad: bad.slice(0, 2), nb: bad.length, keep: keep.slice(0, 1), none, first };
    });
    ok(r.n === 600 && r.hid > 500 && !r.nb, `600 layouts from 2.98, ordered and hidden in every way: Today and Stats open as the lifter had them`, r);
    ok(!r.keep.length, 'and the log keeps them as they were until something is changed', r.keep);
    ok(r.none.today && r.none.dash && r.none.plan, 'the order and the hidden rows a new install used to start with are nobody\'s choice: drawn as new', r.none);
    // Moved by the lifter into exactly the old default: it holds (3.0 took it for the default, so it snapped back).
    await X.go('dash'); await X.tap('#moreLine [data-act="secEdit"]');
    await X.tap('#secList [data-mkey="consistency"] [data-act="secMove"][data-by="-1"]');
    await X.go('dash'); const back = await X.secs();
    ok(back.indexOf('consistency') === back.indexOf('body') - 1, '"Consistency" moved over "Body", an old default order, stays there', back);
    await X.again(); await X.go('dash'); ok((await X.secs()).join() === back.join(), 'and after the app is opened again', await X.secs());
    await X.end();
  }

  if (run(2)) {
    const X = await lifter();
    for (const [t, k, over, wide] of [['today', 'week', 'map', 'map'], ['dash', 'volume', 'exercise', 'records']]) {
      await X.go(t); const a = await X.secs(), title = k => `#view > [data-mkey="${k}"] > summary`;
      // Held and carried over an earlier one.
      await X.into(title(k)); let [x, y] = await X.hold(title(k)); const want = moved(a, k, over); await X.carry(x, y, -9, async () => (await X.secs()).join() === want.join()); await X.drop();
      const b = await X.secs();
      ok(b.join() === want.join(), `${t}: "${k}" held and dragged over "${over}"`, [a, b]); ok(await X.clean(), `${t}: nothing of the drag is left`);
      await X.ev(() => window.__ironlog.render()); ok((await X.secs()).join() === b.join(), `${t}: it stays as the tab is drawn again`, await X.secs());
      ok(await X.ev(([t, k]) => window.__ironlog.state.settings.secOrder[t].includes(k) && window.__ironlog.state.settings.lay === 1, [t, k]), `${t}: kept in the log`);
      // Moved less than its own height and let go: it stays where it was, and the next tap counts (3.0: the page jumped, so it changed places).
      { await X.go(t); await X.into(title(k)); const s0 = await X.secs(), on = await X.opened(), y0 = (await X.at(title(k)))[1]; [x, y] = await X.hold(title(k)); for (const d of [4, 8, 12]) { await X.touch('touchMove', x, y + d); await wait(60); } await wait(200);
        const y1 = await X.ev(k => document.querySelector(`#view > [data-mkey="${k}"] > summary`).getBoundingClientRect(), k).then(r => r.y + Math.min(r.height / 2, 26)); ok(Math.abs(y1 - y0) < 14, `${t}: picked up, "${k}" stays under the finger as the others fold to their titles`, [y0, y1]);
        await X.drop(); ok((await X.secs()).join() === s0.join(), `${t}: moved a little and let go, it stays in its place`, await X.secs());
        await X.tap(title(k), 400); ok((await X.opened()).join() !== on.join(), `${t}: and the next tap opens it`); await X.tap(title(k), 400); }
      // Open, it goes past the others all the same, and is still open.
      await X.go(t); await X.into(title(wide)); if (!(await X.opened()).includes(wide)) await X.tap(title(wide), 400);
      await X.into(title(wide)); [x, y] = await X.hold(title(wide)); await X.carry(x, y, 9, async () => (await X.secs()).at(-1) === wide); await X.drop();
      const c = await X.secs(); ok(c.at(-1) === wide && (await X.opened()).includes(wide), `${t}: "${wide}" open is dragged to the end, still open`, [c, await X.opened()]);
      // A tap, a hold let go where it was, a swipe that starts on a title.
      const q = c.filter(k => k !== 'streak').at(-2), is = async () => (await X.opened()).includes(q); await X.into(title(q)); const o = await is();
      await X.page.locator(title(q)).tap({ position: { x: 90, y: 20 } }); await wait(350); ok(await is() !== o, `${t}: a tap on "${q}" opens or folds it`);
      await X.into(title(q)); await X.hold(title(q), 700); await X.drop(); ok(await is() !== o && (await X.secs()).join() === c.join(), `${t}: held and let go where it was, nothing changes`, await X.secs());
      await X.into(title(q), 500); [x, y] = await X.at(title(q)); await X.touch('touchStart', x, y); for (let i = 1; i <= 10; i++) { await X.touch('touchMove', x, y - i * 14); await wait(12); } await X.drop();
      ok((await X.secs()).join() === c.join() && await X.clean(), `${t}: a swipe that starts on a title moves no section`, await X.secs());
    }
    await X.again(); ok((await X.secs()).at(-1) === 'map', 'Today as it was left, after the app is opened again', await X.secs());
    await X.end();
  }

  if (run(3)) {
    const X = await lifter();
    // What each tab's list holds, by its rows; the tab's own look changes with each switch (tests/r70.js 9).
    for (const [t, name] of [['today', 'Today'], ['program', 'Plan'], ['dash', 'Stats'], ['settings', 'Settings']]) {
      await X.go(t); await X.tap('#moreLine [data-act="secEdit"]');
      const rows = () => X.ev(() => [...document.querySelectorAll('#secList [data-mkey]')].map(e => e.dataset.mkey)), a = await rows();
      ok(await X.ev(() => document.querySelector('#view .ph h2').innerText) .then(h => h.toLowerCase() === name.toLowerCase()) && a.length > 3, `${name}: "Edit Sections" at its foot opens its own list`, a);
      ok(await X.ev(() => { const r = [...document.querySelectorAll('#secList [data-mkey]')], b = (e, by) => e.querySelector(`[data-by="${by}"]`); return b(r[0], -1).disabled && b(r.at(-1), 1).disabled && r.slice(1).every(e => !b(e, -1).disabled) && r.every(e => /^Move .+ (up|down)$/.test(b(e, 1).getAttribute('aria-label'))); }), `${name}: each row has an arrow up and down, off at the ends`);
      await X.tap(`#secList [data-mkey="${a[2]}"] [data-by="-1"]`); await X.tap(`#secList [data-mkey="${a[2]}"] [data-by="-1"]`);
      ok((await rows()).join() === [a[2], a[0], a[1], ...a.slice(3)].join(), `${name}: two taps up put the third first`, await rows());
      ok(await X.ev(k => { const e = document.activeElement; return !!e.closest(`[data-mkey="${k}"]`) && !e.disabled; }, a[2]), `${name}: the focus stays on the row moved`);
      const others = await X.ev(t => JSON.stringify(Object.entries(window.__ironlog.state.settings.secOrder).filter(([k]) => k !== t)), t);
      await X.tap('#view [data-act="secDefault"]'); ok((await rows()).join() === a.join() && await X.ev(t => JSON.stringify(Object.entries(window.__ironlog.state.settings.secOrder).filter(([k]) => k !== t)), t) === others, `${name}: "Default Layout" puts this tab back, and no other`, await rows());
      await X.tap('#toast [data-act="undo"]'); ok((await rows())[0] === a[2], `${name}: Undo takes that back`, await rows()); await X.tap('#view [data-act="secDefault"]');
    }
    // Plan's parts: moved, switched off and back from the foot; its two that hold the plan itself move and never hide.
    await X.go('program'); const place = () => X.ev(() => { const y = s => { const e = document.querySelector(s); return e ? e.getBoundingClientRect().top : null; }; return { days: y('#dayList'), sched: y('#view [data-act="schedOpen"]'), sets: y('#view [data-act="pvolOpen"]'), lib: y('#view [data-sk="program:library"]') }; }), p0 = await place();
    await X.tap('#moreLine [data-act="secEdit"]'); ok(await X.ev(() => ['routine', 'days'].every(k => !document.querySelector(`#secList [data-mkey="${k}"] [role="switch"]`)) && !!document.querySelector('#secList [data-mkey="library"] [role="switch"]')), 'Plan: the routine and its days have no switch, the rest do');
    while (await X.ev(() => document.querySelector('#secList [data-mkey]').dataset.mkey !== 'library')) await X.tap('#secList [data-mkey="library"] [data-by="-1"]', 120);
    await X.tap('#view [data-act="secSwitch"][data-k="program:pvol"]'); await X.go('program'); const p1 = await place();
    ok(p0.lib > p0.days && p1.lib < p1.days && p0.sets != null && p1.sets == null, 'Plan: the library moved over the days, Weekly Sets switched off', [p0, p1]);
    await X.tap('#moreLine [data-act="secShow"][data-k="program:pvol"]'); ok((await place()).sets != null, 'and a tap at the foot brings it back');
    await X.again(); await X.go('program'); { const p = await place(); ok(p.lib < p.days && p.sets != null, 'both kept after the app is opened again', p); }
    await X.end();
  }

  if (run(4)) {
    for (const schedule of ['weekly', 'cycle']) {
      const X = await lifter({ schedule }), days = () => X.ev(() => window.__ironlog.activeRoutine().days.map(d => d.rest ? '-' : d.id));
      await X.go('program'); const a = await days(), ids = a.filter(x => x !== '-'), hd = i => `#dayList .pd[data-did="${ids[i]}"] .pdh`;
      if (!(await X.ev(id => !!document.querySelector(`.pd[data-did="${id}"] ul.items`), ids[0]))) await X.tap(hd(0), 400);
      await X.into(hd(0), 200); const [x, y] = await X.hold(hd(0)); const want = [ids[1], ids[2], ids[0], ...ids.slice(3)].join(); await X.carry(x, y, 9, () => X.ev(w => [...document.querySelectorAll('#dayList .pd')].map(e => e.dataset.did).filter(id => w.includes(id)).join() === w, want)); await X.drop();
      const b = await days(), work = b.filter(x => x !== '-');
      ok(work.join() === want && b.map(x => x === '-').join() === a.map(x => x === '-').join(), `${schedule}: a day held, open, and dropped after the third changes its place; the rest days stay where they were`, [a, b]);
      ok(await X.clean(), `${schedule}: nothing of the drag is left`); ok(/Undo/.test(await X.toast()), `${schedule}: it says so, with Undo`, await X.toast());
      await X.tap('#toast [data-act="undo"]'); ok((await days()).join() === a.join(), `${schedule}: Undo puts the week back`, await days());
      if (schedule === 'cycle') {
        const items = () => X.ev(() => [...document.querySelectorAll('#view ul.items > li')].map(e => e.dataset.uid)), li = i => `#view ul.items > li:nth-child(${i}) .pl`;
        await X.go('program'); if (!(await items()).length) await X.tap(hd(0), 400); const i0 = await items();
        await X.into(li(1)); const [x, y] = await X.hold(li(1)), want = [i0[1], i0[2], i0[0], ...i0.slice(3)].join(); await X.carry(x, y, 9, async () => (await items()).join() === want); await X.drop(); const i1 = await items();
        ok(i0.length > 3 && i1.join() === want, 'an exercise held by its name changes its place in the day', [i0, i1]);
        ok(await X.ev(u => window.__ironlog.activeRoutine().days.some(d => d.items.map(i => i.uid).join() === u.join()), i1), 'and in the plan');
      }
      await X.end();
    }
  }

  if (run(5)) {
    const X = await lifter(), plan = id => X.ev(id => window.__ironlog.activeRoutine().days.find(d => d.id === id).items.map(i => i.exId), id);
    await X.go('program'); const ids = await X.ev(() => window.__ironlog.activeRoutine().days.filter(d => !d.rest).map(d => d.id));
    if (!(await X.ev(id => !!document.querySelector(`.pd[data-did="${id}"] ul.items`), ids[0]))) await X.tap(`.pd[data-did="${ids[0]}"] .pdh`, 400);
    await X.into('#view [data-sk="program:library"] > summary'); await X.tap('#view [data-sk="program:library"] > summary', 400);
    // The nth lift of the library that neither day has.
    const lib = n => X.ev(([n, ids]) => { const has = window.__ironlog.activeRoutine().days.filter(d => ids.includes(d.id)).flatMap(d => d.items.map(i => i.exId)); return [...document.querySelectorAll('#bLib .lb')].map(e => e.dataset.ex).filter(x => !has.includes(x))[n]; }, [n, ids.slice(0, 2)]), row = i => `#bLib .lb[data-ex="${i}"]`, see = async s => { await X.ev(s => document.querySelector(s).scrollIntoView({ block: 'center' }), s); await wait(200); };
    // Into the open day, over its second exercise.
    const a = await plan(ids[0]), one = await lib(1); await see(row(one)); let [x, y] = await X.hold(row(one));
    await X.carry(x, y, -9, () => X.ev(() => !!document.querySelector('#view ul.items > li:nth-child(1) + .lb')), () => X.ev(() => { const r = document.querySelector('#view ul.items > li').getBoundingClientRect(); return r.top > 150 ? r.bottom : null; })); await X.drop();
    const b = await plan(ids[0]); ok(b.join() === [a[0], one, ...a.slice(1)].join(), 'a lift held in the library lands in the open day where it was let go', [a, b, one]);
    ok(await X.clean() && await X.ev(() => [...document.querySelectorAll('#bLib .lb')].every(e => e.dataset.ex)), 'the library keeps its row and nothing of the drag is left'); ok(/added to .*Undo/.test(await X.toast()), 'it says so, with Undo', await X.toast());
    await X.tap('#toast [data-act="undo"]'); ok((await plan(ids[0])).join() === a.join(), 'Undo takes it out', await plan(ids[0]));
    // Onto a folded day.
    const c = await plan(ids[1]), two = await lib(0); await see(row(two)); [x, y] = await X.hold(row(two)); await X.carry(x, y, -9, () => X.ev(id => !!document.querySelector(`.pd[data-did="${id}"] > .lb`), ids[1]), () => X.ev(id => { const r = document.querySelector(`.pd[data-did="${id}"] .pdh`).getBoundingClientRect(); return r.top > 150 ? (r.top + r.bottom) / 2 : null; }, ids[1])); await X.drop();
    const d = await plan(ids[1]); ok(d.join() === [...c, two].join() && await X.ev(id => !!document.querySelector(`.pd[data-did="${id}"] ul.items`), ids[1]), 'dropped on a folded day it is added last, and that day opens', [c, d]);
    // Let go where it was, and carried nowhere.
    const e = JSON.stringify([await plan(ids[0]), await plan(ids[1])]); await see(row(two)); await X.hold(row(two), 700); await X.drop();
    ok(JSON.stringify([await plan(ids[0]), await plan(ids[1])]) === e && await X.ev(() => !window.__ironlog.ui.modal), 'held and let go where it was, nothing is added or opened');
    await X.end();
  }

  if (run(6)) {
    const X = await lifter(), tab = async t => X.tap(`#tabs button[data-tab="${t}"]`, 300), sum = k => `#view [data-sk="${k}"] > summary`;
    ok((await X.opened()).join() === 'session', 'to begin with only Workout Preview is open', await X.opened());
    await wait(300); const log = await X.ev(() => __stored()); await X.tap(sum('today:map'), 350); await X.tap(sum('today:session'), 350); await tab('dash'); await X.tap(sum('dash:records'), 350);
    await X.again(); await tab('today'); ok((await X.opened()).join() === 'map', 'Today opens as it was left: the map open, the preview folded', await X.opened()); await tab('dash'); ok((await X.opened()).join() === 'records', 'and so does Stats', await X.opened());
    ok(await X.ev(() => __stored()) === log, 'on this phone alone: the log holds none of it');
    // What the app opens to show something is not the lifter's.
    await X.tap(sum('dash:records'), 350); await tab('today'); await X.ev(() => window.__ironlog.ACT.goDash({ dataset: { sec: 'volume' } })); await wait(400); ok((await X.opened()).includes('volume'), 'a link to Muscles opens it');
    await X.again(); await tab('dash'); ok(!(await X.opened()).length, 'and the next day it is folded, as the lifter left it', await X.opened());
    await X.ev(() => window.__ironlog.ACT.layoutDefault({ dataset: {} })); await tab('today'); ok((await X.opened()).join() === 'session', '"Default Layout" folds them as on a new phone', await X.opened());
    await X.end();
  }
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL the suite stopped:', e.message.slice(0, 700)); process.exit(1); });
