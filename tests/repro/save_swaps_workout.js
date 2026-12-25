// NEW-467 (V's phone, 2026-12-25): on an account saved by its rows, each save swapped the exercises of the open workout
// for new objects (rowsync.ts draftCopy cleans the log's own workout in place), so an answer or an Undo that still held
// the old ones changed nothing, and most of them said they had. The built app against the stand-in account server, one
// made-up lifter, one phone, real taps, every case beside the others on a page and an account of its own.
//   npm run build, then: node tests/repro/save_swaps_workout.js      (IRONLOG_BROWSER=webkit for the iPhone's engine)
//   DIST=<a built app>  another build    SIGNED_OUT=1  the same with no account, where all of it works
const fs = require('fs'), os = require('os'), path = require('path');
const { engine, cspFix } = require('../h');
const { start, quietHibp } = require('../fake-supabase');
const DIST = process.env.DIST || path.join(__dirname, '..', '..', 'dist'), ACCOUNT = !process.env.SIGNED_OUT;
/** How long a question or an Undo waits: past the save, which goes out about a second after a change. */
const HOLD = 2500;
const wait = ms => new Promise(r => setTimeout(r, ms));
let fails = 0;
const ok = (c, what, extra) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + what + (c ? '' : '  -> ' + JSON.stringify(extra))); };
const act = (P, name, data) => P.evaluate(([n, d]) => window.__ironlog.ACT[n]({ dataset: d }), [name, data]);
const answer = async (P, re) => { await P.locator('#modal button').filter({ hasText: re }).first().tap(); await wait(250); };
const undo = async P => { await P.locator('#toast [data-act="undo"]').first().tap(); await wait(250); };
/** The workout as marks: each exercise's sets, ticked or open, and its cardio entries. */
const marks = P => P.evaluate(() => { const d = window.__ironlog.state.draft; return d.ex.map(b => b.sets.map(s => (s.done ? 'x' : '.')).join('')).join(' ') + ' +' + (d.cardio || []).length; });
const said = P => P.evaluate(() => ((document.getElementById('toast') || {}).innerText || '').replace(/\s+/g, ' ').trim());
const doneTap = P => P.locator('#view [data-act="bDoneAll"][data-b="0"]').tap();
/** Each case: what is done, and what the workout must then hold, from how it stood (`was`). */
const first = (was, to) => [to, ...was.split(' ').slice(1)].filter(x => x !== '').join(' ');
const CASES = {
  'Done, then "Skip the Rest"': [async P => { await doneTap(P); await wait(HOLD); await answer(P, /Skip the Rest/); }, was => first(was, 'x')],
  'Done, then "Log"': [async P => { await doneTap(P); await wait(HOLD); await answer(P, /^Log/); }, was => was.replace(/^\S+/, x => 'x'.repeat(x.length))],
  '"Remove Exercise"': [async P => { await act(P, 'bDel', { b: '0' }); await wait(HOLD); await answer(P, /Remove Exercise/); }, was => first(was, '')],
  'a cardio entry removed': [async P => { await act(P, 'cDraftDel', { c: '0' }); await wait(HOLD); await answer(P, /^Remove$/); }, was => was.replace('+1', '+0')],
  '"Short on Time", then Undo': [async P => { await act(P, 'shortOpen', {}); await act(P, 'shortPick', { v: '60' }); await act(P, 'shortApply', {}); await wait(HOLD); await undo(P); }, was => was]
};
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ironlog-swap-')); fs.cpSync(DIST, tmp, { recursive: true });
  const fake = await start(tmp), ip = path.join(tmp, 'index.html');
  fs.writeFileSync(ip, cspFix(fs.readFileSync(ip, 'utf8').replace(/"url":"https:\/\/[a-z0-9]+\.supabase\.co"/, `"url":"${fake.base}"`), fake.base));
  const browser = await engine.launch();
  const synced = P => P.waitForFunction(() => { const c = window.__ironlog.cloudState(); return c.on && c.status === 'synced'; }, null, { timeout: 30000 });
  const one = async (name, i) => {
    const [doIt, want] = CASES[name];
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, serviceWorkers: 'block' });
    await quietHibp(ctx);
    const P = await ctx.newPage(); P.setDefaultTimeout(20000);
    await P.goto(fake.base + '/ironlog/');
    await P.waitForFunction(() => window.__ironlog && window.__libs && window.__libs.chart, null, { timeout: 30000 });
    await P.evaluate(() => { for (const k of ['installLater', 'tipWake']) localStorage.setItem('ironlog.v1.' + k, '1'); const L = window.__ironlog; L.state.settings.onboarded = true; L.saveNow(); L.render(); });
    if (ACCOUNT) {
      const mail = `u${i}@example.com`; fake.addUser(mail, 'correct horse 1');
      await P.evaluate(() => { const L = window.__ironlog; L.ui.tab = 'settings'; L.ui.folds['settings:data'] = true; L.render(); document.querySelectorAll('#view details').forEach(d => (d.open = true)); });
      await P.click('#acctPanel [data-act="acctOpen"][data-mode="signin"]'); await wait(100);
      await P.fill('#modal [data-abind="email"]', mail); await P.fill('#modal [data-abind="pw"]', 'correct horse 1');
      await P.click('#modal [data-act="acctSubmit"]'); await synced(P);
    }
    await P.evaluate(cardio => { const L = window.__ironlog; L.ui.tab = 'today'; L.ACT.startSession({ dataset: { day: '0' } }); L.act(() => { const d = L.state.draft; d.ex[0].sets.forEach(s => { s.w = 60; s.r = 8; }); if (cardio) d.cardio = [{ id: 'c1', kind: 'run', min: 20, hr: null, note: '' }]; }, { inProgress: true }); L.render(); }, /cardio/.test(name));
    if (ACCOUNT) await synced(P);
    await wait(1500);
    // The set ticked just before, as at the gym: its save goes out while the question is open. A trim's own save is enough.
    if (!/Short on Time/.test(name)) { await P.locator('#view [data-act="sDone"][data-b="0"][data-s="0"]').tap(); await wait(150); }
    const was = await marks(P);
    await doIt(P);
    const now = await marks(P);
    ok(now === want(was), name, { was, now, want: want(was), said: await said(P) });
    await ctx.close();
  };
  const all = await Promise.allSettled(Object.keys(CASES).map(one));
  for (const r of all) if (r.status === 'rejected') ok(false, 'a case could not run', String(r.reason).split('\n')[0]);
  await browser.close(); fs.rmSync(tmp, { recursive: true, force: true });
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
