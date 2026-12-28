// What a day was, is or will be (3.0): one state (due.ts dayStatesIn) and one set of words (display.ts daySaid), on the
// week bar, in This Week and in the calendar. Before, each screen worked the day out for itself: a missed Monday read
// "missed" in the bar and "Nothing logged" in the list under it, and so did a rest day and a workout let go.
//   1  Weeks worked out by hand, each day's words, read off all three screens as a lifter would.
//   2  Pick for Me calls the workout Today offers the planned one, one that moved on included.
//   3  Random weeks: the three screens agree, no workout is lost, doubled or moved to a day before its own, and today's is the
//      one Today offers.
//   4  Today's messages (notices.ts): a workout not done in full for three weeks, back after weeks away, and a day already
//      trained, each with its buttons.
// DAYS_ONLY=1,3 runs some sections.
const { open } = require('./h');
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 900) : ''); } else console.log('ok  ', m); return !!c; };
const FILE = process.argv[2] || 'index.html';
const ONLY = process.env.DAYS_ONLY ? process.env.DAYS_ONLY.split(',') : null;
const run = n => !ONLY || ONLY.includes(String(n));
const addD = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const MON = '2026-12-07', W = i => addD(MON, i);
const NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const EX = ['bench', 'backSquat', 'bbRow', 'ohp', 'dbCurl', 'legPress'];
// A routine on fixed weekdays from its days' names: null a rest day, "Push+Pull" two workouts in a day.
const routine = names => ({ id: 'R', name: 'Plan', schedule: 'weekly', days: names.map((n, i) => {
  if (!n) return { id: 'd' + i, name: 'Rest', rest: true, items: [] };
  const [a, b] = n.split('+'), it = (k, pm) => ({ uid: `u${i}${k}`, exId: EX[(i + k) % EX.length], sets: 3, repMin: 6, repMax: 10, rir: 2, rest: 120, ss: null, ...(pm ? { pm: true } : {}) });
  return { id: 'd' + i, name: a, items: b ? [it(0), it(1, true)] : [it(0)], ...(b ? { pmName: b } : {}) };
}) });
let N = 0;
const sess = (R, i, on, part) => ({ id: 's' + ++N, date: on, t: Date.parse(on + 'T18:00:00Z') + N, routineId: 'R', dayId: 'd' + i, dayName: part === 2 ? R.days[i].pmName : R.days[i].name, ...(part === 2 ? { part: 2 } : {}), ex: [{ exId: R.days[i].items[part === 2 ? 1 : 0].exId, sets: [1, 2, 3].map(() => ({ w: 60, r: 8, rir: null, done: true })) }] });
const skip = (i, on) => ({ id: `${on}:R:d${i}:1`, k: 'skip', on, r: 'R', day: 'd' + i, t: 1 });
const BEFORE = R => R.days.map((d, i) => (d.rest ? null : sess(R, i, W(i - 7)))).filter(Boolean);
// The lifter's log on a day, on the one page.
const be = (P, R, today, more) => P.page.evaluate(([R, today, more]) => {
  const L = window.__ironlog, S = L.state;
  window.__setClock(today + 'T10:00:00');
  Object.assign(S.settings, { onboarded: true, unit: 'lb' });
  Object.assign(S, { routines: [R], activeRoutineId: 'R', sessions: [], cardio: [], measurements: [], injuries: [], breaks: [], draft: null }, more);
  L.state = L.normalize(S); Object.assign(L.ui, { todayDay: null, todayPart: null, todayAt: null, modal: null, tab: 'today' });
  L.invalidate(); L.saveNow(); L.render();
}, [R, today, more]);
// The three screens' words for each day of this week, without the tail that says what a tap does.
const read = P => P.page.evaluate(() => {
  const L = window.__ironlog, out = {};
  const cut = s => (s || '').replace(/\s+/g, ' ').replace(/^[^:]*:\s*/, '').replace(/\. (Open|Tap|Log|Choose)[^.]*$/, '');
  L.ui.tab = 'today'; L.render();
  out.bar = [...document.querySelectorAll('#wkbar .w')].map(b => cut(b.getAttribute('aria-label')));
  document.querySelectorAll('#view details').forEach(d => { d.open = true; }); L.render();
  out.list = [...document.querySelectorAll('.wkdays .wkday')].map(b => b.querySelector('.wkday-n').textContent.replace(/\s+/g, ' ').trim());
  const cur = L.weekStart(L.today());
  L.openModal({ kind: 'calendar', ym: L.today().slice(0, 7) });
  out.cal = [...document.querySelectorAll('#modal .cal-g .cd')].filter(b => { const d = `${L.today().slice(0, 7)}-${b.querySelector('.n').textContent.padStart(2, '0')}`; return d >= cur && d <= L.addDays(cur, 6); }).map(b => cut(b.getAttribute('aria-label')));
  L.ui.modal = null; L.render();
  return out;
});
const NONE = { bar: 'nothing planned', list: '–', cal: '' };

