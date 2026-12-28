// The screen frame (2.78.1): the page scrolls inside #page and the document never does, so nothing scrolls under the
// bars along the bottom (the tab bar, the rest timer) for an iPhone to misplace them (a tester's iPhone, 2026-11-25:
// after a picker or the keyboard, the tab bar stood halfway up History over the page). A feature suite (CLAUDE.md,
// Tests). On the build before (`node tests/frame.js baselines/r125.html`), 2.78: section 1's checks that the document
// stays at its top fail, while its tab-bar checks pass (in Chromium a bar pinned to the screen never moves; only an
// iPhone moves it), and section 2 fails, having no watch; 3 passes (a guard), and 4 fails only on the document having
// scrolled, the sheet holding the page there too; 5 passes on 2.78 and fails on 2.78.1 as first pushed (d06c8176),
// which counted the status bar twice inside the frame (REV33-1); 6 fails on 2.78.1 and on 2.78.2 before the keyboard
// fit (`node tests/frame.js baselines/r126.html`), but for its guards: with the keyboard up the bars stayed and the
// screen stayed moved, as V's iPhone showed (NEW-224).
//   1  The document never scrolls: on every tab, a long page scrolled by the wheel and (in Chromium) by touch moves the page inside
//      the frame; the document stays at its top, and the tab bar's bottom and the rest timer stay on the screen's
//      bottom edge, as they were before the scroll.
//   2  The document is put back: moved as iOS moves it to show a field above the keyboard, it is put back once no
//      field is typed in (a field losing focus, the visible area changing, the document scrolling), and left alone
//      while one is typed in or the screen is zoomed in.
//   3  (a guard) The suites' sideways checks still see a page wider than the screen: an element wider than the screen
//      in the page makes the frame wider than it shows, so those checks are not empty.
//   4  (a guard) An open sheet holds the page still under it, and the page keeps where it was once the sheet closes.
//   5  With a notched iPhone's status bar (47 px), the frame adds no second status bar: the update bar and Stats' jump
//      bar stick right under the status bar, and whatever the app scrolls into view (a Stats jump, the menu's
//      backups, the next exercise after a lift's last set) lands its own scroll margin under it, where 2.78 put it.
//   6  The keyboard: with none up a field typed in changes nothing; with one up for a field low on the screen, which
//      iOS moved the screen up to show, the tab bar and the rest timer step aside, the screen is put back, the page
//      ends where the keyboard begins and the field shows where iOS had shown it, above the keyboard; the keyboard's
//      height is kept (the number pad's apart); going on to the next field keeps the bars aside; once the keyboard goes all comes back. With
//      the height known, a field is fitted for as it takes focus, before the keyboard shows, and nothing then moves;
//      when no keyboard shows (one attached to the phone) all is given back; a field outside the page is left alone.
//   7  The phone keeps its place (2.93, item 53): each screen is shown where it was left, by the tab bar and by Back,
//      and a tap on the tab already open scrolls it to its top.
//   8  A tick during or just after a scroll is ignored (2.93, item 67): a tap on a set's tick within TICK_SCROLL_MS of
//      the lifter's own scroll ticks nothing; once the page is still, the same tap ticks the set. A scroll the app
//      makes itself is not the lifter's and holds no tick back.
// On 2.92 (`node tests/frame.js baselines/r141.html` once it is kept, or a checkout of 2.92) sections 7 and 8 fail.
// FRAME_ONLY=1,2 runs some sections.
const { open, ENGINE } = require('./h');
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 1200) : ''); } else console.log('ok  ', m); return !!c; };
const FILE = process.argv[2] || 'index.html';
const ONLY = process.env.FRAME_ONLY ? process.env.FRAME_ONLY.split(',') : null;
const run = n => !ONLY || ONLY.includes(String(n));
const wait = ms => new Promise(r => setTimeout(r, ms));
// The element the page scrolls in: the frame, or the document on a build before it.
const PAGE = `(document.getElementById('page') || document.scrollingElement)`;

