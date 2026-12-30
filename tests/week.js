// This week on Today, and the week bar's pull-down (NEW-107; V, 2026-11-10: "Go with option one ... re-attempt fixing
// the top bar as well, so it drags properly"). A feature suite (CLAUDE.md, Tests): new checks of This week and the
// week bar go here. Run on the build before (`node tests/week.js baselines/r91.html`, 2.45) every section fails there.
//   1  Week steps through the weeks as Month steps through months: ‹ › and This week, within the weeks it can show.
//   2  Every day of the week shown is listed with what it holds, and a tap does what the calendar's day does.
//   3  A week before this one reads its own numbers: its sessions against what was planned then, its hard sets,
//      cardio and weight lifted; a week ahead shows the workouts planned; this week keeps everything it showed.
//   4  The pull-down: a finger drawn down from the week bar brings the month calendar out of the bar's bottom edge,
//      following the finger, the bar in view above it and the page under it dimming as the pull comes (V, 2026-11-12:
//      "It's pulling the calendar from all the way of the top of the screen not from the bar itself. It's no longer
//      smooth."); a drag down at the page's top is the pull's from its first move; let go past the point and it stays
//      under the bar, short of it and it slides back into the bar; drawn back up, it slides into the bar and closes;
//      a tap on the bar while it is open closes it. A tap on a day and a sideways move are the bar's own. The checks
//      of the calendar coming out of the bar fail on 2.62's build (`baselines/r108.html`), where it came down from
//      the top of the screen over the bar, the page dimmed at once, and let go short it vanished.
//   5-8  The independent review of 2.45 and 2.46 (REV9-1 to REV9-4), each failing on the first build of 2.46 (a2a…):
//      the calendar left moved up by a push brought back; a workout done earlier shown planned ahead; an empty past week
//      read against the routine now; a week in another year named without it.
//   9  The top bar on the page (NEW-138; V, 2026-11-12: "let's ensure it is not scrolling with you and being a blocker
//      ... I do still want to be able to drag down the top bar and have an interactive calendar"): it sits at the top of
//      every tab and scrolls away with the page; the pull starts only with the page at its top, so a drag down on the
//      bar scrolled partly away scrolls the page (pinned, from 2.46 to 2.51 a drag down that began on the bar opened the
//      calendar wherever the page was). The two fail on 2.51's build (`baselines/r97.html`).
//  10  A week is read against the plan it ended with (V, 2026-12-08: "do the right thing no fucking quirks"): a routine
//      cut from five days to three after the Wednesday's workout reads the week done on the Sunday and on the Monday
//      after, and the streak keeps it; a week of Freestyle sessions alone asked one; Freestyle turned on later rewrites
//      no week before it. Each fails on the build before (b605018), which read a past week by the plan its sessions
//      recorded, and every past week as one a week while Freestyle was on.
//  11  The day the week starts (V, 2026-12-08: "i dont know why we are bound by the days of the week strictly"; 13:23,
//      a setting for it): Week Starts On in Settings > Your Training; with Sunday, Today's week bar and the calendar
//      start on Sunday, This Week counts the sessions from Sunday, a break and the streak read those weeks, a fixed-weekday
//      routine keeps its weekdays, a plan kept with a week stays with the week it overlaps most when the day changes,
//      and an account a phone on 2.83 syncs with this build stops it (level 4). Each fails on 2.83 (c8afa07).
//  12  A fixed-weekday routine's days read by their place in the lifter's week, not by the weekday's number (REV49-6
//      to REV49-8): with the week starting on Sunday, on Sunday nothing of the new week is carried over, on Monday
//      Sunday's workout not done is, Next Session is the day due first, a workout let go with Skip It is kept on its own
//      day, and the weekday letters over Consistency's and Take a Break's columns start on Sunday. Each fails on
//      4e67cbf, the first build of 2.84.
//  13  A plan owes nothing from before it was begun (3.1): six months of workouts from another app and a plan picked today,
//      Today says what is due and nothing missed, left over or behind, and Stats asks for no weekly sets; the streak stays.
//      It counts from the first full week after its first workout. A lifter with a plan who logs workouts of their own is
//      still counted by it. Fails on 3.0, which held today's plan against all of them.
// WEEK_ONLY=1,4 runs some sections.
const { open, touchDriver, ENGINE } = require('./h');
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 1500) : ''); } else console.log('ok  ', m); return !!c; };
const FILE = process.argv[2] || 'index.html';
const ONLY = process.env.WEEK_ONLY ? process.env.WEEK_ONLY.split(',') : null;
const run = n => !ONLY || ONLY.includes(String(n));
const wait = ms => new Promise(r => setTimeout(r, ms));
// A Wednesday: this week has Monday and Tuesday behind it, today, and four days ahead.
const DAY = '2026-11-11';

// A log of eight weeks on a weekly routine (the demo, kept as the lifter's own), opened on Today with This week open on Week.
async function lifter(opts = {}) {
  const P = await open(FILE, { w: 390, h: 844, touch: true, clock: DAY + 'T10:00:00', ...opts });
  await P.page.evaluate(() => {
    const L = window.__ironlog; L.state.settings.onboarded = true; L.state.settings.unit = 'lb';
    L.makeDemo(); for (const x of L.state.sessions) delete x.demo; for (const x of L.state.bodyweights) delete x.demo;
    L.state.settings.hidden = (L.state.settings.hidden || []).filter(k => k !== 'today:week');
    localStorage.setItem(L.KEY + '.installLater', '1'); localStorage.setItem(L.KEY + '.tipWake', '1');
    L.saveNow(); L.invalidate(); L.ui.tab = 'today'; L.ui.folds['today:week'] = true; L.ui.wkView = 'week'; L.render();
  });
  await wait(150);
  return P;
}
// What This week shows: its title and subtitle, the heading inside it, its days, and its lines.
const shown = page => page.evaluate(() => {
  const sec = document.querySelector('[data-sk="today:week"]');
  if (!sec) return null;
  const q = s => sec.querySelector(s);
  return {
    title: (q('.sec-t') || q('summary') || { innerText: '' }).innerText,
    sub: (q('.sec-s') || { innerText: '' }).innerText,
    head: (q('.cal-h h4') || { innerText: '' }).innerText,
    prev: !!q('[data-act="wkStep"][data-v="-1"]') && !q('[data-act="wkStep"][data-v="-1"]').disabled,
    next: !!q('[data-act="wkStep"][data-v="1"]') && !q('[data-act="wkStep"][data-v="1"]').disabled,
    days: [...sec.querySelectorAll('.wkdays .wkday')].map(e => ({ text: e.innerText.replace(/\s+/g, ' ').trim(), act: e.getAttribute('data-act'), date: e.getAttribute('data-date'), tag: e.tagName, h: e.getBoundingClientRect().height })),
    // 3.0: the week's sets are a number of their own ("39 of 145" against this week's plan, "145" for a week before).
    sets: (q('#wkSets') || { innerText: '' }).innerText.trim(),
    text: sec.innerText,
    band: !!q('.band'),
    wide: (document.getElementById('page')||document.documentElement).scrollWidth > window.innerWidth
  };
});
const tap = (page, sel) => page.evaluate(sel => { const e = document.querySelector(sel); if (e) e.click(); return !!e; }, sel);

