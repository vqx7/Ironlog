// When a ready-made routine is trained (2.97, NEW-419): picking one asks which weekdays, or none. Every ready-made
// routine is driven through the picker by taps. The rule: on set days each workout keeps its weekday whatever day it was
// done on last week; with no set days the next workout waits until the lifter trains.
const { open } = require('./h');

const fails = [];
const ok = (c, m, x) => {
  console.log(c ? 'ok  ' : 'FAIL', m, c || x === undefined ? '' : JSON.stringify(x).slice(0, 900));
  if (!c) fails.push(m);
};
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
/** A repeatable stream of numbers from 0 to 1. */
const stream = seed => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
};
/** n of the seven weekdays, in order. */
const someDays = (u, n) => {
  const all = [0, 1, 2, 3, 4, 5, 6];
  while (all.length > n) all.splice(Math.floor(u() * all.length), 1);
  return all;
};
const file = process.argv[2] || 'index.html';
const MONDAY = '2026-12-07';
const dayOf = n => {
  const d = new Date(MONDAY + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** A new phone on a date with every ready-made routine listed: the first page's "Pick a Routine", then "All Nine Routines" (3.0; 2.98 had one sheet of them). */
async function picker(date, size = [390, 844]) {
  const P = await open(file, { clock: `${date}T10:00:00`, realStarter: true, touch: true });
  await P.page.setViewportSize({ width: size[0], height: size[1] });
  await P.page.click('#view [data-act="obDays"]');
  await P.page.click('#obPage [data-act="obAll"]');
  await P.page.waitForSelector('#obPage [data-act="tplPick"]');
  return P;
}
/** The weekday step as drawn: the days on, the line under them, and whether its first button can be tapped. */
const step = page =>
  page.evaluate(() => {
    const m = document.querySelector('#modal');
    const set = m && m.querySelector('[data-act="whenSet"]');
    // 3.0: the sheet is titled by the routine and asks under it; the line that counts the days picked is over the plan.
    return set && { title: m.querySelector('.gl').textContent.trim(), on: [...m.querySelectorAll('[data-act="whenDay"]')].flatMap((b, i) => (b.getAttribute('aria-pressed') === 'true' ? [i] : [])), said: [m.querySelector('[role="status"]').innerText, ...[...m.querySelectorAll('#whenPlan .nav .a b')].map(b => b.textContent.trim())].join('\n'), ready: !set.disabled };
  });
/** Taps the step's days until exactly `want` are on. */
async function setDays(page, want) {
  const now = (await step(page)).on;
  for (let i = 0; i < DAYS.length; i++) if (now.includes(i) !== want.includes(i)) await page.click(`#modal [data-act="whenDay"][data-d="${i}"]`);
}
const routine = page =>
  page.evaluate(() => {
    const L = window.__ironlog, R = L.activeRoutine();
    return { schedule: R.schedule, name: R.name, days: R.days.map(d => [d.name, !!d.rest, d.items.length]), n: L.state.routines.length };
  });
const hero = page => page.evaluate(() => document.querySelector('#view .hero').innerText.replace(/\s+/g, ' '));

(async () => {
  const u = stream(419);
  const T = await picker(MONDAY);
  const plans = await T.page.evaluate(() =>
    window.__ironlog.TEMPLATES.filter(t => !t.hidden).map(t => {
      const r = window.__ironlog.routineFromTemplate(t.key);
      return { k: t.key, len: r.days.length, work: r.days.filter(d => !d.rest).map(d => d.name), at: r.days.flatMap((d, i) => (d.rest ? [] : [i])) };
    })
  );
  await T.browser.close();
  const week = plans.filter(p => p.len === 7);
  ok(week.length >= 7 && plans.some(p => p.len !== 7), '1. the ready-made routines hold both kinds, ones a week long and one that isn\'t', plans.map(p => [p.k, p.len]));

  // ---- 1. Each one asks, with its own days on, and keeps the workouts on the days chosen.
  for (const p of week) {
    const { browser, page, errors } = await picker(MONDAY);
    await page.click(`#obPage [data-act="tplPick"][data-k="${p.k}"]`);
    await page.waitForTimeout(80);
    const first = await step(page);
    ok(first && first.title === 'When Do You Train?' && first.ready && first.on.join() === p.at.join() && p.at.every((d, i) => first.said.includes(`${DAYS[d]}: ${p.work[i]}`)), `1. ${p.k}: asks when you train, its usual days on and each workout named beside its day`, first);
    const want = someDays(u, p.work.length);
    if (first) await setDays(page, want);
    await page.click('#modal [data-act="whenSet"]', { timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(120);
    const r = await routine(page);
    const names = r.days.map(d => d[0]);
    ok(r.schedule === 'weekly' && r.n === 1 && r.days.length === 7 && r.days.every((d, i) => d[1] === !want.includes(i) && (d[1] ? d[2] === 0 : d[2] > 0)) && want.map(d => names[d]).join() === p.work.join(), `1. ${p.k} on ${want.map(d => DAYS[d]).join(', ')}: its workouts in their order on those days, rest on the others`, { want, r });
    // ---- 2. Late workouts: each of a week's done on any later day of it, the next week starts where it should.
    const late = await page.evaluate(
      ([first, seedDays]) => {
        const L = window.__ironlog, R = L.activeRoutine();
        const on = R.days.flatMap((d, i) => (d.rest ? [] : [i]));
        L.state.sessions = on.map((di, i) => {
          const at = seedDays[i], d = R.days[di];
          return { id: 'l' + i, date: at, dayIdx: di, dayId: d.id, dayName: d.name, routineId: R.id, notes: '', ex: d.items.map(it => ({ exId: it.exId, rr: [+it.repMin, +it.repMax], ps: +it.sets, sets: Array.from({ length: +it.sets }, () => ({ w: 40, r: +it.repMin, rir: null, done: true })) })) };
        });
        L.state = L.normalize(L.state);
        L.invalidate();
        L.save && L.save();
        return { first, n: L.state.sessions.length };
      },
      [want[0], want.map((d, i) => dayOf(Math.max(d, 7 - want.length + i)))]
    );
    const next = await page.evaluate(
      ([d]) => {
        const L = window.__ironlog, R = L.activeRoutine();
        const wd = R.days.findIndex(x => !x.rest);
        return { wd, name: R.days[wd].name, d };
      },
      [dayOf(7 + want[0])]
    );
    await page.clock.setFixedTime(new Date(`${next.d}T10:00:00`)).catch(() => {});
    await page.evaluate(() => { const L = window.__ironlog; L.invalidate(); L.ui.tab = 'today'; L.render(); });
    const h = await hero(page);
    const eye = new RegExp(`${DAYS[want[0]]} Dec ${+next.d.slice(-2)}`, 'i');
    ok(late.n === want.length && eye.test(h) && new RegExp(next.name.replace(/[^\w ]/g, '.'), 'i').test(h) && /Today/i.test(h) && !/rest today|Carried over|Next up/i.test(h), `2. ${p.k}: every workout done late one week, and ${DAYS[want[0]]} of the next still opens ${next.name}`, h);
    ok(!errors.length, `2. ${p.k}: no page errors`, errors);
    await browser.close();
  }

  // ---- 3. No set days, and a routine that can't have them.
  for (const p of [week[0], plans.find(q => q.len !== 7)]) {
    const { browser, page } = await picker(MONDAY);
    await page.click(`#obPage [data-act="tplPick"][data-k="${p.k}"]`);
    await page.waitForTimeout(80);
    const asked = await step(page);
    ok(p.len === 7 ? !!asked : !asked, p.len === 7 ? `3. ${p.k} asks` : `3. ${p.k}, every other day, has no weekdays to keep and doesn't ask`, asked);
    // 3.0: one with no weekdays to keep shows what it is, with "Use This Routine", the same button as "No Set Days".
    await page.click('#modal [data-act="whenAny"]');
    await page.waitForTimeout(120);
    const r = await routine(page);
    ok(r.schedule === 'cycle' && r.days.length === p.len && r.days.filter(d => !d[1]).map(d => d[0]).join() === p.work.join(), `3. ${p.k} with no set days: the rotation as it was, the next workout waiting`, r);
    await browser.close();
  }

  // ---- 4. The step itself: as many days as workouts, on the smallest phone.
  {
    const { browser, page } = await picker(MONDAY, [320, 568]);
    const p = week.find(q => q.k === 'ul4');
    await page.click(`#obPage [data-act="tplPick"][data-k="ul4"]`);
    await page.waitForTimeout(80);
    if (await step(page)) {
      await page.click('#modal [data-act="whenDay"][data-d="1"]');
      const three = await step(page);
      ok(!three.ready && /Pick 4 days\. 3 picked\./.test(three.said), '4. with a day off, it says how many to pick and waits', three);
      await page.click('#modal [data-act="whenDay"][data-d="5"]');
      await page.click('#modal [data-act="whenDay"][data-d="6"]');
      const five = await step(page);
      ok(!five.ready && /5 picked/.test(five.said), '4. nor with one too many', five);
      const box = await page.evaluate(() => {
        const m = document.querySelector('#modal .sheet');
        const b = [...m.querySelectorAll('button')].map(x => { const r = x.getBoundingClientRect(); return [x.innerText || x.getAttribute('aria-label'), Math.round(r.width), Math.round(r.height), r.left >= 0 && r.right <= innerWidth, (() => { const t = document.createRange(); t.selectNodeContents(x); const w = t.getBoundingClientRect(); return w.left >= r.left + 1 && w.right <= r.right - 1; })()]; });
        return { wide: m.scrollWidth > m.clientWidth, b };
      });
      ok(!box.wide && box.b.every(x => x[2] >= 40 && x[3] && x[4]), '4. on a 320 px phone every button is whole and tall enough to tap', box);
    } else ok(false, '4. the step opens', p);
    await browser.close();
  }

  // ---- 5. Picked in the middle of a week: the first workout is the first, never one carried over from a day before.
  for (const n of [0, 2, 5, 6]) {
    const { browser, page } = await picker(dayOf(n));
    await page.click('#obPage [data-act="tplPick"][data-k="ul4"]');
    await page.click('#modal [data-act="whenSet"]', { timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(120);
    const h = await hero(page).catch(() => '');
    const r = await routine(page);
    ok(r.schedule === 'weekly' && /Upper A/i.test(h) && !/Carried over|Planned|still to do/i.test(h), `5. picked on a ${DAYS[n]}: Upper A is offered, as today's`, h);
    await browser.close();
  }

  // ---- 6. From Plan: used at once (3.0), on the days chosen, the one before kept, with Undo.
  {
    const { browser, page, errors } = await open(file, { clock: `${MONDAY}T10:00:00`, touch: true });
    const before = await page.evaluate(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.ui.tab = 'program'; L.render(); L.ACT.rTemplate(); return L.activeRoutine().id; });
    await page.click('#modal [data-act="tplPick"][data-k="full3"]');
    await page.click('#modal [data-act="whenSet"]', { timeout: 2000 }).catch(() => {});
    await page.waitForTimeout(120);
    const a = await page.evaluate(() => { const L = window.__ironlog, R = L.state.routines[L.state.routines.length - 1]; return { active: L.activeRoutine().id, id: R.id, all: L.state.routines.map(x => x.id), name: R.name, schedule: R.schedule, toast: document.getElementById('toast').innerText }; });
    ok(a.active === a.id && a.id !== before && a.all.includes(before) && a.name === 'Full body, 3 days' && a.schedule === 'weekly' && a.toast === 'Full body, 3 days is your routine now.\nUndo', '6. from Plan it is added on its days and used, the one before kept, with Undo', a);
    ok(!errors.length, '6. no page errors', errors);
    await browser.close();
  }

  console.log(fails.length ? `FAILED: ${fails.length}\n` + fails.join('\n') : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => {
  console.error(e);
  process.exit(1);
});