async function phone(touch) {
  const P = await open(FILE, { w: 390, h: 844, touch, clock: '2026-11-25T10:00:00' });
  await P.page.evaluate(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.makeDemo();
    for (const k of ['installLater', 'acctLater', 'tipWake']) localStorage.setItem(L.KEY + '.' + k, '1');
    L.saveNow(); L.ui.tab = 'history'; L.render(); });
  await wait(200);
  return P;
}
// Where things stand: the document's scroll, the page's, and the bars' edges against the screen's.
const at = P => P.page.evaluate(PAGE => {
  const pg = eval(PAGE), tabs = document.getElementById('tabs').getBoundingClientRect(), tm = document.getElementById('timer');
  const t = tm && !tm.hidden && tm.getClientRects().length ? tm.getBoundingClientRect() : null;
  return { doc: Math.round(window.scrollY), page: Math.round(pg.scrollTop), tabsBottom: Math.round(tabs.bottom), tabsTop: Math.round(tabs.top), timerBottom: t ? Math.round(t.bottom) : null, screen: innerHeight };
}, PAGE);

(async () => {
  if (run(1)) {
    // By touch only in Chromium: Playwright's WebKit can tap but cannot drag a finger the browser scrolls by (a touch
    // event made in the page scrolls nothing), so WebKit takes the wheel alone.
    if (ENGINE !== 'chromium') console.log(`note frame section 1 (${ENGINE}): scrolled by the wheel; the drag by touch runs in Chromium`);
    for (const touch of ENGINE === 'chromium' ? [false, true] : [false]) {
      const P = await phone(touch);
      const how = touch ? 'by touch' : 'by the wheel';
      for (const tab of ['history', 'dash', 'settings', 'program', 'today']) {
        await P.page.evaluate(t => { const L = window.__ironlog; L.ui.tab = t; L.ui.pages = []; L.render();
          // 3.0: Settings is a short list of pages; its longest, "Workout", is what scrolls.
          if (t === 'settings') L.ACT.setOpen({ dataset: { g: 'workout' } });
          document.querySelectorAll('#view details').forEach(d => { d.open = true; }); }, tab);
        await wait(150);
        const before = await at(P);
        if (touch) {
          // A finger dragged up the middle of the screen, as a lifter reads down the page: the browser's own touch input,
          // which scrolls as a finger does (a touch event made in the page scrolls nothing).
          const cdp = await P.ctx.newCDPSession(P.page);
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 195, y: 600 }] });
          for (let y = 590; y >= 100; y -= 10) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 195, y }] });
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        } else {
          await P.page.mouse.move(195, 420);
          await P.page.mouse.wheel(0, 700);
        }
        await wait(350);
        const after = await at(P);
        ok(after.page > 0 && after.doc === 0, `1. ${tab}, scrolled ${how}: the page moves inside the frame, the document stays at its top`, { before, after });
        ok(after.tabsBottom === after.screen && after.tabsBottom === before.tabsBottom, `1. ${tab}, scrolled ${how}: the tab bar's bottom is the screen's bottom edge, as before the scroll`, { before, after });
      }
      // A session with the rest timer running: the timer sits on the tab bar, and stays there as the session scrolls.
      // Started once the page is still: since 2.94 a tap while the lifter's scroll still moves the page is part of the
      // scroll, as on a phone's own screens (section 8), and a touch scroll here glides on after the finger lifts.
      await P.page.evaluate(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); });
      for (let y = -1, n = 0; n < 40; n++) { const now = await P.page.evaluate(PAGE => eval(PAGE).scrollTop, PAGE); if (now === y) break; y = now; await wait(150); }
      await wait(400);
      await P.page.click('.hero [data-act="startSession"]');
      await wait(300);
      // A set ticked starts the rest timer, as at the gym.
      await P.page.fill('.sg input[data-f="w"]', '50');
      await P.page.evaluate(() => { const a = document.activeElement; if (a && a.blur) a.blur(); });
      await P.page.click('[data-act="sDone"]');
      await wait(400);
      const t0 = await at(P);
      await P.page.mouse.move(195, 420);
      await P.page.mouse.wheel(0, 600);
      await wait(300);
      const t1 = await at(P);
      ok(t0.timerBottom !== null && t1.timerBottom === t0.timerBottom && t1.timerBottom <= t1.tabsTop + 1 && t1.doc === 0 && t1.page > 0, `1. a session scrolled ${how}: the rest timer stays on the tab bar, where it was`, { t0, t1 });
      await P.browser.close();
    }
  }

  if (run(2)) {
    const P = await phone(true);
    // iOS moves the document to show a field above the keyboard, though the document has nothing to scroll: here the
    // document is given room for a moment and moved, as iOS leaves it.
    const move = () => P.page.evaluate(() => { document.documentElement.style.height = '200%'; document.body.style.height = '200%'; window.scrollTo(0, 300); return window.scrollY; });
    const unroom = () => P.page.evaluate(() => { document.documentElement.style.removeProperty('height'); document.body.style.removeProperty('height'); });
    const docY = () => P.page.evaluate(() => Math.round(window.scrollY));
    const hasSettle = await P.page.evaluate(() => typeof window.__ironlog.frameSettle === 'function');
    ok(hasSettle, '2. the app has a watch that puts the document back');
    // A field typed in: left where iOS holds it while the keyboard is up.
    await P.page.evaluate(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); });
    await wait(100);
    await P.page.click('.hero [data-act="startSession"]');
    await wait(300);
    const field = '.sg input[data-f="w"]';
    await P.page.focus(field);
    const moved = await move();
    await P.page.evaluate(() => window.dispatchEvent(new Event('scroll')));
    await wait(100);
    ok(moved === 300 && (await docY()) === 300, '2. while a field is typed in, the document is left where iOS holds it', { moved, now: await docY() });
    // The field loses focus (the keyboard goes): the document is put back.
    await P.page.evaluate(() => document.activeElement.blur());
    await wait(450);
    ok((await docY()) === 0, '2. once the field loses focus, the document is put back at its top', { now: await docY() });
    // A picker (a select) that leaves the document moved without a field typed in: the visible area changing (its
    // size, or where it sits) puts it back. Moved and told in one task and read in it, before the document's own
    // scroll event (which comes in a later task) could put it back instead (REV33-5).
    for (const ev of ['resize', 'scroll']) {
      const vvBack = await P.page.evaluate(ev => {
        const vv = window.visualViewport; if (!vv) return null;
        document.documentElement.style.height = '200%'; document.body.style.height = '200%'; window.scrollTo(0, 300);
        const moved = window.scrollY; vv.dispatchEvent(new Event(ev));
        return { moved, after: Math.round(window.scrollY) };
      }, ev);
      ok(vvBack && vvBack.moved === 300 && vvBack.after === 0, `2. the visible area's ${ev} with no field typed in puts the document back`, vvBack);
      await wait(100);
    }
    // The document scrolled with no field typed in: put back at once.
    await move();
    await P.page.evaluate(() => window.dispatchEvent(new Event('scroll')));
    await wait(100);
    ok((await docY()) === 0, '2. the document scrolling with no field typed in is put back at once', { now: await docY() });
    // Zoomed in by the lifter: the visible area moves on purpose and is left alone.
    const zoomLeft = await P.page.evaluate(() => {
      const vv = window.visualViewport; if (!vv || typeof window.__ironlog.frameSettle !== 'function') return null;
      document.documentElement.style.height = '200%'; document.body.style.height = '200%'; window.scrollTo(0, 300);
      Object.defineProperty(vv, 'scale', { configurable: true, get: () => 2 });
      window.__ironlog.frameSettle();
      const y = window.scrollY;
      delete vv.scale;
      return y;
    });
    ok(zoomLeft === 300, '2. zoomed in, the visible area is left where the lifter moved it', { zoomLeft });
    await unroom();
    await P.browser.close();
  }

  if (run(3)) {
    const P = await phone(false);
    const w = await P.page.evaluate(PAGE => {
      const pg = eval(PAGE), v = document.getElementById('view');
      const before = pg.scrollWidth - pg.clientWidth;
      const wide = document.createElement('div'); wide.style.width = '700px'; wide.style.height = '10px'; v.appendChild(wide);
      const after = pg.scrollWidth - pg.clientWidth; wide.remove();
      return { before, after };
    }, PAGE);
    ok(w.before === 0 && w.after >= 300, '3. (a guard) an element wider than the screen makes the frame wider than it shows, so the suites\' sideways checks see it', w);
    await P.browser.close();
  }

  if (run(4)) {
    const P = await phone(false);
    await P.page.mouse.move(195, 420);
    await P.page.mouse.wheel(0, 500);
    await wait(250);
    const y0 = (await at(P)).page;
    // Opened as the menu button opens it, without scrolling the page back to the button (the bar scrolls away with it).
    await P.page.evaluate(() => window.__ironlog.ACT.menuOpen());
    await wait(300);
    await P.page.mouse.move(195, 200);
    await P.page.mouse.wheel(0, 400);
    await wait(250);
    const held = await at(P);
    await P.page.evaluate(() => window.__ironlog.ACT.mClose());
    await wait(300);
    const back = await at(P);
    ok(y0 > 0 && held.page === y0 && held.doc === 0, '4. (a guard) an open sheet holds the page still under it', { y0, held });
    ok(back.page === y0 && back.doc === 0, '4. (a guard) the page is where it was once the sheet closes', { y0, back });
    await P.browser.close();
  }

  if (run(5)) {
    const NOTCH = 47;
    // Within a pixel: layout rounds sub-pixel heights.
    const at1 = (top, want) => Math.abs(top - want) <= 1;
    // env(safe-area-inset-top) is 0 in a desktop browser: every style rule that reads it is given what a notched
    // iPhone's home-screen app gives it, as tests/r70.js section 11 does.
    const notch = P => P.page.evaluate(n => { for (const sh of document.styleSheets) { let rules; try { rules = sh.cssRules; } catch (e) { continue; } for (const r of rules) { if (!r.style) continue; for (const k of [...r.style]) { const v = r.style.getPropertyValue(k); if (v.includes('safe-area-inset-top')) r.style.setProperty(k, v.replace(/env\(safe-area-inset-top[^)]*\)/g, n + 'px'), r.style.getPropertyPriority(k)); } } } }, NOTCH);
    const P = await phone(false);
    await notch(P);
    // The update bar, History scrolled far down under it.
    const upd = await P.page.evaluate(async PAGE => {
      const L = window.__ironlog; L.ui.tab = 'history'; L.render(); if (window.ironlogUpdateReady) window.ironlogUpdateReady();
      await new Promise(r => setTimeout(r, 200));
      eval(PAGE).scrollTo(0, 1200); await new Promise(r => setTimeout(r, 200));
      const b = document.getElementById('updbar'); return b && !b.hidden ? Math.round(b.getBoundingClientRect().top) : null;
    }, PAGE);
    ok(upd !== null && at1(upd, NOTCH), '5. the update bar sticks right under the status bar, History scrolled under it', { upd });
    // A Stats section opened from elsewhere (Today's lines open it with goDash): its heading lands its own scroll margin under the status bar.
    await P.page.evaluate(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); });
    await wait(300);
    const went = await P.page.evaluate(async PAGE => {
      window.__ironlog.ACT.goDash({ dataset: { sec: 'volume' } }); await new Promise(r => setTimeout(r, 400));
      const pg = eval(PAGE), el = document.getElementById('sec-volume');
      return el ? { top: Math.round(el.getBoundingClientRect().top), margin: parseFloat(getComputedStyle(el).scrollMarginTop), end: pg.scrollTop >= pg.scrollHeight - pg.clientHeight - 1 } : null;
    }, PAGE);
    ok(went && (went.end || at1(went.top, NOTCH + went.margin)), "5. a Stats section opened from Today lands its heading its own scroll margin under the status bar", went);
    // The menu's backups: 3.0's page "Your Data", opened at its top, its way back and its name just under the status bar.
    await P.page.mouse.move(195, 420); await P.page.mouse.wheel(0, 300); await wait(300);
    const data = await P.page.evaluate(async PAGE => { window.__ironlog.ACT.goBackup(); await new Promise(r => setTimeout(r, 400)); const e = document.querySelector('#view .bk'), h = document.querySelector('#view h2'), bars = [...document.querySelectorAll('header.top, #updbar')].filter(x => x.getClientRects().length).map(x => x.getBoundingClientRect().bottom); return e && document.querySelector('#setPage[data-g="data"]') ? { name: h.textContent.trim(), top: Math.round(e.getBoundingClientRect().top), under: Math.round(Math.max(...bars)), page: eval(PAGE).scrollTop } : null; }, PAGE);
    ok(data && data.name === 'Your Data' && data.page === 0 && data.under >= NOTCH && data.top >= data.under && data.top - data.under <= 16, "5. the menu's backups land Settings' data section under the status bar", data);
    await P.browser.close();
    // The next exercise after a lift's last set: the fold glide lands it its own scroll margin under the status bar.
    const G = await open(FILE, { w: 390, h: 664, touch: true, clock: '2026-11-04T18:00:00' });
    await notch(G);
    await G.page.evaluate(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.makeDemo(); for (const x of L.state.sessions) delete x.demo;
      for (const k of ['installLater', 'acctLater', 'tipWake']) localStorage.setItem(L.KEY + '.' + k, '1'); L.invalidate(); L.saveNow(); L.ui.tab = 'today'; L.ui.todayDay = 0; L.render(); });
    await G.page.click('.hero [data-act="startSession"]:not([data-light])');
    await wait(500);
    const n = await G.page.evaluate(() => window.__ironlog.state.draft.ex[0].sets.length);
    for (let si = 0; si < n; si++) {
      const p = await G.page.evaluate(([sel, PAGE]) => { const e = document.querySelector(sel); let r = e.getBoundingClientRect(); if (r.bottom > innerHeight - 200 || r.top < 80) eval(PAGE).scrollBy(0, r.top - innerHeight * 0.45); r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, [`[data-act="sDone"][data-b="0"][data-s="${si}"]`, PAGE]);
      await wait(300);
      await G.page.touchscreen.tap(p.x, p.y);
      await wait(si === n - 1 ? 2800 : 400);
    }
    const glide = await G.page.evaluate(() => { const a = document.getElementById('blk-1'); return { folded: !!document.querySelector('#blk-0.folded'), top: Math.round(a.getBoundingClientRect().top), margin: parseFloat(getComputedStyle(a).scrollMarginTop) }; });
    ok(glide.folded && at1(glide.top, NOTCH + glide.margin), "5. after a lift's last set the next exercise glides to its own scroll margin under the status bar", glide);
    await G.browser.close();
  }

  if (run(6)) {
    const P = await phone(true);
    const KB = 336;
    await P.page.evaluate(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); });
    await wait(100);
    await P.page.click('.hero [data-act="startSession"]');
    await wait(300);
    // A set ticked, so the rest timer shows.
    await P.page.click('[data-act="sDone"][data-b="0"][data-s="0"]');
    await wait(300);
    // The keyboard as an iPhone shows it: the visible area falls short of the screen by its height, the window does
    // not; and iOS moving the screen up by moveBy to show the field, the document given room for it as in section 2.
    const keys = (h, moveBy) => P.page.evaluate(([h, moveBy]) => {
      const vv = window.visualViewport;
      if (h) Object.defineProperty(vv, 'height', { configurable: true, get: () => innerHeight - h }); else delete vv.height;
      // Only as much room as the move takes: 3.0's workout, its lifts ahead folded, is short enough that a page of twice
      // the room would hold it whole and lose its scroll, which iOS never does.
      if (moveBy) { const h = `${innerHeight + moveBy}px`; document.documentElement.style.height = h; document.body.style.height = h; window.scrollTo(0, moveBy); }
      vv.dispatchEvent(new Event('resize'));
    }, [h, moveBy]);
    const unroom = () => P.page.evaluate(() => { document.documentElement.style.removeProperty('height'); document.body.style.removeProperty('height'); });
    // A field placed at y on the screen by the page's scroll; where it then is.
    const place = (sel, y) => P.page.evaluate(([sel, y]) => { const e = document.querySelector(sel); document.getElementById('page').scrollTop += e.getBoundingClientRect().top - y; return Math.round(e.getBoundingClientRect().top); }, [sel, y]);
    const look = sel => P.page.evaluate(sel => {
      const f = document.querySelector(sel).getBoundingClientRect(), pg = document.getElementById('page').getBoundingClientRect();
      const vis = id => { const e = document.getElementById(id); return !!e && !e.hidden && getComputedStyle(e).visibility === 'visible'; };
      return { keys: document.body.classList.contains('keys'), tabs: vis('tabs'), timer: vis('timer'), doc: Math.round(window.scrollY), pageBottom: Math.round(pg.bottom), top: Math.round(f.top), bottom: Math.round(f.bottom), screen: innerHeight, focused: document.activeElement === document.querySelector(sel) };
    }, sel);
    // 3.0: an exercise ahead is folded to one line; a tap on it opens its sets.
    await P.page.click('[data-act="bOpen"][data-b="1"]');
    await wait(400);
    // The field low on the screen is a weight: over a reps field 3.0 stands a bar of its own on the keypad (tests/set-extras.js).
    const low = '.sg input[data-f="w"][data-b="1"][data-s="1"]', high = '.sg input[data-f="r"][data-b="1"][data-s="0"]', next = '.sg input[data-f="w"][data-b="1"][data-s="2"]';
    const shown = await P.page.evaluate(() => !document.getElementById('timer').hidden);
    ok(shown, '6. (a guard) the rest timer shows, a set ticked', { shown });

    // No keyboard, as in every other suite: a field typed in changes nothing.
    await place(low, 700);
    await P.page.focus(low);
    await wait(150);
    const none = await look(low);
    ok(!none.keys && none.tabs && none.timer && none.pageBottom === none.screen, '6. with no keyboard up, a field typed in leaves the page and the bars as they are', none);

    // The keyboard comes for a field low on the screen, and iOS moves the screen up to show the field above it.
    const y0 = none.top, lift = none.bottom - (none.screen - KB) + 20;
    await keys(KB, lift);
    await wait(150);
    const up = await look(low);
    ok(up.keys && !up.tabs && !up.timer, '6. with the keyboard up, the tab bar and the rest timer step aside', up);
    ok(up.doc === 0 && Math.abs(up.pageBottom - (up.screen - KB)) <= 1, '6. the screen is put back, nothing under the status bar, and the page ends where the keyboard begins', up);
    ok(up.focused && up.bottom <= up.screen - KB - 15 && up.top >= 15 && Math.abs(up.top - (y0 - lift)) <= 1, '6. the field shows above the keyboard, where iOS had shown it', { ...up, was: y0 - lift });
    // Kept for the number pad (a set's fields), apart from the letters' keyboard.
    const learned = await P.page.evaluate(() => [Number(localStorage.getItem(window.__ironlog.KEY + '.keysHNum')), localStorage.getItem(window.__ironlog.KEY + '.keysH')]);
    ok(learned[0] === KB && learned[1] === null, "6. the number pad's height is kept on this phone, apart from the letters' keyboard", { learned });

    // On to the next field with the keyboard's arrows: the bars stay aside throughout.
    await P.page.evaluate(n => document.querySelector(n).focus(), next);
    const mid = await look(next);
    await wait(350);
    const on = await look(next);
    ok(mid.keys && on.keys && !on.tabs && on.doc === 0 && on.bottom <= on.screen - KB - 15 && on.top >= 15, '6. going on to the next field keeps the bars aside and shows that field above the keyboard', { mid, on });

    // Done: the keyboard goes.
    await P.page.evaluate(() => document.activeElement.blur());
    await keys(0, 0);
    await unroom();
    await wait(400);
    const gone = await look(low);
    ok(!gone.keys && gone.tabs && gone.timer && gone.doc === 0 && gone.pageBottom === gone.screen, '6. once the keyboard goes, the page has its full height and the bars are back', gone);

    // The next time, the keyboard's height known: a field low on the screen is shown above where the keyboard will
    // be as it takes focus, before the keyboard comes, so iOS has nothing to move.
    await place(low, 700);
    await P.page.focus(low);
    await wait(50);
    const before = await look(low);
    ok(before.keys && !before.tabs && before.doc === 0 && before.bottom <= before.screen - KB - 15 && Math.abs(before.pageBottom - (before.screen - KB)) <= 1, '6. with its height known, the page is fitted as the field takes focus, before the keyboard shows', before);
    await keys(KB, 0);
    await wait(150);
    const came = await look(low);
    ok(came.keys && came.doc === 0 && Math.abs(came.top - before.top) <= 1, '6. the keyboard then shows and nothing moves', { before, came });
    await P.page.evaluate(() => document.activeElement.blur());
    await keys(0, 0);
    await wait(400);

    // A keyboard attached to the phone shows none on the screen: the page and the bars are given back.
    const hy = await place(high, 200);
    await P.page.focus(high);
    await wait(50);
    const guessed = await look(high);
    await wait(1400);
    const back = await look(high);
    ok(guessed.keys && Math.abs(guessed.top - hy) <= 1 && !back.keys && back.tabs && back.pageBottom === back.screen && back.focused, '6. a field high on the screen stays put, and when no keyboard shows the page and the bars are given back', { hy, guessed, back });
    await P.page.evaluate(() => document.activeElement.blur());
    await wait(300);

    // A field outside the page, as in a sheet, is left to its sheet.
    const sheet = await P.page.evaluate(() => {
      const i = document.createElement('input'); i.type = 'text'; i.style.cssText = 'position:fixed;left:10px;top:100px'; document.body.appendChild(i); i.focus();
      const vv = window.visualViewport; Object.defineProperty(vv, 'height', { configurable: true, get: () => innerHeight - 336 }); vv.dispatchEvent(new Event('resize'));
      const r = { keys: document.body.classList.contains('keys'), height: document.getElementById('page').style.height };
      i.remove(); delete vv.height; vv.dispatchEvent(new Event('resize'));
      return r;
    });
    ok(!sheet.keys && !sheet.height, '6. a field outside the page, as in a sheet, is left to its sheet', sheet);
    const errs = P.errors.filter(e => !/Failed to load resource/.test(e));
    ok(!errs.length, '6. no page errors', errs);
    await P.browser.close();
  }

  if (run(7)) {
    const P = await phone(false);
    const tabTo = async t => { await P.page.click(`#tabs button[data-tab="${t}"]`); await wait(250); };
    const y = () => P.page.evaluate(PAGE => Math.round(eval(PAGE).scrollTop), PAGE);
    const scrollBy = async dy => { await P.page.mouse.move(195, 420); await P.page.mouse.wheel(0, dy); await wait(350); };
    await tabTo('today'); await P.page.evaluate(() => document.querySelectorAll('#view details').forEach(d => { d.open = true; })); await wait(100);
    await scrollBy(500);
    const today1 = await y();
    await tabTo('dash'); await P.page.evaluate(() => document.querySelectorAll('#view details').forEach(d => { d.open = true; })); await wait(100);
    const dash0 = await y();
    await scrollBy(300);
    const dash1 = await y();
    await tabTo('today');
    const today2 = await y();
    ok(today1 > 200 && dash0 === 0 && Math.abs(today2 - today1) <= 2, '7. back on Today by its tab, the page is where it was left; a tab first opened starts at its top', { today1, dash0, today2 });
    await tabTo('today');
    const top = await y();
    ok(top === 0, '7. a tap on the tab already open scrolls it to its top', top);
    await P.page.goBack(); await wait(300);
    const back = await y();
    const tab = await P.page.evaluate(() => window.__ironlog.ui.tab);
    ok(tab === 'dash' && Math.abs(back - dash1) <= 2 && dash1 > 100, '7. Back shows Stats where it was left', { tab, back, dash1 });
    const errs = P.errors.filter(e => !/Failed to load resource/.test(e));
    ok(!errs.length, '7. no page errors', errs);
    await P.browser.close();
  }

  if (run(8)) {
    const P = await phone(false);
    await P.page.evaluate(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); });
    await wait(150);
    await P.page.click('.hero [data-act="startSession"]');
    await wait(300);
    const done = sel => P.page.evaluate(sel => { const b = document.querySelector(sel); return b ? b.getAttribute('aria-pressed') === 'true' : null; }, sel);
    // 3.0: an exercise ahead is folded to one line; a tap on it opens its sets.
    await P.page.click('[data-act="bOpen"][data-b="1"]');
    await wait(400);
    // A later set's tick, under the finger as the page is scrolled to it.
    const sel = '[data-act="sDone"][data-b="1"][data-s="0"]';
    await P.page.fill('[data-b="1"] .sg input[data-f="w"], .sg input[data-f="w"][data-b="1"]', '40').catch(() => {});
    await P.page.evaluate(() => { const a = document.activeElement; if (a && a.blur) a.blur(); });
    await P.page.evaluate(sel => document.querySelector(sel).scrollIntoView({ block: 'center' }), sel);
    await wait(400);
    // The app's own scroll just now holds nothing back: the tick lands.
    await P.page.click(sel);
    await wait(250);
    const afterAppScroll = await done(sel);
    await P.page.click(sel); // untick, to try again
    await wait(400);
    // The lifter's own scroll, then a tap at once on the tick under the finger: ignored.
    await P.page.mouse.move(195, 420);
    await P.page.mouse.wheel(0, 40);
    await P.page.click(sel, { delay: 0 });
    const duringScroll = await done(sel);
    await wait(600);
    await P.page.click(sel);
    await wait(250);
    const once = await done(sel);
    // A fling: the wheel turns once, and the page goes on scrolling a little every frame for 1.4 s after it, as a fling
    // does once the finger lifts. A tap 1.1 s in, still scrolling, ticks nothing.
    await P.page.click(sel); await wait(400); // untick
    await P.page.mouse.move(195, 420);
    await P.page.mouse.wheel(0, 10);
    await P.page.evaluate(PAGE => { const pg = eval(PAGE), t0 = performance.now(); let dir = 1;
      const step = () => { if (performance.now() - t0 > 1400) return; if (pg.scrollTop > pg.scrollHeight - pg.clientHeight - 4) dir = -1; if (pg.scrollTop < 4) dir = 1; pg.scrollTop += dir * 2; requestAnimationFrame(step); };
      requestAnimationFrame(step); }, PAGE);
    await wait(1100);
    await P.page.click(sel, { delay: 0 });
    const inFling = await done(sel);
    await wait(900);
    // The same for every control on the screen that changes the workout, not only the tick (2.94; found by the check of
    // 2.93's message: the set-type button turned a working set into a warm-up after a scroll): the set-type button, a
    // load step and − Set, each tapped at once after the lifter's own scroll, change nothing.
    const drafted = () => P.page.evaluate(() => JSON.stringify(window.__ironlog.state.draft.ex[1].sets.map(x => [x.w, x.r, !!x.warm, !!x.done])));
    const still = {};
    for (const [name, tap] of [['the set-type button', '[data-act="sWarm"][data-b="1"][data-s="0"]'], ['a load step', '[data-act="sStep"][data-b="1"][data-s="0"][data-sf="w"][data-d="1"]'], ['− Set', '[data-act="sDel"][data-b="1"]']]) {
      if (!(await P.page.$(tap))) { still[name] = 'not on screen'; continue; }
      await P.page.evaluate(t => document.querySelector(t).scrollIntoView({ block: 'center' }), tap); await wait(400);
      const before = await drafted();
      await P.page.mouse.move(195, 420);
      await P.page.mouse.wheel(0, 40);
      await P.page.click(tap, { delay: 0 });
      await wait(300);
      still[name] = (await drafted()) === before;
      await wait(500);
    }
    ok(Object.values(still).every(v => v === true), '8. the set-type button, a load step and − Set, tapped just after the lifter scrolls, change nothing', still);
    ok(inFling === false, '8. a tap on a tick while a fling still scrolls the page, a second after the finger lifted, ticks nothing', inFling);
    ok(afterAppScroll === true, '8. a tick right after a scroll the app made lands (the app\'s scroll is not the lifter\'s)', afterAppScroll);
    ok(duringScroll === false && once === true, '8. a tap on a tick just after the lifter scrolls ticks nothing; once the page is still, the tap ticks the set', { duringScroll, once });
    const errs = P.errors.filter(e => !/Failed to load resource/.test(e));
    ok(!errs.length, '8. no page errors', errs);
    await P.browser.close();
  }

  if (run(8)) {
    // On a touch screen: a tap opens an exercise and the app brings it into view; a tap on its first tick at once lands,
    // since a tap moves no finger and the scroll was the app's.
    const P = await phone(true);
    await P.page.evaluate(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); });
    await wait(150);
    await P.page.tap('.hero [data-act="startSession"]');
    await wait(300);
    // The last exercise folded by hand, then opened again by a tap.
    const fold = await P.page.$$('[data-act="bFold"]');
    const b = fold.length ? await fold[fold.length - 1].getAttribute('data-b') : null;
    if (b !== null) { await fold[fold.length - 1].tap(); await wait(400); }
    const head = b === null ? [] : await P.page.$$(`[data-act="bOpen"][data-b="${b}"]`);
    let landed = null;
    if (head.length) {
      const h = head[0];
      await h.scrollIntoViewIfNeeded();
      await wait(400);
      await h.tap();
      await wait(60);
      const tick = `[data-act="sDone"][data-b="${b}"][data-s="0"]`;
      await P.page.tap(tick);
      await wait(250);
      landed = await P.page.evaluate(sel => { const x = document.querySelector(sel); return x ? x.getAttribute('aria-pressed') === 'true' : null; }, tick);
    }
    ok(head.length > 0 && landed === true, '8. on a touch screen, a tick tapped just after a tap opened its exercise lands', { heads: head.length, landed });
    const errs = P.errors.filter(e => !/Failed to load resource/.test(e));
    ok(!errs.length, '8. no page errors on a touch screen', errs);
    await P.browser.close();
  }

  console.log(fails.length ? `\n${fails.length} FAILED` : '\nALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
