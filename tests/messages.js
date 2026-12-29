// The app's messages (the toast at the foot of the page), held to one rule (2.48; V 2026-11-10, after NEW-116: "Should
// there not be a general system architect level rule or logic instead of for just this one toast"). A feature suite
// (CLAUDE.md, Tests). Run on the build before (`node tests/messages.js baselines/r93.html`, 2.47) every section fails
// there but the guards, which say so.
//   1  One tap, one message, nothing lost: what one tap says is joined into one message, never one over another; a
//      later tap's message replaces the last (a guard); an Undo offered by any part stays.
//   2  News about the log from storage and sync is never lost: one covered by a tap's message comes back once that
//      message has gone, and one raised while a tap's message shows waits for it.
//   3  Nothing repeats what is on screen: the bodyweight ask lives on Plan under the bodyweight lift, not in a message.
//   4  A message stays long enough to read: never less than its words take, 0.3 s a word (a convention, docs/EVIDENCE.md),
//      so the 14 words of Hide's message on the account card are still there at 3.6 s, and gone by 5.2 s (REV16-B2: every
//      message without Undo went at 2.6 s, whatever its length).
//   5  A long message lays out across the screen, not in half of it: Hide's 14 words are two lines at 390 px, and at
//      320 px the box is centred inside the screen with nothing to scroll sideways; a short message stays as wide as
//      its words (a guard). REV16-I1, V 2026-11-13: the box laid out in half the screen, four lines 195 px wide.
//   6  A sheet is the lifter busy with something else (2.78.1; V 2026-11-25, "Do not mistime the toasts"): news about
//      the log never shows over one. News raised while a sheet is open waits for it to close; news showing when a
//      sheet opens goes and comes back after it; news raised while other news is unread waits its turn, so neither is
//      lost; a tap's message in a sheet still shows (a guard). A note the app says once waits for a calm moment, goes
//      when a sheet opens over it, and is said another time if it went before it could be read: the rest timer's note
//      about a locked screen, which sat over Finish's sheet and the recap for 6 seconds on 2.78. It goes unsaid once its
//      rest is over, and is marked said only once read, so the app closed while it waits leaves it due (REV33-3 and
//      REV33-4, failing on 2.78.1 as pushed, d06c8176).
//   7  A new lifter's first visit, end to end on the built app in an iPhone's browser (2.78.1): first pages, a
//      ready-made routine, a workout, Finish, the recap, Today again. Read every 40 ms, Today never shows two lines
//      at once (2.78: "Only on this phone" and "Get the app" together after the first workout), and news or a note
//      never shows over an open sheet.
//   8  Refresh, reopening, a tab switch and a sign-in never repeat or stack a message (2.94; V's items 2, 22): on the
//      built app against the stand-in server, every message shown is read every 40 ms. Creating an account on a phone
//      with a log and an open workout, and signing in on a second phone with a log of its own, say each message once;
//      reloading either phone, opening it again in a new tab, and going through every tab say nothing said before. A
//      guard: 2.93 holds it (item 2's two offers on refresh were ended in 2.78.1), and the registry must keep it.
//   9  Over a sheet a message covers nothing that is pressed (3.0; item 77): on every sheet, at 390 and 320 px, a short
//      one is off every button and field, and off the title too where the sheet leaves room above it; a long one leaves
//      Close alone, so a tap on it never meets the Undo (2.98: 5 px of it at 390 px, 13 at 320, after a lift's unit changed).
// MESSAGES_ONLY=1,3 runs some sections.
const { open } = require('./h');
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 1200) : ''); } else console.log('ok  ', m); return !!c; };
const FILE = process.argv[2] || 'index.html';
const ONLY = process.env.MESSAGES_ONLY ? process.env.MESSAGES_ONLY.split(',') : null;
const run = n => !ONLY || ONLY.includes(String(n));
const wait = ms => new Promise(r => setTimeout(r, ms));
const DAY = '2026-11-10';

async function phone(w = 390) {
  const P = await open(FILE, { w, h: 844, clock: DAY + 'T10:00:00', realStarter: true });
  await P.page.evaluate(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.state.settings.unit = 'lb';
    localStorage.setItem(L.KEY + '.installLater', '1'); localStorage.setItem(L.KEY + '.tipWake', '1');
    L.saveNow(); L.invalidate(); L.render(); });
  await wait(150);
  return P;
}
// The message as it stands ('' when none), and whether it offers Undo.
const shown = P => P.page.evaluate(() => { const t = document.getElementById('toast'); return t && !t.hidden ? { text: (t.querySelector('span') || t).textContent.trim(), undo: !!t.querySelector('[data-act="undo"]') } : { text: '', undo: false }; });
// A tap somewhere harmless: the user has moved on.
const tapAway = P => P.page.mouse.click(195, 420);

