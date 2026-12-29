// The first minutes with the app (3.0): what a new install starts with, and what it does when it can't start.
//   1  The unit is the one gyms use where the phone is from, changed in one tap on the first pages.
//   2  A week of notes headed by their days is imported as those days; one with nothing to go by asks which routine.
//   3  A start that fails says so, with "Try Again" and the log as a file.
// FIRST_ONLY=1,3 runs some sections.
const { open } = require('./h');
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 900) : ''); } else console.log('ok  ', m); return !!c; };
const FILE = process.argv[2] || 'index.html';
const ONLY = process.env.FIRST_ONLY ? process.env.FIRST_ONLY.split(',') : null;
const run = n => !ONLY || ONLY.includes(String(n));
const wait = ms => new Promise(r => setTimeout(r, ms));
const errors = [];

(async () => {
  if (run(1)) {
    for (const [locale, unit, load] of [['en-US', 'lb', '185 lb'], ['en-CA', 'lb', '185 lb'], ['en-GB', 'kg', '85 kg'], ['de-DE', 'kg', '85 kg'], ['pt-BR', 'kg', '85 kg']]) {
      const P = await open(FILE, { w: 390, h: 844, touch: true, locale });
      const got = await P.page.evaluate(() => ({ unit: window.__ironlog.state.settings.unit, page: (document.getElementById('obPage') || document.body).innerText.replace(/\s+/g, ' ') }));
      ok(got.unit === unit && got.page.includes(load), `a phone set to ${locale} starts in ${unit}, and its first page shows it`, got);
      if (locale === 'en-GB') {
        await P.page.click('[data-act="obDays"]'); await wait(200); await P.page.click('[data-act="obUnit"][data-v="lb"]'); await wait(200);
        ok(await P.page.evaluate(() => window.__ironlog.state.settings.unit) === 'lb', 'one tap on the next page changes it');
        await P.page.reload(); await P.page.waitForFunction(() => window.__ironlog && window.__ironlog.state); await wait(200);
        ok(await P.page.evaluate(() => window.__ironlog.state.settings.unit) === 'lb', "and the lifter's choice is kept, whatever the region");
      }
      errors.push(...P.errors); await P.browser.close();
    }
  }
  if (run(2)) {
    const P = await open(FILE, { w: 390, h: 844, touch: true, clock: '2026-12-18T10:00:00' });
    const ev = (f, a) => P.page.evaluate(f, a);
    const bring = async text => {
      await ev(() => { const L = window.__ironlog; L.state = L.normalize(null); L.ui.modal = null; L.invalidate(); L.saveNow(); L.render(); L.ACT.impOpen({ dataset: {} }); });
      await P.page.fill('#impText', text); await P.page.click('[data-act="impRead"]'); await wait(200); await P.page.click('[data-act="impGo"]'); await wait(300);
      return ev(() => { const L = window.__ironlog, R = L.activeRoutine(); return { days: R.days.filter(d => !d.rest).map(d => d.name), items: R.days.filter(d => !d.rest).map(d => d.items.map(i => i.exId)), toast: document.getElementById('toast').innerText.replace(/\s+/g, ' '), sheet: (document.querySelector('#modal .sheet') || { innerText: '' }).innerText.replace(/\s+/g, ' ').slice(0, 300), n: L.state.sessions.length }; });
    };
    const week = 'Dec 14 Push\nBench Press 185x8, 185x8, 185x7\nOverhead Press 95x8, 95x8\n\nDec 15 Pull\nBarbell Row 135x10, 135x10\nLat Pulldown 120x10, 120x9\n\nDec 17 Legs\nSquat 225x5, 225x5, 225x5\nLeg Press 300x10, 300x10';
    let r = await bring(week);
    ok(r.n === 3 && r.days.join() === 'Push,Pull,Legs' && /Your routine: Push, Pull, and Legs/.test(r.toast), 'one week headed Push, Pull and Legs is a routine of those three days', r);
    ok(r.items.length === 3 && r.items.every(x => x.length === 2), 'each with the lifts done on it', r.items);
    await P.page.click('#toast [data-act="undo"]'); await wait(200);
    ok(await ev(() => window.__ironlog.state.sessions.length) === 0, 'and Undo takes all of it back');
    r = await bring('Dec 14\nBench Press 185x8, 185x8\n\nDec 15\nBarbell Row 135x10\n\nDec 17\nSquat 225x5');
    ok(r.n === 3 && /pick the (routine|one) you follow/i.test(r.toast + r.sheet) && !/didn't say/.test(r.sheet), 'three workouts with no names and nothing repeated ask which routine, and claim nothing of the file', r);
    errors.push(...P.errors); await P.browser.close();
  }
  if (run(3)) {
    const P = await open(FILE, { w: 390, h: 844, touch: true, clock: '2026-12-18T10:00:00' });
    await P.page.evaluate(() => { const L = window.__ironlog; L.state.sessions.push({ id: 'kept', date: '2026-12-10', t: 1, dayName: 'Kept', ex: [{ exId: 'bench', note: '', sets: [{ w: 80, r: 8, rir: null, warm: false, drop: false }] }] }); L.state = L.normalize(L.state); L.saveNow(); });
    await wait(300);
    // The next start throws part way: the page's first listeners can't be added (the app's own, once the page is there;
    // the packaged copy has one of its own in its head).
    await P.page.addInitScript(() => { const add = window.addEventListener; let n = 0; window.addEventListener = function (k, ...a) { if (k === 'appinstalled' && document.body && !n++) throw new Error('made to fail'); return add.call(this, k, ...a); }; });
    await P.page.reload(); await wait(1200);
    const got = await P.page.evaluate(() => { const e = document.getElementById('lost'); return e && { says: e.querySelector('p').textContent, buttons: [...e.querySelectorAll('button')].map(b => b.textContent), tall: Math.min(...[...e.querySelectorAll('button')].map(b => b.getBoundingClientRect().height)), rest: [...document.body.children].filter(c => c.id !== 'lost').every(c => c.hasAttribute('inert')) }; });
    ok(got && /couldn't start\. Your log is still on this phone\./.test(got.says) && got.buttons.join() === 'Try Again,Save My Log' && got.tall >= 44 && got.rest, 'a start that fails says so, with "Try Again" and "Save My Log", and nothing else to tap', got);
    const [file] = await Promise.all([P.page.waitForEvent('download', { timeout: 5000 }).catch(() => null), P.page.click('#lost button:nth-of-type(2)')]);
    const text = file ? require('fs').readFileSync(await file.path(), 'utf8') : '';
    let back = null; try { back = JSON.parse(text); } catch (e) { back = null; }
    ok(file && /-log-2026-12-18\.json$/.test(file.suggestedFilename()) && back && back.state && back.state.sessions.some(s => s.id === 'kept'), '"Save My Log" hands over the log as stored, the workout in it', [file && file.suggestedFilename(), text.slice(0, 120)]);
    // The file is a backup: a working copy of the app reads it back in.
    const Q = await open(FILE, { w: 390, h: 844, touch: true, clock: '2026-12-18T10:00:00' });
    await Q.page.evaluate(t => window.__ironlog.importData(t), text); await wait(200);
    await Q.page.click('#modal [data-act="mOk"]').catch(() => 0); await wait(300);
    ok(await Q.page.evaluate(() => window.__ironlog.state.sessions.some(s => s.id === 'kept')), 'and a working copy of the app restores it');
    errors.push(...Q.errors); await Q.browser.close(); await P.browser.close();
  }
  ok(!errors.length, 'no page errors', errors);
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL suite stopped', e.message.slice(0, 600)); process.exit(1); });