(async () => {
  if (run(1)) {
    const P = await lifter();
    const { page } = P;
    const a = await shown(page);
    // 3.0 names a week once, in the section's title: this week is "This Week", its days carrying their dates.
    ok(a && a.title === 'This Week' && a.days.length === 7 && /^Mon 9 /.test(a.days[0].text) && /^Sun 15 /.test(a.days[6].text) && a.prev && a.next, '1. This Week has ‹ and ›, and its days say their dates', a && { title: a.title, days: a.days.map(d => d.text), prev: a.prev, next: a.next });
    await tap(page, '[data-act="wkStep"][data-v="-1"]'); await wait(100);
    const b = await shown(page);
    ok(b && b.title === 'Nov 2 to Nov 8' && b.text.split('Nov 2 to Nov 8').length === 2, '1. ‹ steps to last week, named by its dates in the title, once', b && { head: b.head, title: b.title, text: b.text.slice(0, 120) });
    ok(b && b.days.length === 7 && b.days[0].date === '2026-11-02' && b.days[6].date === '2026-11-08', '1. the week shown is that week, Monday to Sunday', b && b.days.map(d => d.date));
    // Back to the first week with a session, where ‹ stops.
    for (let k = 0; k < 12; k++) { await tap(page, '[data-act="wkStep"][data-v="-1"]'); await wait(40); }
    const c = await shown(page);
    const first = await page.evaluate(() => { const d = window.__ironlog.state.sessions.map(s => s.date).sort()[0]; return d; });
    ok(c && !c.prev && c.days.some(d => d.date <= first) && c.days.some(d => d.date >= first), '1. ‹ stops at the first week with a session', c && { prev: c.prev, first, days: c.days.map(d => d.date) });
    // This week from there, through Week again after Month (the switch starts on this week).
    await tap(page, '[data-act="wkView"][data-v="month"]'); await wait(80);
    await tap(page, '[data-act="wkView"][data-v="week"]'); await wait(80);
    const d = await shown(page);
    ok(d && d.title === 'This Week' && d.days.length === 7 && d.days[0].date === '2026-11-09' && d.days[6].date === '2026-11-15', '1. Week, picked again after Month, opens on this week', d && { title: d.title, days: d.days.map(x => x.date) });
    // A year ahead, where › stops.
    for (let k = 0; k < 54; k++) { await tap(page, '[data-act="wkStep"][data-v="1"]'); await wait(20); }
    const e = await shown(page);
    ok(e && !e.next && e.days.length > 0 && e.days[0].date === '2027-11-08', '1. › stops a year ahead', e && { next: e.next, from: e.days.length ? e.days[0].date : null });
    ok(!P.errors.length, '1. no page error', P.errors);
    await P.browser.close();
  }

  if (run(2)) {
    const P = await lifter();
    const { page } = P;
    const a = await shown(page);
    const log = await page.evaluate(() => window.__ironlog.state.sessions.filter(s => s.date >= '2026-11-09' && s.date <= '2026-11-15').map(s => [s.date, s.dayName]));
    const byDate = Object.fromEntries((a ? a.days : []).map(d => [d.date, d]));
    // What a tap on the calendar's day does, for each day of this week (the month, then back to the week).
    const cal = await page.evaluate(() => { const L = window.__ironlog; L.ui.wkView = 'month'; L.render(); const o = Object.fromEntries([...document.querySelectorAll('.cal-inline [data-date]')].map(c => [c.getAttribute('data-date'), c.getAttribute('data-act')])); L.ui.wkView = 'week'; L.render(); return o; });
    await wait(100);
    // A day ahead, tapped: 3.0 opens the day (2.98 showed it on Today's card), with the workout due on it and "Do It Today".
    const ahead = a ? a.days.filter(d => d.date > DAY) : [];
    await tap(page, '.wkdays [data-date="2026-11-12"]'); await wait(200);
    const due = await page.evaluate(() => { const m = window.__ironlog.ui.modal, s = document.querySelector('#modal .sheet'); return { kind: m && m.kind, date: m && m.date, head: s ? (s.querySelector('.dayh') || { innerText: '' }).innerText.replace(/\s+/g, ' ').trim() : '', go: s ? [...s.querySelectorAll('[data-act="altGo"][data-go="startSession"]')].map(b => b.innerText.trim() + ' ' + b.dataset.day) : [] }; });
    await page.evaluate(() => { if (window.__ironlog.ui.modal) window.__ironlog.ACT.mClose(); }); await wait(150);
    ok(a && a.days.length === 7 && a.days.map(d => d.text.slice(0, 3)).join() === 'Mon,Tue,Wed,Thu,Fri,Sat,Sun', '2. seven rows, Monday to Sunday', a && a.days.map(d => d.text));
    ok(log.length > 0 && log.every(([dt, nm]) => byDate[dt] && byDate[dt].text.includes(nm + ', done') && byDate[dt].act === 'dayOpen' && cal[dt] === 'dayOpen'), '2. a day with a session shows its name and opens it as the calendar does', { log, days: a && a.days, cal });
    ok(a && ahead.every(d => d.tag === 'BUTTON' && d.act === 'dayOpen') && ahead.map(d => d.text).join('|') === 'Thu 12 Shoulders|Fri 13 Legs B: posterior|Sat 14 Arms|Sun 15 Rest day' && due.kind === 'day' && due.date === '2026-11-12' && /^Shoulders · \d+ exercises · \d+ sets · /.test(due.head) && due.go.join() === 'Do It Today 3', '2. a day ahead shows the workout planned on it, a tap opening the day with it to do today, or says a rest day', { ahead, due });
    ok(a && a.days.every(d => d.tag === 'SPAN' || d.h >= 44), '2. every row a tap is 44 px tall or more', a && a.days.map(d => d.h));
    ok(a && !a.wide, '2. no sideways scroll at 390 px', a && a.wide);
    // A day with a session: the tap opens it in History (one session) as the calendar's day does.
    const one = log.find(([dt]) => log.filter(x => x[0] === dt).length === 1);
    if (one) {
      // The day opens first in 3.0 (its sets, in a sheet); "Open in History" there goes on to History.
      await tap(page, `.wkdays [data-date="${one[0]}"]`); await wait(200);
      await tap(page, '#modal [data-act="wkOpen"]'); await wait(200);
      const where = await page.evaluate(() => ({ tab: window.__ironlog.ui.tab, modal: window.__ironlog.ui.modal && window.__ironlog.ui.modal.kind }));
      ok(where.tab === 'history', '2. a tap on a day with a session opens History', where);
    }
    ok(!P.errors.length, '2. no page error', P.errors);
    await P.browser.close();
  }

  if (run(3)) {
    const P = await lifter();
    const { page } = P;
    // Last week's own numbers, worked out here from the log.
    const want = await page.evaluate(() => {
      const L = window.__ironlog; const ws = '2026-11-02', we = '2026-11-08';
      const ss = L.state.sessions.filter(s => s.date >= ws && s.date <= we);
      // What was planned then, as the week's own sessions recorded it; the demo records none (REV9-3).
      const rec = ss.map(x => x.pw).find(x => x);
      return { n: ss.length, rec: rec || null, hard: Math.round((L.IDX().weekHard[ws] || 0) * 10) / 10 };
    });
    await tap(page, '[data-act="wkStep"][data-v="-1"]'); await wait(100);
    const a = await shown(page);
    ok(a && a.sub === (want.rec ? `${want.n} of ${want.rec} workouts` : `${want.n} workouts`), '3. a week before reads its sessions against what was planned then, or alone with no record of it', { sub: a && a.sub, want });
    ok(a && a.sets === String(want.hard) && /Weekly Sets/.test(a.text) && /Lifted\s+[\d,]+\slb/.test(a.text), '3. and its hard sets and weight lifted', { sets: a && a.sets, text: a && a.text, want });
    ok(a && !a.band, '3. no bar against this week\'s plan on another week', a && a.band);
    // Next week: what is planned.
    await tap(page, '[data-act="wkStep"][data-v="1"]'); await wait(40);
    await tap(page, '[data-act="wkStep"][data-v="1"]'); await wait(100);
    const b = await shown(page);
    // The days of it that name a workout (a rest day says "Rest day").
    const planned = b ? b.days.filter(d => !/ Rest day$/.test(d.text)).length : -1;
    ok(b && b.title === 'Nov 16 to Nov 22' && b.days.length === 7 && planned === 6 && b.sub === (planned ? `${planned} planned` : 'Nothing planned') && !b.sets && !/Weekly Sets|Lifted/.test(b.text), '3. a week ahead names the workouts planned in it', b && { title: b.title, sub: b.sub, planned, text: b.text.slice(0, 200) });
    // This week keeps what it had: the bar, the sets line and the title.
    await tap(page, '[data-act="wkStep"][data-v="-1"]'); await wait(100);
    const c = await shown(page);
    ok(c && c.title === 'This Week' && /^\d+(\.\d)? of \d+(\.\d)?$/.test(c.sets) && /Weekly Sets/.test(c.text) && /Lifted\s+[\d,]+\slb/.test(c.text), '3. this week keeps its sets against the plan and its weight lifted', c && { title: c.title, sets: c.sets, text: c.text.slice(0, 300) });
    ok(!P.errors.length, '3. no page error', P.errors);
    await P.browser.close();
  }

  if (run(4)) {
    const P = await lifter();
    const { page } = P;
    const touch = await touchDriver(page);
    const box = await page.evaluate(() => { const r = document.getElementById('wkbar').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    const sheet = () => page.evaluate(() => {
      const m = window.__ironlog.ui.modal; const s = document.querySelector('#modal .sheet');
      if (!s) return { kind: m && m.kind, open: false };
      const r = s.getBoundingClientRect();
      const g = s.querySelector('.cal-g'), gr = g ? g.getBoundingClientRect() : null;
      return { kind: m && m.kind, open: !document.getElementById('modal').hidden, top: s.classList.contains('fromtop'), y: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height), grid: gr ? Math.round(gr.height) : 0, gridIn: !!gr && gr.top >= r.top && gr.bottom <= r.bottom + 1, tf: s.style.transform };
    });
    const drag = async (pts, endAfter = true) => { await touch('touchStart', pts[0][0], pts[0][1]); for (const [x, y] of pts.slice(1)) { await touch('touchMove', x, y); await wait(16); } if (endAfter) await touch('touchEnd', 0, 0); await wait(300); };
    // Where the bar ends; what is drawn at a point (the calendar, the bar, the layer every sheet sits on, or the page);
    // how dark the page under the calendar is drawn (that layer's colour, and its dimming layer's at its opacity, each by
    // its alpha); the bar as drawn; and the calendar the frame after the finger lets go.
    const barB = await page.evaluate(() => Math.round(document.querySelector('header.top').getBoundingClientRect().bottom));
    const at = (x, y) => page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return !e ? 'none' : e.closest('#modal .sheet') ? 'calendar' : e.closest('header.top') ? 'bar' : e.id === 'modal' ? 'layer' : 'page'; }, [x, y]);
    const dim = () => page.evaluate(() => {
      const al = c => { const m = /rgba?\(([^)]*)\)/.exec(c || ''); if (!m) return 0; const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return p.length > 3 ? p[3] : 1; };
      const md = document.getElementById('modal'); const s = getComputedStyle(md), b = getComputedStyle(md, '::before');
      return +(al(s.backgroundColor) + (b.content && b.content !== 'none' ? al(b.backgroundColor) * Number(b.opacity) : 0)).toFixed(3);
    });
    const barShot = () => page.screenshot({ clip: { x: 0, y: 0, width: 390, height: barB - 1 } });
    const afterEnd = () => page.evaluate(() => { window.__afterEnd = null; document.addEventListener('touchend', () => requestAnimationFrame(() => { const s = document.querySelector('#modal .sheet'); window.__afterEnd = s ? { open: !document.getElementById('modal').hidden, tf: s.style.transform } : { open: false }; }), { once: true }); });
    const ended = async () => { await wait(60); return page.evaluate(() => window.__afterEnd); };
    // The bar before the pull, drawn with the page held still as an open sheet holds it (body.modal-open): where the
    // browser draws a scrollbar, holding the page takes it away and widens the page, which redraws the bar with no
    // change to the app (WebKit on GitHub, NEW-143).
    const cw0 = await page.evaluate(() => { const w = document.documentElement.clientWidth; document.body.classList.add('modal-open'); return w; });
    const bar0 = await barShot();
    const cw0held = await page.evaluate(() => { const w = document.documentElement.clientWidth; document.body.classList.remove('modal-open'); return w; });
    // A move down at the page's top is the pull's once it is past what a tap's finger rolls as it lands, and before a
    // phone starts its own scroll (about 10 px), so the page does not bounce under a pull. A move of a few pixels is left
    // to the tap: an iPhone sends no click for a touch whose first move the page claims, so a claimed roll lost the tap
    // (REV16-B1). Dispatched on the bar itself, as a phone sends every move (Chromium's own input holds back a move this
    // small, inside its tap's slop). WebKit makes a touch only through document.createTouch (its Touch constructor is
    // refused, NEW-143), as tests/h.js makes them there; Chromium has only the constructor.
    const firstMove = by => page.evaluate(([x, y, by]) => {
      const bar = document.getElementById('wkbar');
      const se = document.scrollingElement || document.documentElement;
      const mk = (type, yy, live) => {
        if (typeof document.createTouch === 'function') {
          const t = document.createTouch(window, bar, 7, x + se.scrollLeft, yy + se.scrollTop, x, yy);
          const l = live ? document.createTouchList(t) : document.createTouchList();
          return new TouchEvent(type, { bubbles: true, cancelable: true, composed: true, view: window, touches: l, targetTouches: l, changedTouches: document.createTouchList(t) });
        }
        const t = new Touch({ identifier: 7, target: bar, clientX: x, clientY: yy, pageX: x + se.scrollLeft, pageY: yy + se.scrollTop });
        const l = live ? [t] : [];
        return new TouchEvent(type, { bubbles: true, cancelable: true, composed: true, view: window, touches: l, targetTouches: l, changedTouches: [t] });
      };
      bar.dispatchEvent(mk('touchstart', y, true));
      const mv = mk('touchmove', y + by, true); bar.dispatchEvent(mv);
      bar.dispatchEvent(mk('touchend', y + by, false));
      return { by, prevented: mv.defaultPrevented, opened: !!window.__ironlog.ui.modal };
    }, [box.x, box.y, by]);
    const roll = await firstMove(3), first = await firstMove(6);
    ok(!roll.prevented && !roll.opened, '4. a move of 3 px down on the bar, as a tap\'s finger rolls, is left to the tap, so an iPhone still sends its click', roll);
    ok(first.prevented && !first.opened, '4. a move of 6 px down, past a tap\'s roll and before a phone starts its own scroll, is the pull\'s, so the page does not bounce under it', first);
    // A long pull: the calendar comes out of the bar and stays.
    await touch('touchStart', box.x, box.y);
    await touch('touchMove', box.x, box.y + 30); await wait(16);
    const d30 = await dim();
    for (let k = 3; k <= 8; k++) { await touch('touchMove', box.x, box.y + k * 15); await wait(16); }
    const mid = await sheet();
    const midAt = { above: await at(box.x, barB - 4), below: await at(box.x, barB + 6), edgeIn: await at(box.x, barB + 120 - 6), edgeOut: await at(box.x, barB + 120 + 8) };
    ok(mid.kind === 'calendar' && mid.top && midAt.above !== 'calendar' && midAt.below === 'calendar', '4. pulled down, the calendar comes out of the bar: nothing of it above the bar\'s bottom edge', { mid, midAt, barB });
    ok(midAt.edgeIn === 'calendar' && midAt.edgeOut !== 'calendar', '4. its edge follows the finger, as far below the bar as the finger has come', { midAt, barB });
    await touch('touchEnd', 0, 0); await wait(350);
    const a = await sheet();
    const barOpen = await barShot();
    ok(a.open && a.kind === 'calendar' && a.top && Math.abs(a.y - barB) <= 1 && !a.tf, '4. let go past the point, it stays open just under the bar', { a, barB });
    const cwOpen = await page.evaluate(() => document.documentElement.clientWidth);
    ok(bar0.equals(barOpen), '4. the bar stays in view above it, drawn as it was before the pull', { cw0, cw0held, cwOpen });
    const dOpen = await dim();
    ok(d30 < 0.2 && dOpen >= 0.5, '4. the page under it dims as the pull comes, not all at once, to a sheet\'s dimming once open', { d30, dOpen });
    ok(a.h > 300 && a.grid > 200 && a.gridIn, '4. laid out as the calendar is: the whole month inside the sheet', a);
    const month = await page.evaluate(() => (document.getElementById('calH') || { innerText: '' }).innerText);
    ok(month === 'NOVEMBER 2026' || month === 'November 2026', '4. on this month', month);
    // A tap on the bar while it is open is a tap outside the calendar: it closes, and the day tapped is not opened.
    const tab0 = await page.evaluate(() => window.__ironlog.ui.tab);
    // What the finger reached, for the run's notes: the element at the point, and where the touch and the click went.
    const name = 'const nm = e => !e ? null : e.id ? "#" + e.id : e.tagName.toLowerCase() + (e.className && typeof e.className === "string" ? "." + e.className.trim().split(/\\s+/).join(".") : "");';
    await page.evaluate(([x, y, name]) => { const nm = new Function('e', name + ' return nm(e);'); window.__tapSeen = { at: nm(document.elementFromPoint(x, y)), touch: null, click: null }; document.addEventListener('touchstart', e => { window.__tapSeen.touch = nm(e.target); }, { once: true, capture: true, passive: true }); document.addEventListener('click', e => { window.__tapSeen.click = nm(e.target); }, { once: true, capture: true }); }, [box.x, box.y, name]);
    await page.touchscreen.tap(box.x, box.y); await wait(300);
    const tb = await page.evaluate(() => ({ modal: window.__ironlog.ui.modal && window.__ironlog.ui.modal.kind, tab: window.__ironlog.ui.tab, seen: window.__tapSeen }));
    console.log(`note week section 4 (${ENGINE}): a finger on the bar with the calendar open reached ${JSON.stringify(tb.seen)}, and the calendar ${tb.modal ? 'stayed open' : 'closed'}`);
    ok(!tb.modal && tb.tab === tab0, '4. a tap on the bar while it is open closes it, as a tap outside does', tb);
    if (tb.modal) { await page.evaluate(() => window.__ironlog.ACT.mClose()); await wait(150); }
    await touch('touchStart', box.x, box.y); for (let k = 1; k <= 8; k++) { await touch('touchMove', box.x, box.y + k * 15); await wait(16); } await touch('touchEnd', 0, 0); await wait(350);
    // Pushed back up a little, it goes back; pushed up far, it closes.
    const sb = await page.evaluate(() => { const r = document.querySelector('#modal .sheet').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.bottom - 12 }; });
    await drag([[sb.x, sb.y], [sb.x, sb.y - 20], [sb.x, sb.y - 40]]);
    const b = await sheet();
    ok(b.open && Math.abs(b.y - barB) <= 1 && !b.tf, '4. a short push up and it goes back under the bar', { b, barB });
    await afterEnd();
    await drag([[sb.x, sb.y], [sb.x, sb.y - 40], [sb.x, sb.y - 90], [sb.x, sb.y - 140]], false);
    await touch('touchEnd', 0, 0);
    const c1 = await ended(); await wait(400);
    const c = await sheet();
    ok(c1 && c1.open && !!c1.tf, '4. pushed up past the point, it slides up into the bar rather than vanishing', c1);
    ok(!c.open || c.kind !== 'calendar', '4. pushed up past the point, it closes', c);
    // A short pull goes back: it slides back into the bar, then closes.
    await afterEnd();
    await drag([[box.x, box.y], [box.x, box.y + 20], [box.x, box.y + 40]], false);
    await touch('touchEnd', 0, 0);
    const d1 = await ended(); await wait(400);
    const d = await sheet();
    ok(d1 && d1.open && !!d1.tf, '4. let go short of the point, it slides back into the bar rather than vanishing', d1);
    ok(!d.open || d.kind !== 'calendar', '4. a short pull goes back, nothing left open', d);
    // As it slides away the calendar is going: a tap on the page then reaches the page, and a second pull straight away
    // brings the calendar (REV16-B3: the layer took both for a quarter of a second). With motion reduced, nothing slides
    // and it is gone at once.
    const tabAt = await page.evaluate(() => { const r = document.querySelector('#tabs [data-tab="history"]').getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; });
    await drag([[box.x, box.y], [box.x, box.y + 20], [box.x, box.y + 40]], false);
    await touch('touchEnd', 0, 0); await wait(60);
    await page.touchscreen.tap(tabAt.x, tabAt.y); await wait(300);
    const slid = await page.evaluate(() => ({ tab: window.__ironlog.ui.tab, modal: window.__ironlog.ui.modal && window.__ironlog.ui.modal.kind }));
    ok(slid.tab === 'history' && !slid.modal, '4. a tap on the page as the calendar slides away reaches the page', slid);
    await page.evaluate(() => { window.__ironlog.ui.tab = 'today'; window.__ironlog.render(); (document.getElementById('page')||document.documentElement).scrollTo(0, 0); }); await wait(150);
    await drag([[box.x, box.y], [box.x, box.y + 20], [box.x, box.y + 40]], false);
    await touch('touchEnd', 0, 0); await wait(60);
    await touch('touchStart', box.x, box.y); for (let k = 1; k <= 8; k++) { await touch('touchMove', box.x, box.y + k * 15); await wait(16); }
    const again = await sheet();
    await touch('touchEnd', 0, 0); await wait(350);
    ok(again.open && again.kind === 'calendar' && again.top, '4. a pull begun as the calendar slides away brings it again', again);
    await page.evaluate(() => window.__ironlog.ACT.mClose()); await wait(150);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await drag([[box.x, box.y], [box.x, box.y + 20], [box.x, box.y + 40]], false);
    await touch('touchEnd', 0, 0); await wait(40);
    const calm = await sheet();
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    ok(!calm.open, '4. with motion reduced, a short pull let go is gone at once', calm);
    // A sideways move is the bar's own.
    await drag([[box.x - 60, box.y], [box.x - 20, box.y + 6], [box.x + 40, box.y + 10], [box.x + 90, box.y + 14]]);
    const e = await sheet();
    ok(!e.open || e.kind !== 'calendar', '4. a sideways move opens nothing', e);
    // A tap on a day still does what a tap does: in 3.0 the day opens, in its sheet (2.98 went to Today for today).
    const t = await page.evaluate(() => { const b = document.querySelector('#wkbar .w.today'); if (!b) return { x: 0, y: 0 }; const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await page.evaluate(() => { window.__ironlog.ui.tab = 'history'; window.__ironlog.render(); });
    await page.touchscreen.tap(t.x, t.y); await wait(300);
    const f = await page.evaluate(() => ({ tab: window.__ironlog.ui.tab, modal: window.__ironlog.ui.modal && window.__ironlog.ui.modal.kind, date: window.__ironlog.ui.modal && window.__ironlog.ui.modal.date }));
    ok(f.modal === 'day' && f.date === DAY, '4. a tap on a day in the bar still opens it', f);
    await page.evaluate(() => { if (window.__ironlog.ui.modal) window.__ironlog.ACT.mClose(); }); await wait(200);
    // A tap whose finger drifts 2 px down is still a tap: the pull claims the move, and the day still opens. Only in
    // Chromium, whose touches here are the browser's own input: in WebKit the suite's touches are made by the page's
    // script (tests/h.js), and a touch made so never becomes a tap in any build.
    if (ENGINE === 'chromium') {
      await page.evaluate(() => { window.__ironlog.ui.tab = 'history'; window.__ironlog.render(); (document.getElementById('page')||document.documentElement).scrollTo(0, 0); }); await wait(100);
      await touch('touchStart', t.x, t.y); await touch('touchMove', t.x, t.y + 2); await wait(16); await touch('touchEnd', 0, 0); await wait(300);
      const f2 = await page.evaluate(() => ({ tab: window.__ironlog.ui.tab, modal: window.__ironlog.ui.modal && window.__ironlog.ui.modal.kind, date: window.__ironlog.ui.modal && window.__ironlog.ui.modal.date }));
      ok(f2.modal === 'day' && f2.date === DAY, '4. a tap on a day whose finger drifts 2 px down still opens it', f2);
      await page.evaluate(() => { if (window.__ironlog.ui.modal) window.__ironlog.ACT.mClose(); }); await wait(200);
    } else console.log('note week section 4: the tap whose finger drifts 2 px runs in Chromium, where the suite\'s touches are the browser\'s own');
    // History's Calendar button still opens the calendar from the bottom, as every sheet.
    await page.evaluate(() => { window.__ironlog.ui.tab = 'history'; window.__ironlog.render(); });
    await tap(page, '[data-act="calOpen"]'); await wait(200);
    const g = await sheet();
    ok(g.open && g.kind === 'calendar' && !g.top, '4. History\'s Calendar still opens from the bottom', g);
    // For the run's notes, not a check: whether a finger on the dimmed area above an ordinary sheet closes it here.
    await page.touchscreen.tap(195, 30); await wait(300);
    const away = await page.evaluate(() => !window.__ironlog.ui.modal);
    console.log(`note week section 4 (${ENGINE}): a finger on the dimmed area above History's Calendar ${away ? 'closed it' : 'left it open'}`);
    ok(!P.errors.length, '4. no page error', P.errors);
    await P.browser.close();
  }

  if (run(5)) {
    // REV9-1 (the independent review of 2.45 and 2.46): pushed up and brought back down before letting go, the calendar
    // stayed moved up, its header off the screen.
    const P = await lifter();
    const { page } = P;
    const touch = await touchDriver(page);
    const box = await page.evaluate(() => { const r = document.getElementById('wkbar').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await touch('touchStart', box.x, box.y); for (let k = 1; k <= 8; k++) { await touch('touchMove', box.x, box.y + k * 15); await wait(16); } await touch('touchEnd', 0, 0); await wait(350);
    const sb = await page.evaluate(() => { const r = document.querySelector('#modal .sheet').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.bottom - 12 }; });
    for (const back of [-2, 5]) {
      await touch('touchStart', sb.x, sb.y);
      for (const dy of [-20, -45, -65, back]) { await touch('touchMove', sb.x, sb.y + dy); await wait(16); }
      await touch('touchEnd', 0, 0); await wait(350);
      const a = await page.evaluate(() => { const s = document.querySelector('#modal .sheet'); const h = document.getElementById('calH'); return s ? { tf: s.style.transform, drag: s.classList.contains('drag'), y: Math.round(s.getBoundingClientRect().top), head: h ? Math.round(h.getBoundingClientRect().top) : null } : null; });
      ok(a && !a.tf && !a.drag && a.y >= 0 && a.head >= 0, `5. pushed up then brought back to ${back} px before letting go, the calendar goes back in place, its header on screen`, a);
    }
    ok(!P.errors.length, '5. no page error', P.errors);
    await P.browser.close();
  }

  if (run(6)) {
    // REV9-2: on a fixed-weekday routine, a day ahead whose workout was done earlier this week read "planned" under the bar
    // that said "done Wed", and its tap offered the workout again; the month calendar the same.
    const P = await lifter();
    const { page } = P;
    await page.evaluate(() => {
      const L = window.__ironlog; const R = L.activeRoutine();
      R.schedule = 'weekly';
      // Friday's workout (day 4) done today, Wednesday.
      const fri = R.days[4];
      L.state.sessions = L.state.sessions.filter(s => s.date !== '2026-11-11');
      L.state.sessions.push({ id: 'wedFri', date: '2026-11-11', dayIdx: 4, dayId: fri.id, dayName: fri.name, routineId: R.id, notes: '', deload: false, light: false, ex: [{ exId: fri.items[0].exId, rr: [8, 12], note: '', sets: [{ w: 50, r: 10, rir: 2, warm: false }] }] });
      L.state = L.normalize(L.state); L.invalidate(); L.saveNow(); L.render();
    });
    await wait(200);
    const a = await page.evaluate(() => {
      const L = window.__ironlog; const name = L.activeRoutine().days[4].name;
      /* 3.0 (tests/days.js): the workout is said once, on the day it was done ("Legs B: posterior, done" on Wednesday), and
         no day ahead names it again; Friday, free now, takes a workout that moved on. 2.98 said "done Wed" on Friday. */
      const txt = e => (e ? e.innerText.replace(/\s+/g, ' ').trim() : ''), lab = e => (e ? e.getAttribute('aria-label') || '' : '');
      const at = d => ({ row: txt(document.querySelector(`.wkdays [data-date="${d}"]`)), bar: lab(document.querySelector(`#wkbar [data-date="${d}"]`)) });
      const wed = at('2026-11-11'), fri = at('2026-11-13'), later = ['2026-11-12', '2026-11-13', '2026-11-14', '2026-11-15'].map(at);
      L.ui.wkView = 'month'; L.render();
      const cells = ['2026-11-11', '2026-11-12', '2026-11-13', '2026-11-14', '2026-11-15'].map(d => lab(document.querySelector(`.cal-inline [data-date="${d}"]`)));
      L.ui.wkView = 'week'; L.render();
      return { name, wed, fri, later, cells };
    });
    // What Friday's row offers when tapped: the workout that moved there, never the one done.
    await tap(page, '.wkdays [data-date="2026-11-13"]'); await wait(200);
    a.offer = await page.evaluate(() => { const s = document.querySelector('#modal .sheet'); return s ? { head: (s.querySelector('.dayh') || { innerText: '' }).innerText.replace(/\s+/g, ' ').trim(), go: [...s.querySelectorAll('[data-act="altGo"][data-go="startSession"]')].map(b => b.dataset.day) } : null; });
    await page.evaluate(() => { if (window.__ironlog.ui.modal) window.__ironlog.ACT.mClose(); }); await wait(150);
    ok(a && a.wed.bar.includes(`: ${a.name}, done.`) && a.fri.bar && a.later.every(x => !x.bar.includes(a.name)), '6. the bar says Friday\'s workout done on Wednesday, and on no day after', a);
    ok(a && a.wed.row.endsWith(` ${a.name}, done`) && a.fri.row && a.later.every(x => !x.row.includes(a.name)) && a.offer && !a.offer.head.includes(a.name) && !a.offer.go.includes('4'), '6. This week says so too, and its row offers no second start', a);
    ok(a && a.cells[0].endsWith(`: ${a.name}, done`) && a.cells.slice(1).every(c => c && !c.includes(a.name)), '6. the month calendar does not show it planned on Friday', a);
    ok(!P.errors.length, '6. no page error', P.errors);
    await P.browser.close();
  }

  if (run(7)) {
    // REV9-3: a past week with no record of what was planned then was read against the routine as it is now
    // (CLAUDE.md: a past week is read against what was planned then). With no record it says its sessions alone.
    const P = await lifter();
    const { page } = P;
    const a = await page.evaluate(() => {
      const L = window.__ironlog; const R = L.activeRoutine();
      L.state.sessions = L.state.sessions.filter(s => !(s.date >= '2026-10-26' && s.date <= '2026-11-01'));
      // Sessions up to Oct 25 record no plan (as the demo's and older builds' do); those from Nov 2 record six a week.
      for (const s of L.state.sessions) { s.routineId = R.id; s.free = undefined; if (s.date >= '2026-11-02') s.pw = 6; else delete s.pw; }
      L.state = L.normalize(L.state); L.invalidate();
      // The routine now plans four days.
      const R2 = L.activeRoutine(); let k = 0; for (const d of R2.days) if (!d.rest && d.items.length && ++k > 4) { d.rest = true; d.items = []; }
      L.invalidate(); L.saveNow();
      const sub = ws => { L.ui.wkWs = ws; L.render(); return document.querySelector('[data-sk="today:week"] .sec-s').innerText; };
      return { kept: sub('2026-11-02'), empty: sub('2026-10-26'), none: sub('2026-10-19') };
    });
    ok(a && a.kept === '6 of 6 workouts', '7. a past week whose sessions recorded its plan reads against it', a);
    ok(a && a.empty === '0 workouts', '7. an empty past week, with nothing to say what was planned then, says its sessions alone', a);
    ok(a && /^\d+ workouts?$/.test(a.none) && !/ of /.test(a.none), '7. so does a week whose sessions recorded no plan, never against the routine now', a);
    ok(!P.errors.length, '7. no page error', P.errors);
    await P.browser.close();
  }

  if (run(8)) {
    // REV9-4: a week in another year was named without its year.
    const P = await lifter();
    const { page } = P;
    const a = await page.evaluate(() => {
      const L = window.__ironlog; const out = {};
      for (const ws of ['2027-01-04', '2026-12-28']) { L.ui.wkWs = ws; L.render(); out[ws] = document.querySelector('[data-sk="today:week"] .sec-t').innerText; }
      return out;
    });
    ok(a['2027-01-04'] === 'Jan 4, 2027 to Jan 10, 2027' && a['2026-12-28'] === 'Dec 28 to Jan 3, 2027', '8. a week in another year names its year', a);
    ok(!P.errors.length, '8. no page error', P.errors);
    await P.browser.close();
  }

  if (run(9)) {
    const P = await lifter();
    const { page } = P;
    // The bar at the top of each tab, and scrolled out of view 400 px down.
    const where = [];
    for (const t of ['today', 'stats', 'history', 'settings']) {
      where.push(await page.evaluate(async t => {
        const L = window.__ironlog; L.ui.tab = t; L.render();
        // Settings' first page fits the screen in 3.0, with nothing to scroll: its "You" page is opened, which is longer.
        if (t === 'settings') L.ACT.setOpen({ dataset: { g: 'you' } });
        (document.getElementById('page')||document.documentElement).scrollTo(0, 0);
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        const bar = () => document.querySelector('header.top').getBoundingClientRect();
        const top = Math.round(bar().top);
        (document.getElementById('page')||document.documentElement).scrollTo(0, 400);
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        return { t, top, y: Math.round((document.getElementById('page')||document.documentElement).scrollTop), after: Math.round(bar().bottom) };
      }, t));
    }
    ok(where.every(w => w.top === 0), '9. the top bar is at the top of every tab', where);
    ok(where.every(w => w.y > 52 && w.after === 52 - w.y), '9. scrolled down, it goes up with the page, as far as the page went, and takes none of the screen', where);
    await page.evaluate(() => { window.__ironlog.ui.pages = []; window.__ironlog.ui.tab = 'today'; window.__ironlog.render(); (document.getElementById('page')||document.documentElement).scrollTo(0, 0); });
    await wait(100);
    const touch = await touchDriver(page);
    const box = await page.evaluate(() => { const r = document.getElementById('wkbar').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await touch('touchStart', box.x, box.y);
    for (let k = 1; k <= 8; k++) { await touch('touchMove', box.x, box.y + k * 15); await wait(16); }
    await touch('touchEnd', 0, 0); await wait(350);
    const opened = await page.evaluate(() => { const m = window.__ironlog.ui.modal; return { kind: m && m.kind, top: !!document.querySelector('#modal .sheet.fromtop') }; });
    ok(opened.kind === 'calendar' && opened.top, '9. at the top of the page the pull still brings the calendar down', opened);
    // Closed by a push up, as a lifter closes it.
    const sb = await page.evaluate(() => { const r = document.querySelector('#modal .sheet').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.bottom - 12 }; });
    await touch('touchStart', sb.x, sb.y);
    for (const dy of [-40, -90, -140]) { await touch('touchMove', sb.x, sb.y + dy); await wait(16); }
    await touch('touchEnd', 0, 0); await wait(350);
    const shut = await page.evaluate(() => { const m = window.__ironlog.ui.modal; return !m || m.kind !== 'calendar'; });
    ok(shut, '9. and a push up closes it', shut);
    // Scrolled 20 px, the bar partly on screen: a drag down on it is the page's scroll, not the pull.
    await page.evaluate(() => (document.getElementById('page')||document.documentElement).scrollTo(0, 20)); await wait(100);
    const part = await page.evaluate(() => { const r = document.getElementById('wkbar').getBoundingClientRect(); return { x: r.left + r.width / 2, y: Math.round(Math.max(r.top, 0) + (r.bottom - Math.max(r.top, 0)) / 2), shown: Math.round(r.bottom) }; });
    await touch('touchStart', part.x, part.y);
    for (let k = 1; k <= 8; k++) { await touch('touchMove', part.x, part.y + k * 15); await wait(16); }
    await touch('touchEnd', 0, 0); await wait(350);
    const none = await page.evaluate(() => { const m = window.__ironlog.ui.modal; return { kind: m && m.kind }; });
    ok(part.shown > 0 && none.kind !== 'calendar', '9. scrolled partly away, a drag down on the bar does not open the calendar', { part, none });
    ok(!P.errors.length, '9. no page error', P.errors);
    await P.browser.close();
  }

  if (run(10)) {
    const it = (u, exId) => [{ uid: u, exId, sets: 3, repMin: 6, repMax: 10, rir: 2, rest: 120, ss: null }];
    const R5 = { id: 'R5', name: 'Five Days', schedule: 'weekly', days: [
      { id: 'd1', name: 'Chest', items: it('u1', 'bench') }, { id: 'd2', name: 'Back', items: it('u2', 'bbRow') },
      { id: 'd3', name: 'Shoulders', items: it('u3', 'ohp') }, { id: 'd4', name: 'Legs', items: it('u4', 'backSquat') },
      { id: 'd5', name: 'Arms', items: it('u5', 'dbCurl') }, { id: 'd6', name: 'Rest', rest: true, items: [] }, { id: 'd7', name: 'Rest', rest: true, items: [] }] };
    const addD = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
    // Nov 16: all five; Nov 23: three of five; Nov 30: two Freestyle sessions; Dec 7: Monday to Wednesday, then the cut.
    const sess = [];
    const add = (date, di, free) => sess.push({ id: 's' + sess.length, date, t: Date.parse(date + 'T09:00:00Z'), dayIdx: di, dayName: R5.days[di].name, notes: '', ...(free ? { free: true } : { routineId: 'R5', dayId: R5.days[di].id, pw: 5 }), ex: [{ exId: R5.days[di].items[0].exId, rr: [6, 10], sets: [0, 1, 2].map(() => ({ w: 45, r: 8, rir: 2, done: true })) }] });
    for (let k = 0; k < 5; k++) add(addD('2026-11-16', k), k);
    for (let k = 0; k < 3; k++) add(addD('2026-11-23', k), k);
    add('2026-12-01', 0, true); add('2026-12-03', 1, true);
    for (let k = 0; k < 3; k++) add(addD('2026-12-07', k), k);
    const P = await open(FILE, { w: 390, h: 844, clock: '2026-12-09T18:00:00' });
    const wed = await P.page.evaluate(([R5, sess]) => {
      const L = window.__ironlog; const S = L.state;
      S.settings.onboarded = true; S.settings.unit = 'lb'; S.routines = [R5]; S.activeRoutineId = 'R5'; S.sessions = sess;
      // The week of Nov 30 was trained in Freestyle: kept with it, as turning Freestyle on and off then would have.
      S.weekPlans = [{ id: '2026-11-30', r: '', n: 1 }];
      L.state = L.normalize(S); L.invalidate(); L.saveNow();
      // Wednesday evening, the plan cut to three days: Legs and Arms days made rest.
      L.act(() => { for (const i of [3, 4]) { const d = L.state.routines[0].days[i]; d.rest = true; d.items = []; } });
      const st = L.weekStreak();
      return { need: L.weekNeed('2026-12-07'), weeks: st.weeks, done: st.done, saved: __stored() };
    }, [R5, sess]);
    ok(wed.need === 3 && wed.done && wed.weeks === 2, '10. Wednesday, the routine cut to three days after three done: this week asks three, is done, and joins the streak (Nov 30 and Dec 7)', { need: wed.need, weeks: wed.weeks, done: wed.done });
    await P.browser.close();
    const Q = await open(FILE, { w: 390, h: 844, touch: true, clock: '2026-12-14T10:00:00', state: JSON.parse(wed.saved) });
    const mon = await Q.page.evaluate(() => {
      const L = window.__ironlog; const st = L.weekStreak();
      L.state.settings.hidden = (L.state.settings.hidden || []).filter(k => k !== 'today:week');
      L.ui.tab = 'today'; L.ui.folds['today:week'] = true; L.ui.wkView = 'week'; L.ui.wkWs = '2026-12-07'; L.render();
      const sub = (document.querySelector('[data-sk="today:week"] .sec-s') || { innerText: '' }).innerText;
      return { last: L.weekNeed('2026-12-07'), free: L.weekNeed('2026-11-30'), part: L.weekNeed('2026-11-23'), weeks: st.weeks, sub };
    });
    ok(mon.last === 3 && mon.weeks === 2 && mon.sub === '3 of 3 workouts', '10. the Monday after, that week reads 3 of 3 as it did on Sunday, and the streak keeps it', mon);
    ok(mon.free === 1, '10. a week trained in Freestyle asked one session', mon);
    const fr = await Q.page.evaluate(() => {
      const L = window.__ironlog; L.act(() => { L.state.settings.todayStart = 'free'; });
      return { part: L.weekNeed('2026-11-23'), last: L.weekNeed('2026-12-07'), now: L.weekNeed('2026-12-14'), plans: JSON.stringify(L.state.weekPlans) };
    });
    ok(fr.part === 5 && fr.last === 3 && fr.now === 1 && fr.plans === JSON.stringify([{ id: '2026-11-30', r: '', n: 1 }, { id: '2026-12-07', r: 'R5', n: 3 }]), '10. Freestyle turned on: this week asks one, and every week before it reads the plan it ended with; a week not yet trained in keeps no plan of its own (its sessions will say it)', fr);
    ok(!Q.errors.length, '10. no page error', Q.errors);
    await Q.browser.close();
    /* REV48-4: on a routine, a week with one Blank Session and nothing else is read against the routine on the Monday
       after, as it was on its Sunday: not met, so the streak stops there. A change of routine then keeps that week's
       plan with it (weekPlans), so it is not read against the new one. Both fail on 1dc0bce, which read a week of Blank
       Sessions alone as asking one. */
    const sess2 = [];
    const add2 = (date, di, free) => sess2.push({ id: 'b' + sess2.length, date, t: Date.parse(date + 'T09:00:00Z'), dayIdx: di, dayName: free ? 'Blank Session' : R5.days[di].name, notes: '', ...(free ? { free: true, routineId: '' } : { routineId: 'R5', dayId: R5.days[di].id, pw: 5 }), ex: [{ exId: 'bench', sets: [{ w: 135, r: 8, done: true }] }] });
    for (let k = 0; k < 5; k++) add2(addD('2026-11-16', k), k);
    for (let k = 0; k < 5; k++) add2(addD('2026-11-23', k), k);
    add2('2026-12-01', 0, true);
    const B4 = await open(FILE, { w: 390, h: 844, clock: '2026-12-07T10:00:00' });
    const b4 = await B4.page.evaluate(([R5, sess2]) => {
      const L = window.__ironlog; const S = L.state;
      S.settings.onboarded = true; S.settings.unit = 'lb'; S.routines = [R5, { ...R5, id: 'R3', name: 'Three Days', days: R5.days.map((d, i) => (i < 3 ? d : { ...d, rest: true, items: [] })) }]; S.activeRoutineId = 'R5'; S.sessions = sess2;
      L.state = L.normalize(S); L.invalidate(); L.saveNow();
      const st = L.weekStreak(), before = { need: L.weekNeed('2026-11-30'), weeks: st.weeks, best: st.best };
      L.act(() => { L.state.activeRoutineId = 'R3'; });
      return { ...before, after: L.weekNeed('2026-11-30'), plans: JSON.stringify(L.state.weekPlans || []) };
    }, [R5, sess2]);
    ok(b4.need === 5 && b4.weeks === 0 && b4.best === 2, '10. REV48-4: on a routine, a week of one Blank Session reads 1 of 5 on the Monday after, so the streak ends there (best 2, Nov 16 and Nov 23)', b4);
    ok(b4.after === 5 && b4.plans === JSON.stringify([{ id: '2026-11-30', r: 'R5', n: 5 }]), '10. REV48-4: a change of routine keeps that week read against the routine it ended with', b4);
    ok(!B4.errors.length, '10. no page error', B4.errors);
    await B4.browser.close();
  }

  if (run(11)) {
    const it = (u, exId) => [{ uid: u, exId, sets: 3, repMin: 6, repMax: 10, rir: 2, rest: 120, ss: null }];
    // Sunday, Tuesday and Thursday on fixed weekdays (Monday first, as a weekly routine keeps its days).
    const R3 = { id: 'R3', name: 'Three Days', schedule: 'weekly', days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((n, i) => (i === 1 || i === 3 || i === 6 ? { id: 'w' + i, name: ['', 'Push', '', 'Pull', '', '', 'Legs'][i], items: it('u' + i, ['', 'bench', '', 'bbRow', '', '', 'backSquat'][i]) } : { id: 'w' + i, name: 'Rest', rest: true, items: [] })) };
    const ses = [];
    const add = (date, di) => ses.push({ id: 'q' + ses.length, date, t: Date.parse(date + 'T09:00:00Z'), dayIdx: di, dayName: R3.days[di].name, routineId: 'R3', dayId: R3.days[di].id, pw: 3, notes: '', ex: [{ exId: R3.days[di].items[0].exId, sets: [{ w: 135, r: 8, done: true }] }] });
    for (const [d, di] of [['2026-11-22', 6], ['2026-11-24', 1], ['2026-11-26', 3], ['2026-11-29', 6], ['2026-12-01', 1], ['2026-12-03', 3], ['2026-12-06', 6], ['2026-12-08', 1]]) add(d, di);
    const P = await open(FILE, { w: 390, h: 844, clock: '2026-12-08T18:00:00' });
    const r = await P.page.evaluate(([R3, ses]) => {
      const L = window.__ironlog; const S = L.state;
      S.settings.onboarded = true; S.settings.unit = 'lb'; S.routines = [R3]; S.activeRoutineId = 'R3'; S.sessions = ses;
      S.settings.hidden = (S.settings.hidden || []).filter(k => k !== 'today:week');
      // A plan kept with the week of Sunday Nov 29, as a change of plan that week would have kept it.
      S.weekPlans = [{ id: '2026-11-29', r: '', n: 1 }];
      L.state = L.normalize(S); L.invalidate(); L.saveNow();
      // The setting, by its control in Settings > You (3.0; Settings > Your Training on the one long page before).
      L.ui.tab = 'settings'; L.render(); L.ACT.setOpen({ dataset: { g: 'you' } });
      const sel = document.querySelector('#view select[data-set="weekFrom"]');
      const opts = sel ? [...sel.options].map(o => o.textContent.trim()) : [];
      if (sel) { sel.value = '6'; sel.dispatchEvent(new Event('change', { bubbles: true })); }
      const set = L.state.settings.weekFrom;
      L.ui.pages = []; L.ui.tab = 'today'; L.ui.folds['today:week'] = true; L.ui.wkView = 'week'; L.render();
      // 3.0: the week's count is the ring's on Today's card; This Week's line says what is still to come, and the count once nothing is.
      const ring = () => { const e = document.querySelector('#view .hero .ring'); return e ? e.getAttribute('aria-label') || '' : ''; };
      const ring1 = ring();
      const bar = [...document.querySelectorAll('#wkbar .w')].map(b => ((b.querySelector('.wd') || {}).textContent || '') + ' ' + ((b.querySelector('.dn') || {}).textContent || ''));
      const sub = (document.querySelector('[data-sk="today:week"] .sec-s') || { innerText: '' }).innerText;
      const ws = L.weekStart('2026-12-08'), need = L.weekNeed(ws), past = L.weekNeed('2026-11-29');
      // A rest on Thursday Dec 10, the week's third workout.
      L.act(() => { L.state.breaks = L.withSpan(L.state.breaks || [], { k: 'rest', from: '2026-12-10', to: '2026-12-10' }); });
      L.render();
      const sub2 = (document.querySelector('[data-sk="today:week"] .sec-s') || { innerText: '' }).innerText;
      const ring2 = ring();
      const st = L.weekStreak();
      L.ui.wkView = 'month'; L.render();
      const g = document.querySelector('.cal-inline .cal-g') || document.querySelector('.cal-g');
      const kids = g ? [...g.children] : [];
      const head = kids.slice(0, 7).map(x => x.textContent.trim());
      const lead = kids.slice(7).findIndex(x => x.textContent.trim() !== '');
      // Back to Monday: the plan kept on Sunday Nov 29 belongs to the week of Monday Nov 30.
      L.act(() => { delete L.state.settings.weekFrom; });
      return { opts, set, bar, sub, ring1, ws, need, past, sub2, ring2, streak: st.weeks, head, lead, monday: L.weekNeed('2026-11-30'), saved: __stored() };
    }, [R3, ses]);
    ok(r.opts.join() === 'Monday,Tuesday,Wednesday,Thursday,Friday,Saturday,Sunday' && r.set === 6, '11. Settings > You has Week Starts On, any day, and Sunday sets it', { opts: r.opts, set: r.set });
    ok(r.bar.join() === 'Su 6,Mo 7,Tu 8,We 9,Th 10,Fr 11,Sa 12', "11. Today's week bar starts on Sunday", r.bar);
    ok(r.ws === '2026-12-06' && r.need === 3 && /^2 of 3 workouts this week/.test(r.ring1) && r.sub === 'Pull on Thursday', '11. This Week is Sunday Dec 6 to Saturday: Legs on Sunday and Push on Tuesday done, 2 of 3', r);
    ok(/^2 of 2 workouts/.test(r.sub2) && /^2 of 2 workouts this week/.test(r.ring2) && r.streak === 3, "11. a rest on Thursday leaves the week asking 2, done, and the streak reads Sunday's weeks (3, this one with them)", r);
    ok(r.head.join() === 'Su,Mo,Tu,We,Th,Fr,Sa' && r.lead === 2, "11. the calendar's columns start on Sunday: December 1, a Tuesday, is the third", { head: r.head, lead: r.lead });
    ok(r.past === 1 && r.monday === 1, '11. a plan kept with the week of Sunday Nov 29 reads with it, and with the week of Monday Nov 30 once the week starts on Monday', r);
    ok(!P.errors.length, '11. no page error', P.errors);
    await P.browser.close();
    // An account a phone on this build syncs asks for its level: a phone on 2.83 beside it stops and says to update.
    if (FILE === 'index.html') {
      const path = require('path');
      const { phoneOf, accountOf, sourceAt } = require('./sim');
      const { rowsDb } = require('./rowsdb');
      const OLD = sourceAt('c8afa07679a1318d4e4539d35502d6d33be2de46');
      const R = await rowsDb(); const C = accountOf({ rows: { R, name: 'acct-week11' } }); const clock = { t: Date.UTC(2026, 11, 8, 10) };
      const mk = (id, date) => ({ id, date, dayIdx: 0, dayName: 'Day 1', notes: '', ex: [{ exId: 'bench', sets: [{ w: 60, r: 8, rir: 2 }] }] });
      const B = await phoneOf(OLD, { name: 'B', clock, seed: 41 }).start(S => { S.sessions.push(mk('s1', '2026-11-30')); S.settings.onboarded = true; });
      clock.t += 2000; await B.tick(); B.signIn(C); await B.sync();
      const A = await phoneOf(path.join(__dirname, '..'), { name: 'A', clock, seed: 42 }).start(); A.signIn(C); await A.sync();
      for (let i = 0; i < 3; i++) { clock.t += 61000; for (const Q of [A, B]) { await Q.tick(); await Q.sync(); } }
      ok(B.E.cloud.status === 'offline' && /^Update the app/.test(B.E.cloud.err || '') && A.E.cloud.status === 'synced', '11. a phone on 2.83 beside this build stops and says to update', { B: [B.E.cloud.status, B.E.cloud.err], A: A.E.cloud.status });
      await R.close();
    }
  }

  if (run(12)) {
    const it = (u, exId, lo = 6, hi = 10) => [{ uid: u, exId, sets: 3, repMin: lo, repMax: hi, rir: 2, rest: 120, ss: null }];
    const rest = id => ({ id, name: 'Rest', rest: true, items: [] });
    const week = (id, days) => ({ id, name: id, schedule: 'weekly', days });
    // Monday first, as a weekly routine keeps its days.
    const FIVE = week('R5', [{ id: 'f1', name: 'Chest', items: it('a1', 'bench') }, { id: 'f2', name: 'Back', items: it('a2', 'bbRow') }, { id: 'f3', name: 'Shoulders', items: it('a3', 'ohp') }, { id: 'f4', name: 'Legs', items: it('a4', 'backSquat') }, { id: 'f5', name: 'Arms', items: it('a5', 'dbCurl') }, rest('f6'), rest('f7')]);
    const SUN = week('RS', [{ id: 'g1', name: 'Chest', items: it('b1', 'bench') }, rest('g2'), { id: 'g3', name: 'Shoulders', items: it('b3', 'ohp') }, rest('g4'), rest('g5'), rest('g6'), { id: 'g7', name: 'Legs', items: it('b7', 'backSquat') }]);
    const HL = week('RH', [rest('h1'), rest('h2'), { id: 'h3', name: 'Light', items: it('c3', 'bench', 12, 15) }, rest('h4'), rest('h5'), rest('h6'), { id: 'h7', name: 'Heavy', items: it('c7', 'bench', 4, 6) }]);
    const THREE = week('R3', [{ id: 'k1', name: 'Chest', items: it('d1', 'bench') }, rest('k2'), { id: 'k3', name: 'Shoulders', items: it('d3', 'ohp') }, rest('k4'), { id: 'k5', name: 'Arms', items: it('d5', 'dbCurl') }, rest('k6'), rest('k7')]);
    const ses = (R, id, date, di, w = 40, r = 8) => { const d = R.days[di]; return { id, date, t: Date.parse(date + 'T09:00:00Z'), dayIdx: di, dayId: d.id, dayName: d.name, routineId: R.id, notes: '', ex: [{ exId: d.items[0].exId, note: '', rr: [d.items[0].repMin, d.items[0].repMax], sets: [1, 2, 3].map(() => ({ w, r, rir: 2, warm: false, drop: false, done: true })) }] }; };
    // A phone on `day` with routine R, its sessions and breaks, the week starting on Sunday; answers Today's card.
    const on = async (day, R, sessions, breaks) => {
      const P = await open(FILE, { w: 390, h: 844, clock: day + 'T10:00:00' });
      await P.page.evaluate(([R, sessions, breaks]) => {
        const L = window.__ironlog; const S = L.state;
        S.settings.onboarded = true; S.settings.unit = 'lb'; S.settings.hidden = []; S.settings.weekFrom = 6;
        S.routines = [R]; S.activeRoutineId = R.id; S.sessions = sessions; S.breaks = breaks || [];
        localStorage.setItem(L.KEY + '.installLater', '1'); localStorage.setItem(L.KEY + '.tipWake', '1');
        L.state = L.normalize(JSON.parse(JSON.stringify(S))); L.invalidate(); L.saveNow(); L.ui.tab = 'today'; L.render();
      }, [R, sessions, breaks]);
      await wait(200);
      // Today's card: its workout, the notice on it (3.0's "#notice": "Moved from Sunday"; "Carried over" on 2.98's banner), and the workout named as next under one done today.
      P.card = () => P.page.evaluate(() => { const h = document.querySelector('#view .hero'); const t = e => ((e || {}).textContent || '').replace(/\s+/g, ' ').trim(); return { title: t(h && h.querySelector('h2')), banner: t(h && h.querySelector('#notice')), next: t(h && h.querySelector('.nxt b')) }; });
      return P;
    };
    // Sunday Dec 6, the week's first day, last week's five done: nothing of this week is behind.
    let P = await on('2026-12-06', FIVE, [0, 1, 2, 3, 4].map(i => ses(FIVE, 'a' + i, '2026-11-3' + (i === 0 ? '0' : ''), i)).map((x, i) => ({ ...x, date: ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'][i] })));
    const a = await P.card();
    ok(a.title !== 'Chest' && !/Carried over|Left over from/i.test(a.banner), "12. Sunday, the week's first day: Monday's workout is not carried over (REV49-6)", a);
    // The same Sunday, Bench Heavy on Sundays and Light on Wednesdays: Next Session is today's Heavy.
    await P.page.evaluate(([R, sessions]) => {
      const L = window.__ironlog; L.act(() => { L.state.routines = [R]; L.state.activeRoutineId = R.id; L.state.sessions = sessions; });
      L.render();
    }, [HL, [ses(HL, 'h1', '2026-11-22', 6, 80, 5), ses(HL, 'l1', '2026-11-25', 2, 50, 13), ses(HL, 'h2', '2026-11-29', 6, 80, 5), ses(HL, 'l2', '2026-12-02', 2, 50, 13)]]);
    await wait(400);
    // What the lift is asked next is on its own page in 3.0 (Stats' "Next Session" line before).
    const next = await P.page.evaluate(() => { const p = window.__t.lift('bench'); return p ? p.next : null; });
    ok(next && /175\slb/.test(next) && !/110\slb/.test(next), "12. Next Session is the Heavy day's, due today, not Wednesday's Light (REV49-6)", next);
    // The weekday letters over Consistency's and Take a Break's columns.
    const letters = await P.page.evaluate(() => {
      const L = window.__ironlog; L.ui.pages = []; L.ui.tab = 'dash'; L.ui.folds['dash:consistency'] = true; L.render();
      const heat = [...document.querySelectorAll('#view [data-sk="dash:consistency"] .cwk > b')].map(e => e.textContent.trim()).join('');
      // Take a Break's days are its "Pick the Days" (3.0: one sheet, a length picked first).
      L.ui.tab = 'today'; L.render(); L.ACT.brkOpen({ dataset: { k: 'rest' } });
      const len = document.querySelector('#modal select[data-bind="brkFor"]'); if (len) { len.value = '0'; len.dispatchEvent(new Event('change', { bubbles: true })); }
      const brk = [...document.querySelectorAll('#modal .brk-wk .brk-wl')].map(e => e.textContent.trim()).join('');
      const cells = [...document.querySelectorAll('#modal .brk-wk .brk-d')];
      const first = cells[0] ? cells[0].getAttribute('data-d') : null;
      return { heat, brk, first };
    });
    ok(letters.heat === 'SMTWTFS' && letters.brk === 'SMTWTFS' && letters.first && new Date(letters.first + 'T12:00:00').getDay() === 0, "12. the weekday letters over Consistency's and Take a Break's columns start on Sunday, as the columns do (REV49-8)", letters);
    ok(!P.errors.length, '12. no page error on Sunday', P.errors);
    await P.browser.close();
    // Monday Dec 7, Sunday's Legs not done: it is carried over.
    P = await on('2026-12-07', SUN, [ses(SUN, 'b1', '2026-12-02', 2)]);
    const b = await P.card();
    ok(b.title === 'Legs' && /^Left over from Sunday/.test(b.banner), "12. Monday: Sunday's Legs, earlier this week and not done, is carried over (REV49-6)", b);
    await P.browser.close();
    // Wednesday Dec 9: Chest done Monday, a rest day Tuesday, Arms done early today; Wednesday's Shoulders let go with Skip It.
    P = await on('2026-12-09', THREE, [ses(THREE, 's1', '2026-12-07', 0), ses(THREE, 's2', '2026-12-09', 4)], [{ id: '2026-12-08', k: 'rest', from: '2026-12-08', to: '2026-12-08' }]);
    // Today's card in 3.0 shows Arms, done, and names Shoulders as next (it stood as the card's own title before): its sheet has "Skip It".
    const c0 = await P.card();
    await P.page.click('#view .hero [data-act="startAltOpen"]'); await wait(200);
    await P.page.click('#modal [data-act="altGo"][data-go="skipIt"]'); await wait(300);
    const c = await P.page.evaluate(() => { const L = window.__ironlog; const s = L.weekStreak(); return { skips: (L.state.breaks || []).filter(x => x.k === 'skip').map(x => x.on), need: L.weekNeed('2026-12-06'), done: L.weekSessions('2026-12-06'), met: s.done }; });
    ok(c0.next === 'Shoulders' && c.skips.join() === '2026-12-09' && c.need === 2 && c.done === 2 && c.met, "12. Skip It keeps the skip on Wednesday, the workout's day, so the week asks 2 and is met (REV49-7)", { card: c0, ...c });
    ok(!P.errors.length, '12. no page error', P.errors);
    await P.browser.close();
  }

  if (run(13)) {
    /* Mondays and Tuesdays since July, a Thursday every other week, on no plan; then a fixed week of four picked on Wednesday Dec 23. `after`: the
       workouts done since, [date, day of the plan, or null for one of their own]; `here`, whether the old ones were logged in the app. */
    const at = async (clock, after = [], here = false) => {
      const P = await open(FILE, { w: 390, h: 844, clock: clock + 'T17:30:00', rir: 'hide' });
      const got = await P.page.evaluate(([after, here]) => {
        const L = window.__ironlog, S = L.state, LB = 0.45359237, A = ['bench', 'bbRow', 'ohp'], B = ['backSquat', 'rdl', 'standCalf'], add = (d, n) => new Date(Date.parse(d + 'T12:00Z') + n * 864e5).toISOString().slice(0, 10);
        const day = (id, name, ex) => ({ id, name, rest: !ex, items: (ex || []).map((exId, i) => ({ uid: id + i, exId, sets: 3, repMin: 6, repMax: 10, rir: 2, rest: 120, ss: null })) });
        S.routines = [{ id: 'R1', name: 'Upper Lower', schedule: 'weekly', days: [day('D1', 'Upper A', A), day('D2', 'Lower A', B), day('D3', 'Rest'), day('D4', 'Upper B', A), day('D5', 'Lower B', B), day('D6', 'Rest'), day('D7', 'Rest')] }]; S.activeRoutineId = 'R1';
        const one = (date, ex, plan) => ({ id: 's' + date, date, dayIdx: plan ? +plan[1] - 1 : 0, dayId: plan, dayName: plan ? 'x' : 'Mine', routineId: plan ? 'R1' : '', ...(plan ? { pw: 4 } : { free: true }), notes: '', ex: ex.map(exId => ({ exId, rr: plan || here ? [6, 10] : null, ...(plan ? { ps: 3 } : {}), sets: [8, 8, 7].map(r => ({ w: 135 * LB, r, rir: null, u: 'lb' })) })) });
        S.sessions = []; for (let w = 0; w < 25; w++) { const m = add('2026-07-06', 7 * w); S.sessions.push(one(m, A)); if (w < 24) S.sessions.push(one(add(m, 1), B)); if (w < 24 && w % 2) S.sessions.push(one(add(m, 3), A)); }
        for (const [d, plan] of after) S.sessions.push(one(d, plan === 'D5' || plan === 'D2' ? B : A, plan));
        Object.assign(S.settings, { onboarded: true, unit: 'lb' }); for (const k of ['.installLater', '.tipWake', '.iconSeen']) localStorage.setItem(L.KEY + k, '1');
        L.state = L.normalize(S); L.invalidate(); L.saveNow(); const read = tab => { L.ui.tab = tab; L.render(); for (const d of document.querySelectorAll('#view details')) d.open = true; return document.getElementById('view').innerText.replace(/\s+/g, ' '); };
        return { today: read('today'), stats: read('dash') };
      }, [after, here]);
      ok(!P.errors.length, '13. no page errors', P.errors.slice(0, 2)); await P.browser.close(); return got;
    };
    const owes = t => (t.match(/left over|carried over|missed|behind|planned mon|\b\d ?\/ ?4\b|\d of 4\b/gi) || []), a = await at('2026-12-23');
    ok(/Start (Workout|Now)/i.test(a.today) && !owes(a.today).length, '13. six months of workouts brought in and a plan picked today: Today has the workout to do and owes nothing', [owes(a.today), a.today.slice(0, 400)]);
    ok(!/sets a week|averaging/i.test(a.stats.split(/Work Toward/i)[1]?.split(/Exercises|All-Time/i)[0] ?? ''), '13. Stats asks for no weekly sets by a plan not begun', a.stats.slice(0, 500));
    ok(/25[- ]week/i.test(a.today + a.stats), '13. the 25-week streak stays', a.today.slice(0, 200));
    const first = [['2026-12-24', 'D4'], ['2026-12-25', 'D5']], b = await at('2026-12-26', first); ok(!owes(b.today).filter(x => !/4/.test(x)).length && !/missed/i.test(b.stats), "13. its first two workouts done on Thursday and Friday: Monday and Tuesday weren't missed", owes(b.today));
    const c = await at('2027-01-04', [...first, ['2026-12-28', 'D1'], ['2026-12-29', 'D2'], ['2026-12-31', 'D4'], ['2027-01-01', 'D5']]); ok(/\b0 ?\/ ?4\b/.test(c.today), '13. after a full week on it the week is counted by it: 0/4 on Monday', c.today.slice(0, 300));
    const d = await at('2027-01-04', [...first, ['2026-12-28', 'D1']]); ok(/1 of 4|missed/i.test(d.today + d.stats), '13. and a full week cut short says so', [d.today.slice(0, 300), d.stats.slice(0, 400)]);
    const e = await at('2027-01-06', [...first, ['2026-12-28', 'D1'], ['2026-12-29', 'D2'], ['2026-12-31', null], ['2027-01-01', null], ['2027-01-04', null]], true); ok(/\b1 ?\/ ?4\b/.test(e.today), '13. one who logs workouts of their own beside the plan is still counted by it: 1/4', e.today.slice(0, 300));
  }
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})();