(async () => {
  if (run(1)) {
    // A real tap that says two things: + Create "Band Face Pull" from a Plan day's picker adds it to the day and creates it.
    let P = await phone();
    await P.page.evaluate(() => { const L = window.__ironlog; L.ui.tab = 'program'; L.render(); });
    await wait(150);
    await P.page.evaluate(() => { const L = window.__ironlog; L.openModal({ kind: 'picker', mode: 'addDay', day: 0, title: 'Add', q: '', m: '' }); }); await wait(200);
    await P.page.fill('#pickQ', 'Band Face Pull'); await P.page.click('#pickList [data-act="exNewFromPicker"]'); await wait(100);
    await P.page.selectOption('[data-ebind="primary"]', 'rearDelts');
    await P.page.click('[data-act="exSave"]'); await wait(200);
    let m = await shown(P);
    ok(/added to/.test(m.text) && /created/.test(m.text), '1. creating an exercise from a Plan day\'s picker says both that it was added to the day and that it was created, in one message (2.47: "created and added" over "added to Day 1")', m);
    await P.ctx.close(); await P.browser.close();

    // The rule itself: two messages raised by one tap are one message, each part kept.
    P = await phone();
    await P.page.evaluate(() => { const L = window.__ironlog; L.toast('Bench added to Day 1'); L.toast('It counts toward chest'); });
    m = await shown(P);
    ok(m.text === 'Bench added to Day 1. It counts toward chest', '1. two messages from one tap are joined, each kept (2.47: the second alone)', m);
    // An Undo offered by either part stays on the joined message.
    await tapAway(P); await wait(50);
    await P.page.evaluate(() => { const L = window.__ironlog; L.toast('Set removed', true); L.toast('Rest timer stopped'); });
    m = await shown(P);
    ok(m.undo && /Set removed/.test(m.text) && /Rest timer stopped/.test(m.text), '1. the Undo of one part stays when another joins it', m);
    // A guard: a later tap's message replaces the last, since the lifter has moved on.
    await tapAway(P); await wait(50);
    await P.page.evaluate(() => window.__ironlog.toast('Copied'));
    m = await shown(P);
    ok(m.text === 'Copied', '1. a guard: after another tap, its message replaces the last', m);
    await P.ctx.close(); await P.browser.close();
  }

  if (run(2)) {
    // News about the log, covered by a tap's message before it could be read, comes back once that message has gone.
    let P = await phone();
    const NEWS = 'Sets you did on another device are saved in History.';
    await P.page.evaluate(n => window.__ironlog.toast(n, null, null, 'notice'), NEWS);
    await wait(300); await tapAway(P); await wait(50);
    await P.page.evaluate(() => window.__ironlog.toast('Copied'));
    let m = await shown(P);
    ok(m.text === 'Copied', '2. a tap\'s message shows at once over news from sync', m);
    await wait(3000);
    m = await shown(P);
    ok(m.text === NEWS, '2. and the news comes back once the tap\'s message has gone (2.47: lost)', m);
    await P.ctx.close(); await P.browser.close();
    // News raised while a tap's message shows waits for it, then shows.
    P = await phone();
    await P.page.evaluate(() => window.__ironlog.toast('Session deleted', true));
    await wait(1000);
    await P.page.evaluate(n => window.__ironlog.toast(n, null, null, 'notice'), NEWS);
    m = await shown(P);
    ok(m.text === 'Session deleted' && m.undo, '2. news from sync waits while a tap\'s message with Undo shows (2.47: the Undo was replaced)', m);
    await wait(5500);
    m = await shown(P);
    ok(m.text === NEWS, '2. then the news shows', m);
    await P.ctx.close(); await P.browser.close();
  }

  if (run(3)) {
    // Plan, a day with pull-ups and no weigh-in: the ask is a line under the pull-ups on Plan, never in a message.
    const P = await phone();
    await P.page.evaluate(() => { const L = window.__ironlog; L.ui.tab = 'program'; L.render(); }); await wait(150);
    await P.page.evaluate(() => { const L = window.__ironlog; L.openModal({ kind: 'picker', mode: 'addDay', day: 0, title: 'Add', q: '', m: '' }); }); await wait(200);
    await P.page.click('#modal [data-act="pickDo"][data-ex="pullup"]'); await wait(300);
    const m = await shown(P);
    ok(/added to/.test(m.text) && !/bodyweight/.test(m.text), '3. adding pull-ups to a Plan day says only what was added (2.47: the bodyweight ask in the message)', m);
    const line = await P.page.evaluate(() => { const e = [...document.querySelectorAll('#view .bwwarn')].find(x => x.offsetParent !== null); return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; });
    ok(/counts only the weight you add/.test(line) && /Add Bodyweight/.test(line), '3. Plan says it in place, under the pull-ups, with Add Bodyweight (2.47: nothing on Plan)', line);
    await P.page.evaluate(() => { const L = window.__ironlog; L.state.bodyweights = [{ id: 'w1', date: '2026-11-01', kg: 80 }]; L.saveNow(); L.invalidate(); L.render(); }); await wait(100);
    const gone = await P.page.evaluate(() => ![...document.querySelectorAll('#view .bwwarn')].some(x => x.offsetParent !== null));
    ok(gone, '3. a guard: with a weigh-in, Plan says nothing about it', gone);
    await P.ctx.close(); await P.browser.close();
  }

  if (run(4)) {
    const P = await phone();
    const said = await P.page.evaluate(() => { window.__ironlog.ACT.acctLater(); const t = document.getElementById('toast'); return t.hidden ? '' : t.textContent.trim(); });
    const words = said.split(/\s+/).filter(Boolean).length;
    await wait(3600); const at36 = await shown(P);
    await wait(1600); const at52 = await shown(P);
    ok(words === 14 && /Hidden\. Sign In/.test(at36.text), '4. Hide\'s 14-word message on the account card is still there at 3.6 s, long enough to read', { words, at36 });
    ok(at52.text === '', '4. and gone by 5.2 s, its words read', at52);
    await P.ctx.close(); await P.browser.close();
  }

  if (run(5)) {
    // The box as a lifter sees it: its lines (its height less its padding, over a line's height), where it sits, and
    // whether the page now scrolls sideways.
    const box = P => P.page.evaluate(() => {
      const t = document.getElementById('toast'), cs = getComputedStyle(t), b = t.getBoundingClientRect();
      const inner = b.height - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
      return { text: t.textContent.trim(), w: Math.round(b.width), left: Math.round(b.left), right: Math.round(b.right),
        lines: Math.round(inner / parseFloat(cs.lineHeight)), page: (document.getElementById('page')||document.documentElement).scrollWidth };
    });
    for (const w of [390, 320]) {
      const P = await phone(w);
      await P.page.evaluate(() => window.__ironlog.ACT.acctLater());
      const long = await box(P);
      if (w === 390) ok(long.lines <= 2 && long.w > w / 2, '5. at 390 px Hide\'s 14 words run across the screen in two lines, not down half of it', long);
      ok(long.left >= 0 && long.right <= w && Math.abs(long.left - (w - long.right)) <= 1 && long.page <= w, `5. at ${w} px the box is centred inside the screen, with nothing to scroll sideways`, long);
      await tapAway(P);
      await P.page.evaluate(() => window.__ironlog.toast('Saved'));
      const short = await box(P);
      ok(short.text === 'Saved' && short.w < w / 2 && short.lines === 1, `5. (a guard) at ${w} px a one-word message stays as wide as its word`, short);
      await P.ctx.close(); await P.browser.close();
    }
  }

  if (run(6)) {
    const P = await phone();
    const sheet = () => P.page.evaluate(() => { const L = window.__ironlog; L.openModal({ kind: 'picker', mode: 'addDay', day: 0, title: 'Add', q: '', m: '' }); });
    const close = () => P.page.evaluate(() => window.__ironlog.ACT.mClose());
    const news = m => P.page.evaluate(m => window.__ironlog.toast(m, null, null, 'notice'), m);
    // The message taken away, as Undo's tap does (on a build before toastHide was on the hook, by hiding it).
    const hide = () => P.page.evaluate(() => { const L = window.__ironlog; if (L.toastHide) L.toastHide(); else document.getElementById('toast').hidden = true; });
    // News raised while a sheet is open waits for it to close.
    await sheet(); await wait(200);
    await news('You edited something on two devices. The later edit was kept.'); await wait(150);
    const over = await shown(P);
    await close(); await wait(250);
    const after = await shown(P);
    ok(!over.text && /on two devices/.test(after.text), '6. news raised while a sheet is open waits, and shows once the sheet closes (2.78: over the sheet)', { over, after });
    await hide(); await tapAway(P); await wait(100);
    // News showing when a sheet opens goes, and comes back once it closes.
    await news('Signed in. Saving your log to your account.'); await wait(150);
    await sheet(); await wait(200);
    const under = await shown(P);
    await close(); await wait(250);
    const back = await shown(P);
    ok(!under.text && /Signed in/.test(back.text), '6. news showing when a sheet opens goes, and comes back once it closes', { under, back });
    await hide(); await tapAway(P); await wait(100);
    // News raised while other news is unread waits its turn: both are seen.
    await news('First news'); await wait(100);
    await P.page.evaluate(() => new Promise(r => setTimeout(() => { window.__ironlog.toast('Second news', null, null, 'notice'); r(); }, 0)));
    await wait(100);
    const first = await shown(P);
    const seen = [first.text];
    for (let i = 0; i < 40 && seen.length < 2; i++) { await wait(200); const t = (await shown(P)).text; if (t && t !== seen[seen.length - 1]) seen.push(t); }
    ok(first.text === 'First news' && seen[1] === 'Second news', '6. news raised while other news is unread waits its turn, and both are seen (2.78: the second replaced the first)', seen);
    await hide(); await tapAway(P); await wait(100);
    // The same news again while it shows unread: said once, not twice in a row (REV33-12).
    const twice = await P.page.evaluate(async () => { const L = window.__ironlog; L.toast('Same news', null, 8000, 'notice'); await new Promise(r => setTimeout(r, 300)); L.toast('Same news', null, 8000, 'notice'); return L.toastPending ? L.toastPending() : null; });
    ok(twice && twice.length === 1 && twice[0] === 'Same news', '6. the same news raised again while it shows is said once, not again after it', twice);
    // Everything in line gone, so the checks below start clear on any build.
    await P.page.evaluate(() => { const L = window.__ironlog; for (let i = 0; i < 5 && L.toastPending && L.toastPending().length; i++) L.toastHide(); });
    await tapAway(P); await wait(100);
    // A tap's message in a sheet still shows (a guard).
    await sheet(); await wait(200);
    await P.page.evaluate(() => window.__ironlog.toast('Copied'));
    const tapMsg = await shown(P);
    ok(tapMsg.text === 'Copied', '6. (a guard) a tap\'s message in a sheet still shows: it answers the tap', tapMsg);
    await close(); await hide(); await tapAway(P); await wait(100);
    // A note said once: it waits for a calm moment, goes when a sheet opens over it, and its read check says so.
    // On a build before noteOnce, the note is not said at all.
    await P.page.evaluate(() => { window.__read = []; const L = window.__ironlog; L.toast('A tap answered'); if (L.noteOnce) L.noteOnce('A note said once', 6000, seen => window.__read.push(seen)); });
    await wait(150);
    const waited = await shown(P);
    await hide(); await wait(700);
    const calm = await shown(P);
    await sheet(); await wait(200);
    const gone = await shown(P);
    await wait(4200);
    const read1 = await P.page.evaluate(() => window.__read.slice());
    await close(); await wait(300);
    const notBack = await shown(P);
    ok(waited.text === 'A tap answered' && calm.text === 'A note said once', '6. a note said once waits for a calm moment: after the message showing', { waited, calm });
    ok(!gone.text && read1[0] === false && notBack.text !== 'A note said once', '6. a sheet opening over it sends it away, and it counts as not read, to be said another time (not brought back over the next screen)', { gone, read1, notBack });
    await P.page.evaluate(() => { window.__read = []; const L = window.__ironlog; if (L.noteOnce) L.noteOnce('A note left to be read', 6000, seen => window.__read.push(seen)); });
    await wait(4400);
    ok((await P.page.evaluate(() => window.__read.slice()))[0] === true, '6. a note left on screen through its read time counts as read');
    await P.ctx.close(); await P.browser.close();

    // The rest timer's note on a locked screen, in a real session: a set ticked, then Finish within two seconds.
    const Q = await open(FILE, { w: 390, h: 844, clock: DAY + 'T10:00:00', realStarter: true });
    await Q.page.evaluate(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.state.settings.unit = 'lb'; localStorage.setItem(L.KEY + '.installLater', '1'); L.saveNow(); L.invalidate(); L.ui.tab = 'today'; L.render(); });
    await wait(150);
    await Q.page.click('.hero [data-act="startSession"]'); await wait(300);
    await Q.page.fill('.sg input[data-f="w"]', '50');
    await Q.page.evaluate(() => { const a = document.activeElement; if (a && a.blur) a.blur(); });
    await Q.page.click('[data-act="sDone"]'); await wait(900);
    const said = (await shown(Q)).text;
    await Q.page.click('[data-act="finish"]'); await wait(300);
    const onFinish = await Q.page.evaluate(() => { const t = document.getElementById('toast'), m = document.getElementById('modal'); return { sheet: !m.hidden, toast: t.hidden ? '' : t.textContent }; });
    await wait(4200);
    const mark = await Q.page.evaluate(() => localStorage.getItem(window.__ironlog.KEY + '.tipWake'));
    ok(/With your phone locked/.test(said), '6. the locked-screen note shows at the first rest', said);
    ok(onFinish.sheet && !/With your phone locked/.test(onFinish.toast), '6. Finish\'s sheet opening sends the note away: it never sits over the sheet (2.78: 6 seconds over Finish and the recap)', onFinish);
    ok(mark === null, '6. gone before it could be read, the note is left to be said at a later rest', { mark });
    await Q.ctx.close(); await Q.browser.close();

    // A new phone where the note is due (REV33-3, REV33-4): a phone that remembers every message it showed.
    const fresh = async () => {
      const R = await open(FILE, { w: 390, h: 844, clock: DAY + 'T10:00:00', realStarter: true });
      await R.page.evaluate(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.state.settings.unit = 'lb'; localStorage.setItem(L.KEY + '.installLater', '1'); L.saveNow(); L.invalidate(); L.ui.tab = 'today'; L.render(); });
      await wait(150);
      await R.page.click('.hero [data-act="startSession"]'); await wait(300);
      await R.page.fill('.sg input[data-f="w"]', '50');
      await R.page.evaluate(() => { const a = document.activeElement; if (a && a.blur) a.blur(); });
      return R;
    };
    const record = R => R.page.evaluate(() => { window.__said = []; const t = document.getElementById('toast'); new MutationObserver(() => { if (!t.hidden && /With your phone locked/.test(t.textContent)) window.__said.push({ tab: window.__ironlog.ui.tab, workout: !!window.__ironlog.state.draft }); }).observe(t, { attributes: true, childList: true, subtree: true }); });
    const tipMark = R => R.page.evaluate(() => localStorage.getItem(window.__ironlog.KEY + '.tipWake'));
    // The last set ticked and Finish tapped at once, before the note's first look: the rest is over by the time Finish's
    // sheet and the recap have gone, so the note goes unsaid and stays due (2.78.1 said it on Today after the workout).
    const F = await fresh();
    await record(F);
    await F.page.click('[data-act="sDone"]'); await wait(300);
    await F.page.click('[data-act="finish"]'); await wait(800);
    await F.page.evaluate(() => { const b = document.querySelector('#modal [data-act="finSave"]'); if (b) b.click(); }); await wait(3000);
    await F.page.evaluate(() => window.__ironlog.ACT.mClose()); await wait(4500);
    const late = { said: await F.page.evaluate(() => window.__said), saved: await F.page.evaluate(() => window.__ironlog.state.sessions.length), mark: await tipMark(F) };
    ok(late.saved === 1 && late.said.length === 0 && late.mark === null, '6. Finish tapped as the rest began: the note is not said after the workout, with no rest to be about, and stays due', late);
    await F.ctx.close(); await F.browser.close();
    // A sheet opened as the rest began and the app closed while the note waits: the note is said at the next rest and
    // marked once read (2.78.1 marked it before it was said, so it was never said on that phone).
    const C = await fresh();
    await C.page.click('[data-act="sDone"]'); await wait(200);
    await C.page.evaluate(() => window.__ironlog.ACT.menuOpen()); await wait(3000);
    const markClosed = await tipMark(C);
    await C.page.reload(); await C.page.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.chart); await wait(500);
    await record(C);
    await C.page.click('[data-act="sDone"][data-b="0"][data-s="1"]'); await wait(1500);
    const saidNext = await C.page.evaluate(() => window.__said.length);
    await wait(4000);
    const markRead = await tipMark(C);
    ok(markClosed === null && saidNext > 0 && markRead === '1', '6. the app closed while the note waits behind a sheet: it is said at the next rest, and marked said once read', { markClosed, saidNext, markRead });
    await C.ctx.close(); await C.browser.close();
  }

  if (run(7)) {
    // The built app, its account code against the stand-in server, in an iPhone's Safari.
    const fs = require('fs'), os = require('os'), path = require('path');
    const H = require('./h');
    const { start } = require('./fake-supabase');
    H.build();
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ironlog-msg-'));
    fs.cpSync(path.join(__dirname, '..', 'dist'), tmp, { recursive: true });
    const fake = await start(tmp);
    const html = fs.readFileSync(path.join(tmp, 'index.html'), 'utf8');
    fs.writeFileSync(path.join(tmp, 'index.html'), H.cspFix(html.replace(/"url":"https:\/\/[a-z0-9]+\.supabase\.co"/, `"url":"${fake.base}"`), fake.base));
    const browser = await H.engine.launch();
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: 'block',
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1' });
    // Read every 40 ms from the first draw: the lines on Today, the message and whose it is, and whether a sheet is open.
    await ctx.addInitScript(() => {
      const log = (window.__seen = []);
      setInterval(() => {
        const t = document.getElementById('toast'), m = document.getElementById('modal');
        // 3.0: every line of Today's is a message on its card (.msg), its kind in data-k.
        log.push({ lines: [...document.querySelectorAll('#view .msg')].filter(e => e.getClientRects().length).map(e => e.dataset.k),
          by: t && !t.hidden ? t.dataset.by || 'tap' : '', text: t && !t.hidden ? t.textContent : '', sheet: !!m && !m.hidden, step: window.__step || '' });
      }, 40);
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const step = async (name, f, ms) => { await page.evaluate(n => { window.__step = n; }, name); await f(); await wait(ms || 900); };
    const all = [];
    await page.goto(fake.base + '/ironlog/'); await wait(2500);
    await step('Pick a Routine', () => page.click('#obPage [data-act="obDays"]'));
    await step('all of them', () => page.click('#obPage [data-act="obAll"]'));
    await step('a routine picked', async () => { await page.click('[data-act="tplPick"][data-k="full3"]'); await page.click('[data-act="whenAny"]'); }, 1500);
    await step('Start Session', () => page.click('.hero [data-act="startSession"]'), 1200);
    for (let i = 0; i < 3; i++) await step('a set ticked', async () => { const w = await page.$$('.sg input[data-f="w"]'); await w[i].fill('50'); await page.evaluate(() => document.activeElement.blur()); await page.click(`[data-act="sDone"][data-b="0"][data-s="${i}"]`); }, 700);
    await step('Finish', () => page.click('[data-act="finish"]'), 1200);
    await step('Finish anyway', async () => { const b = await page.$('#modal [data-act="finSave"]'); if (b) await b.click(); }, 2000);
    await step('the recap closed', () => page.evaluate(() => window.__ironlog.ACT.mClose()), 1500);
    all.push(...(await page.evaluate(() => window.__seen)));
    await step('opened again', () => page.reload(), 3000);
    all.push(...(await page.evaluate(() => window.__seen)));
    const two = all.filter(x => x.lines.length > 1);
    // Whose message it is, as the toast marks it; on a build before the mark, the rest timer's note by its words.
    const overSheet = all.filter(x => x.sheet && (x.by === 'news' || x.by === 'note' || /With your phone locked/.test(x.text)));
    const saved = await page.evaluate(() => window.__ironlog.state.sessions.filter(x => !x.demo).length);
    ok(saved === 1 && all.some(x => x.lines.length === 1), '7. the first visit runs end to end: a workout saved, and Today offers its one line', { saved, lines: [...new Set(all.map(x => x.lines.join('+')))] });
    ok(!two.length, '7. Today never shows two lines at once, read every 40 ms through the first visit (2.78: two after the first workout)', two.slice(0, 3));
    ok(!overSheet.length, '7. news or a note never shows over an open sheet through the first visit (2.78: the locked-screen note over Finish and the recap)', overSheet.slice(0, 3));
    ok(!errors.length, '7. no page errors', errors);
    await browser.close(); if (fake.close) fake.close();
  }

  if (run(8)) {
    // The built app, its account code against the stand-in server, at phone size.
    const fs = require('fs'), os = require('os'), path = require('path');
    const H = require('./h');
    const { start, quietHibp } = require('./fake-supabase');
    H.build();
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ironlog-msg8-'));
    fs.cpSync(path.join(__dirname, '..', 'dist'), tmp, { recursive: true });
    const fake = await start(tmp);
    const html = fs.readFileSync(path.join(tmp, 'index.html'), 'utf8');
    fs.writeFileSync(path.join(tmp, 'index.html'), H.cspFix(html.replace(/"url":"https:\/\/[a-z0-9]+\.supabase\.co"/, `"url":"${fake.base}"`), fake.base));
    const APP = fake.base + '/ironlog/';
    const browser = await H.engine.launch();
    const errors = [];
    // Every message as it shows, read every 40 ms from the first draw: its words and whose it is. A message counts again
    // only once it has gone, or changed its words, so one message staying up is one message.
    const watch = () => {
      let last = '';
      window.__msgs = [];
      setInterval(() => {
        const t = document.getElementById('toast');
        const text = t && !t.hidden ? ((t.querySelector('span') || t).textContent || '').trim() : '';
        if (text && text !== last) window.__msgs.push({ text, by: t.dataset.by || 'tap', step: window.__step || '' });
        last = text;
      }, 40);
    };
    const phone = async () => {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
      await quietHibp(ctx);
      await ctx.addInitScript(watch);
      const page = await ctx.newPage();
      page.on('pageerror', e => errors.push(e.message));
      await page.goto(APP); await page.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.chart, null, { timeout: 15000 });
      const D = { ctx, page, ev: (f, a) => page.evaluate(f, a) };
      D.step = n => D.ev(n => { window.__step = n; }, n);
      D.msgs = () => D.ev(() => window.__msgs.slice());
      return D;
    };
    // A lifter's phone in use: two workouts logged, the install offer and the wake tip seen, and a workout open.
    const inUse = (D, id, w) => D.ev(([id, w]) => {
      const L = window.__ironlog; const R = L.state.routines[0];
      localStorage.setItem(L.KEY + '.installLater', '1'); localStorage.setItem(L.KEY + '.tipWake', '1');
      L.state.settings.onboarded = true;
      for (const [k, date] of [[1, '2026-11-02'], [2, '2026-11-05']])
        L.state.sessions.push({ id: id + k, date, dayIdx: 0, dayId: R.days[0].id, dayName: R.days[0].name, routineId: R.id, notes: '', ex: [{ exId: 'bench', sets: [{ w, r: 8, rir: null, warm: false, drop: false, done: true }] }] });
      L.invalidate(); L.saveNow(); L.render();
    }, [id, w]);
    const openWorkout = async D => { await D.ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.ui.pages = []; L.render(); }); await D.page.click('.hero [data-act="startSession"]'); await wait(400); };
    const fill = async (D, email, pw) => {
      await D.page.fill('#modal [data-abind="email"]', email); await D.page.fill('#modal [data-abind="pw"]', pw);
      await D.page.click('#modal [data-act="acctSubmit"]');
      await D.page.waitForFunction(() => { const m = window.__ironlog.ui.modal; return !m || !m.busy; }, null, { timeout: 10000 }); await wait(150);
    };
    const synced = D => D.page.waitForFunction(() => { const c = window.__ironlog.cloudState(); return c.on && c.status === 'synced'; }, null, { timeout: 15000 }).then(() => true, () => false);
    const acctSheet = async (D, mode) => {
      await D.ev(() => { const L = window.__ironlog; L.ui.tab = 'settings'; L.ui.pages = []; L.render(); L.ACT.setOpen({ dataset: { g: 'data' } }); });
      await D.page.click(`#setPage [data-act="acctOpen"][data-mode="${mode}"]`); await wait(150);
    };
    // The same words said twice in one visit: a repeat. The lifter's own taps are none here, so every message counts.
    const twice = list => { const seen = new Set(), out = []; for (const m of list) { if (seen.has(m.text)) out.push(m); seen.add(m.text); } return out; };
    // What a later visit said that an earlier one had said already.
    const again = (before, after) => after.filter(m => before.some(b => b.text === m.text));

    // Phone A: a lifter with a log and an open workout creates an account.
    const A = await phone();
    await inUse(A, 'a', 100); await openWorkout(A);
    await A.step('create account'); await acctSheet(A, 'signup');
    await fill(A, 'v8@example.com', 'correct horse 8');
    fake.confirm('v8@example.com');
    await A.page.click('#modal [data-act="acctWaitNow"]').catch(() => {});
    const aOn = await synced(A); await wait(5000);
    const aSign = await A.msgs();
    ok(aOn, '8. the first phone creates its account and saves its log there', aSign);
    ok(!twice(aSign).length, '8. creating the account says each message once', aSign);
    // Reload, then the app opened again in a new tab of the same phone, then every tab in turn.
    await A.step('reload'); await A.page.reload(); await A.page.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.chart, null, { timeout: 15000 }); await synced(A); await wait(5000);
    const aRe = await A.msgs();
    ok(!again(aSign, aRe).length && !twice(aRe).length, '8. reloading says nothing said before', { before: aSign, after: aRe });
    const A2 = { page: await A.ctx.newPage() }; A2.ev = (f, a) => A2.page.evaluate(f, a);
    A2.page.on('pageerror', e => errors.push(e.message));
    await A.page.close();
    await A2.page.goto(APP); await A2.page.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.chart, null, { timeout: 15000 }); await synced(A2); await wait(5000);
    const aOpen = await A2.ev(() => window.__msgs.slice());
    ok(!again([...aSign, ...aRe], aOpen).length && !twice(aOpen).length, '8. opening the app again says nothing said before', { before: [...aSign, ...aRe], after: aOpen });
    const before = (await A2.ev(() => window.__msgs.length));
    for (const t of ['program', 'dash', 'history', 'settings', 'today', 'today']) { await A2.page.click(`#tabs [data-tab="${t}"]`); await wait(700); }
    const aTabs = (await A2.ev(() => window.__msgs.slice())).slice(before);
    ok(!aTabs.length, '8. going through every tab says nothing', aTabs);

    // Phone B: a log of its own, signed in to the same account.
    const B = await phone();
    await inUse(B, 'b', 120);
    await B.step('sign in'); await acctSheet(B, 'signin');
    await fill(B, 'v8@example.com', 'correct horse 8');
    const bOn = await synced(B); await wait(6000);
    // A question the first sign-in asks is answered as most lifters would: keep both.
    const q = await B.ev(() => { const m = window.__ironlog.ui.modal; return m && m.kind === 'confirm' ? m.title : null; });
    if (q) { await B.page.click('#modal [data-act="mOk"]'); await synced(B); await wait(5000); }
    const bSign = await B.msgs();
    ok(bOn, '8. the second phone signs in', bSign);
    ok(!twice(bSign).length, '8. signing in on a phone with its own log says each message once', bSign);
    await B.step('reload'); await B.page.reload(); await B.page.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.chart, null, { timeout: 15000 }); await synced(B); await wait(5000);
    const bRe = await B.msgs();
    ok(!again(bSign, bRe).length && !twice(bRe).length, '8. reloading the second phone says nothing said before', { before: bSign, after: bRe });
    if (process.env.MSG8_SHOW) console.log(JSON.stringify({ aSign, aRe, aOpen, aTabs, bSign, bRe, q }, null, 1));
    ok(!errors.length, '8. no page errors', errors);
    await browser.close(); if (fake.close) fake.close();
  }

  if (run(9)) {
    const { SCREENS } = require('./sheetstates');
    for (const [w, h] of [[390, 844], [320, 568]]) {
      const P = await open(FILE, { w, h, touch: true, clock: '2026-10-24T10:00:00' });
      const S0 = await P.page.evaluate(() => JSON.stringify(window.__ironlog.state));
      let seen = 0; const pressed = [], titled = [], closed = [];
      for (const [name, seed, taps] of SCREENS) {
        const r = await P.page.evaluate(async ([S0, seed, taps]) => {
          const L = window.__ironlog, w = ms => new Promise(r => setTimeout(r, ms)), Run = Object.getPrototypeOf(async () => {}).constructor;
          L.state = L.normalize(JSON.parse(S0)); Object.assign(L.ui, { pages: [], modal: null, tab: 'today' }); L.invalidate();
          await new Run('L', seed + '\nL.render();')(L); await new Run('L', 'wait', taps)(L, w); await w(120);
          const sh = document.querySelector('#modal:not([hidden]) .sheet'); if (!sh) return null;
          const t = document.getElementById('toast'), all = [...sh.querySelectorAll('button, input, select, textarea, a')], title = sh.querySelector('h3'), x = sh.querySelector('.sheet-h button');
          const meets = (a, e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && b.left < a.right - 1 && b.right > a.left + 1 && b.top < a.bottom - 1 && b.bottom > a.top + 1; };
          const said = e => (e.getAttribute('aria-label') || e.textContent || e.id).trim().slice(0, 30);
          L.toast('Set removed', true); await w(30); const a = t.getBoundingClientRect(), room = sh.getBoundingClientRect().top >= a.bottom;
          const out = { hidden: t.hidden, press: all.filter(e => meets(a, e)).map(said), title: room && !!title && meets(a, title) };
          L.toast('Incline Barbell Bench Press in kg, its weights and its next steps with it, on every day', true); await w(30);
          out.close = !!x && meets(t.getBoundingClientRect(), x); t.hidden = true; return out;
        }, [S0, seed, taps]);
        if (!r) continue;
        seen++; if (r.hidden || r.press.length) pressed.push([name, r]); if (r.title) titled.push(name); if (r.close) closed.push(name);
      }
      ok(seen > 80 && !pressed.length, `9. at ${w} px a message over a sheet is off everything pressed there`, { seen, pressed: pressed.slice(0, 6) });
      ok(!titled.length, `9. at ${w} px it is off the title of every sheet with room above it`, titled);
      ok(!closed.length, `9. at ${w} px a long one leaves Close alone`, closed);
      await P.browser.close();
    }
  }

  console.log(fails.length ? `\n${fails.length} FAILED` : '\nALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