(async () => {
  const P = await open(FILE, { clock: MON + 'T10:00:00' });
  const FB = routine(['Full Body A', null, 'Full Body B', null, 'Full Body C', null, null]);
  const SIX = routine(['Push', 'Pull', 'Legs', 'Push 2', 'Pull 2', 'Legs 2', null]);
  const LAST = routine(['Full Body A', null, 'Full Body B', null, null, null, 'Full Body C']);
  const ALL = routine(['A', 'B', 'C', 'D', 'E', 'F', 'G']);
  const TWO = routine(['Push+Arms', null, 'Legs', null, 'Pull', null, null]);
  if (run(1)) {
    const R = 'Rest day';
    const cases = [
      ['on plan, Wednesday', FB, 2, [...BEFORE(FB), sess(FB, 0, W(0))], {}, ['Full Body A, done', R, 'Full Body B, today', R, 'Full Body C', R, R]],
      ['Wednesday missed, now Friday: it moved to today, and Friday\'s own to Saturday', FB, 4, [...BEFORE(FB), sess(FB, 0, W(0))], {}, ['Full Body A, done', R, 'Moved to Friday', R, 'Full Body B, today', 'Full Body C, from Friday', R]],
      ['the same, Wednesday\'s let go', FB, 4, [...BEFORE(FB), sess(FB, 0, W(0))], { breaks: [skip(2, W(4))] }, ['Full Body A, done', R, 'Full Body B, skipped', R, 'Full Body C, today', R, R]],
      ['Monday missed, now Wednesday: the rest day between stays one', FB, 2, BEFORE(FB), {}, ['Moved to Wednesday', R, 'Full Body A, today', R, 'Full Body B, from Wednesday', 'Full Body C, from Friday', R]],
      ['Wednesday\'s done on Tuesday', FB, 2, [...BEFORE(FB), sess(FB, 0, W(0)), sess(FB, 2, W(1))], {}, ['Full Body A, done', 'Full Body B, done', 'Full Body B, done Tuesday', R, 'Full Body C', R, R]],
      ['two missed, now Friday: only today\'s is said as moved', FB, 4, BEFORE(FB), {}, ['Moved to Friday', R, 'Full Body B, still to do', R, 'Full Body A, today', 'Full Body B, from Wednesday', 'Full Body C, from Friday']],
      ['six days a week, Monday missed: each moves on by one, the last to Sunday', SIX, 1, BEFORE(SIX), {}, ['Moved to Tuesday', 'Push, today', 'Pull, from Tuesday', 'Legs, from Wednesday', 'Push 2, from Thursday', 'Pull 2, from Friday', 'Legs 2, from Saturday']],
      ['the last day of the week, an earlier one missed: today\'s own stays today beside it', LAST, 6, [...BEFORE(LAST), sess(LAST, 0, W(0))], {}, ['Full Body A, done', R, 'Moved to Sunday', R, R, R, 'Full Body B, today; Full Body C, today']],
      ['the same with the earlier one done today: the week is over, and nothing more is asked', LAST, 6, [...BEFORE(LAST), sess(LAST, 0, W(0)), sess(LAST, 2, W(6))], {}, ['Full Body A, done', R, 'Full Body B, done Sunday', R, R, R, 'Full Body B, done']],
      ['every day trained, two missed: the last days keep their own beside what moved there', ALL, 5, [...BEFORE(ALL), ...[0, 1, 2].map(i => sess(ALL, i, W(i)))], {}, ['A, done', 'B, done', 'C, done', 'Moved to Saturday', 'E, still to do', 'D, today; F, today', 'E, from Friday; G']],
      ['two workouts in a day, the first done', TWO, 0, [...BEFORE(TWO), sess(TWO, 0, W(0))], {}, ['Push, done; Arms, today', R, 'Legs', R, 'Pull', R, R]],
      ['two workouts in a day, ahead', TWO, 0, BEFORE(TWO), {}, ['Push, today; Arms, today', R, 'Legs', R, 'Pull', R, R]],
      ['just begun, on Wednesday: nothing was missed', FB, 2, [], {}, ['Nothing logged', R, 'Full Body A, today', R, 'Full Body B, from Wednesday', 'Full Body C, from Friday', R]],
      ['a lighter week, and cardio', FB, 2, [...BEFORE(FB), sess(FB, 0, W(0))], { breaks: [{ id: W(1), k: 'deload', from: W(1), to: W(6) }], cardio: [{ id: 'c1', date: W(1), type: 'Bike', min: 30 }] }, ['Full Body A, done', 'Rest day, cardio 30 min', 'Full Body B, today, lighter', R, 'Full Body C, lighter', R, R]],
      ['resting from today', FB, 2, [...BEFORE(FB), sess(FB, 0, W(0))], { breaks: [{ id: W(2), k: 'rest', from: W(2), to: W(4) }] }, ['Full Body A, done', R, 'Resting', 'Resting', 'Resting', R, R]],
    ];
    for (const [what, rt, day, sessions, more, want] of cases) {
      await be(P, rt, W(day), { sessions, ...more });
      const got = await read(P);
      for (const at of ['bar', 'list', 'cal'])
        ok(JSON.stringify(got[at]) === JSON.stringify(want), `1. ${what}: ${{ bar: 'the week bar', list: 'This Week', cal: 'the calendar' }[at]}`, { got: got[at], want });
    }
  }
  if (run(2)) {
    // Monday's Push not done, today Tuesday: Today offers Push, so that is the one the plan asks for, not Tuesday's Pull.
    await be(P, SIX, W(1), { sessions: BEFORE(SIX) });
    const r = await P.page.evaluate(() => { const L = window.__ironlog; const rk = L.rankDays(); L.ui.tab = 'today'; L.render(); return { card: document.querySelector('.hero h2').textContent.trim(), planned: rk.rows.filter(x => x.plan).map(x => [x.day.name, L.dayWhy(x)[0]]) }; });
    ok(r.card === 'Push' && JSON.stringify(r.planned) === JSON.stringify([['Push', 'Moved from Monday']]), '2. Pick for Me calls the workout that moved on the planned one, as Today does', r);
    await be(P, SIX, W(1), { sessions: [...BEFORE(SIX), sess(SIX, 0, W(0))] });
    const q = await P.page.evaluate(() => { const L = window.__ironlog; const rk = L.rankDays(); return rk.rows.filter(x => x.plan).map(x => [x.day.name, L.dayWhy(x)[0]]); });
    ok(JSON.stringify(q) === JSON.stringify([['Pull', 'Planned today']]), "2. and today's own when nothing is behind", q);
    await be(P, SIX, W(1), { sessions: [...BEFORE(SIX), sess(SIX, 0, W(0)), sess(SIX, 1, W(1))] });
    const a = await P.page.evaluate(() => { const L = window.__ironlog; const rk = L.rankDays(); return rk.rows.filter(x => x.plan).map(x => [x.day.name, L.dayWhy(x)[0]]); });
    ok(JSON.stringify(a) === JSON.stringify([['Legs', 'Planned Wednesday']]), '2. and the next one, by its day, once today\'s is done', a);
  }
  if (run(3)) {
    let seed = 20261227; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    const bad = []; let weeks = 0;
    for (let k = 0; k < 120; k++) {
      const names = NAMES.map((_, i) => (rnd() < 0.35 ? null : rnd() < 0.15 ? `W${i}+X${i}` : `W${i}`)), R = routine(names);
      if (names.every(n => !n)) continue;
      const day = Math.floor(rnd() * 7), sessions = BEFORE(R), breaks = [], done = new Set();
      for (let on = 0; on <= day; on++) { // what the lifter did each day: the workout due, another of the week's, nothing, or let one go
        const open = names.flatMap((n, i) => (n ? n.split('+').map((_, p) => [i, p + 1]) : [])).filter(x => !done.has(x.join()));
        const x = rnd() < 0.55 && open.length ? open[Math.floor(rnd() * Math.min(3, open.length))] : null;
        if (x) { sessions.push(sess(R, x[0], W(on), x[1])); done.add(x.join()); }
        else if (rnd() < 0.12 && open.length && open[0][1] === 1) { breaks.push(skip(open[0][0], W(on))); done.add(open[0].join()); }
      }
      if (day < 6 && rnd() < 0.15) breaks.push({ id: W(day + 1), k: 'rest', from: W(day + 1), to: W(day + 1) });
      await be(P, R, W(day), { sessions, breaks });
      weeks++;
      const got = await read(P);
      const st = await P.page.evaluate(() => { const L = window.__ironlog, c = L.weekStart(L.today()), R = L.activeRoutine(), o = L.offeredDay(R); return { days: L.dayStates(c, L.addDays(c, 6)).map(s => ({ at: s.at, done: s.done.length, rest: s.rest, due: s.due.map(x => [x.di, x.part]) })), offer: o.offer && [o.di, o.part, o.offer.kind], todo: L.weekSlots(R).filter(x => !x.doneOn).map(x => [x.di, x.part]) }; });
      const what = { names, day, sessions: sessions.slice(BEFORE(R).length).map(x => [x.date.slice(8), x.dayName]), breaks: breaks.map(b => [b.k, b.id.slice(8, 10)]) };
      if (JSON.stringify(got.bar.map(x => (x === 'nothing planned' ? '–' : x))) !== JSON.stringify(got.list)) bad.push(['the bar and This Week differ', what, got]);
      got.cal.forEach((x, i) => { if (x !== got.bar[i]) bad.push(['the calendar and the bar differ', what, x, got.bar[i]]); });
      const due = st.days.flatMap((s, i) => s.due.map(x => [...x, i]));
      if (new Set(due.map(x => x[0] + ',' + x[1])).size !== due.length) bad.push(['a workout due twice', what, due]);
      if (due.some(([di, , i]) => di > i)) bad.push(['a workout before its own day', what, due]);
      if (due.some(([di, part]) => !st.todo.some(t => t[0] === di && t[1] === part))) bad.push(['one done or let go is due', what, due]);
      if (st.days.some(s => (s.at === 'past' || s.rest === 'taken') && s.due.length)) bad.push(['one due on a day gone by, or a rest day', what, due]);
      const now = st.days[day];
      if (!now.done && st.offer && st.offer[2] !== 'ahead' && JSON.stringify(now.due[0]) !== JSON.stringify(st.offer.slice(0, 2))) bad.push(["today's is not the one Today offers", what, now, st.offer]);
      // One planned on today or later is never left out: it moves on, or stays on its own day. Today's own, until a workout is done today.
      const taken = st.days.map(z => z.rest === 'taken');
      if (st.todo.some(t => (t[0] > day || (t[0] === day && !now.done)) && !taken[t[0]] && !due.some(x => x[0] === t[0] && x[1] === t[1]))) bad.push(["today's own or a later one falls nowhere", what, due, st.todo]);
      // Room for every one still to do: none is left out while a day after today is free.
      if (due.length < st.todo.length && st.days.some((s, i) => i > day && s.rest === 'plan' && !st.days.slice(i + 1).some(z => z.due.length) && st.todo.some(t => t[0] <= i && !due.some(x => x[0] === t[0] && x[1] === t[1])))) bad.push(['one left out with a free day after', what, due, st.todo]);
    }
    ok(!bad.length && weeks > 100, `3. ${weeks} random weeks: the screens agree, and every workout still to do falls once, on or after its own day`, bad.slice(0, 2));
  }
  if (run(4)) {
    // The calendar the parts above read is closed, as a tap on its X closes it.
    await P.page.evaluate(() => { const L = window.__ironlog; L.openModal({ kind: 'menu' }); L.ACT.mClose(); });
    const text = sel => P.page.evaluate(s => { const e = document.querySelector(s); return e && e.innerText.replace(/\s+/g, ' ').trim(); }, sel);
    const tap = async sel => { await P.page.click(sel); await P.page.waitForTimeout(120); };
    // The card's message; the one-line offers (an account, the app, a photo) are tests/accounts.js's.
    const msg = () => P.page.evaluate(() => { const n = document.querySelector('#notice:not(.one)'); return n && { title: n.querySelector('.t b').textContent, line: n.querySelector('.t').innerText.replace(/\s+/g, ' ').trim(), go: [...n.querySelectorAll('.bs button')].map(b => b.textContent.trim()) }; });
    const card = () => P.page.evaluate(() => { const h = document.querySelector('.hero'), t = s => { const e = h.querySelector(s); return e && e.innerText.replace(/\s+/g, ' ').trim(); }; return { eye: t('.eyebrow').toLowerCase(), title: t('h2').toLowerCase(), said: t('p.muted'), next: t('.nxt'), go: [...h.querySelectorAll('.btn')].filter(b => !b.closest('.nxt, #notice')).map(b => b.textContent.trim()) }; });
    // A workout of the week not done in full for three weeks, on another workout's day.
    const UL = routine(['Upper A', 'Lower A', null, 'Upper B', 'Lower B', null, null]);
    const weeks = (lastB, more = []) => [...[-28, -21, -14, -7].flatMap(w => [0, 1, 4].map(i => sess(UL, i, W(w + i)))), sess(UL, 3, W(lastB)), ...more];
    const cut = on => { const s = sess(UL, 3, on); s.ex[0].sets = s.ex[0].sets.slice(0, 1); return s; };
    await be(P, UL, W(0), { sessions: weeks(-21, [cut(W(-4))]) });
    const said = await msg(), before = await card();
    ok(before.title === 'upper a' && said && said.line === 'Last full Upper B: 3 weeks ago Do it today?' && said.go.join() === 'Do Upper B', "4. a workout not done in full for three weeks, once cut short since: said on another's day, with its button", { before, said });
    await tap('#notice [data-act="todayOwn"]');
    const its = await card();
    ok(its.title === 'upper b' && its.go.includes('Start Workout') && !(await msg()), "4. its button puts it on today's card, ready to start", { its, msg: await msg() });
    await be(P, UL, W(0), { sessions: weeks(-20, [cut(W(-4))]) });
    ok(!(await msg()), '4. a day short of three weeks, nothing is said', await msg());
    await be(P, UL, W(0), { sessions: weeks(-21, [sess(UL, 3, W(-4))]) });
    ok(!(await msg()), '4. nor once it was done in full', await msg());
    // Put off with its X: two weeks.
    const LEFT = { sessions: weeks(-21) };
    await be(P, UL, W(0), LEFT);
    await tap('#notice [aria-label="Not Now"]');
    const off = [await msg()];
    await be(P, UL, W(7), { sessions: [...LEFT.sessions, ...[0, 1, 4].map(i => sess(UL, i, W(i)))] }); off.push(await msg());
    await be(P, UL, W(14), { sessions: [...LEFT.sessions, ...[0, 1, 4, 7, 8, 11].map(i => sess(UL, i % 7, W(i)))] });
    const again = await msg();
    ok(!off[0] && !off[1] && again && again.title === 'Last full Upper B: 5 weeks ago', '4. put off, it is quiet for two weeks and then says so again', { off, again });

    // Back after four weeks: how long it was, and one tap that marks it as rest.
    const AWAY = { sessions: [-49, -42, -35].flatMap(w => [0, 2, 4].map(i => sess(FB, i, W(w + i)))).concat(sess(FB, 0, W(-28))) };
    await be(P, FB, W(0), AWAY);
    const gap = await msg();
    ok(gap && gap.line === '4 weeks since your last workout Did you train and not log it?' && gap.go.join() === 'I Rested,Log a Workout', '4. back after four weeks, Today says how many, and asks', gap);
    ok(!(await text('.strk')), '4. and says nothing of the streak until that is answered', await text('.strk'));
    const breaks = () => P.page.evaluate(() => (window.__ironlog.state.breaks || []).map(b => [b.k, b.from, b.to]));
    await tap('#notice [data-act="gapRested"]');
    const rested = { breaks: await breaks(), msg: await msg(), streak: await text('.strk') };
    ok(JSON.stringify(rested.breaks) === JSON.stringify([['rest', W(-27), W(-1)]]) && !rested.msg && /streak is kept/.test(rested.streak), '4. "I Rested" marks every day since as rest in one tap, and the streak is kept', rested);
    await tap('#toast [data-act="undo"]');
    ok(!(await breaks()).length && JSON.stringify(await msg()) === JSON.stringify(gap), '4. Undo takes it back, and Today asks again', { breaks: await breaks(), msg: await msg() });

    // Trained today: the day's own card, and the next workout under its own day.
    await be(P, FB, W(0), { sessions: [...BEFORE(FB), sess(FB, 0, W(0))] });
    const done = await card();
    ok(/^mon.*· done$/.test(done.eye) && done.title === 'full body a' && done.said === '3 sets' && done.go.join() === 'See Workout,Train Again', "4. a day already trained has its own card: what was done, \"See Workout\" and \"Train Again\"", done);
    ok(/^next, wednesday full body b .*start now$/i.test(done.next), '4. the next workout is a line under it with its own day, not under today\'s date', done.next);
    await tap('.hero [data-act="wkOpen"]');
    ok(/Full Body A/i.test(await text('#view')) && /60/.test(await text('#view')), '4. "See Workout" opens it', (await text('#view')).slice(0, 200));
    await be(P, FB, W(0), { sessions: [...BEFORE(FB), sess(FB, 0, W(0))] });
    await tap('.hero [data-act="startAltOpen"]');
    ok(/Full Body A/.test(await text('#modal')) && !(await P.page.evaluate(() => window.__ironlog.state.draft)), '4. "Train Again" asks what to train, and starts nothing by itself', (await text('#modal') || '').slice(0, 300));
    await P.page.evaluate(() => window.__ironlog.ACT.mClose());
  }
  ok(!P.errors.length, 'no page errors', P.errors);
  await P.browser.close();
  console.log(fails.length ? `\n${fails.length} FAILED` : '\nALL PASS');
  process.exit(fails.length ? 1 : 0);
})();
