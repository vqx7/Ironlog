// Bodyweight, asked for where it matters (372; NEW-116, V 2026-11-10 on the preview: a toast about pull-ups on Today
// over the "is ready" message, with Today's bodyweight card saying the same just below). A feature suite (CLAUDE.md,
// Tests): new checks of the bodyweight note, card and line go here. Run on the build before (`node tests/bodyweight.js
// baselines/r92.html`, 2.46) every section fails there but the guards, which say so.
//   1  Picking a ready-made routine with pull-ups on the first page: its own message stays (the routine is ready, its
//      set targets), with no bodyweight note over it, since Today's card asks right there.
//   2  Adding pull-ups to a Plan day: the message says what was added, and Plan asks under the pull-ups (since 2.48, the
//      message rule in toast.ts: an ask lives where it applies; 2.47 put it in the message as a second sentence).
//   3  Adding a ready-made routine on Plan: its own message stays ("is your routine now", with Undo; "Tap Make Active"
//      until 3.0, which uses the routine picked at once), nothing over it or in it.
//   4  Adding pull-ups in a session: no note, since the session's card and the line under the lift ask.
//   5  Guards: with a weigh-in, nothing about bodyweight; on Plan the line is under the day's first bodyweight lift only.
//   7  Three bodyweight lifts never done in one session: the first-time paragraph on the first, a short line on the
//      others, as every first-time paragraph (r34.2; NEW-109: until 2.49 only a loaded lift's was shortened, read by
//      its words).
//   6  Editing a saved session (REV11-2): pull-ups added there get the line under the lift too, and its Add bodyweight
//      dates the weigh-in the session's day, as the session's Bodyweight button does.
//   8  The scale's unit (390's Release B): the unit beside a weigh-in field is a tap that marks the scale in the other
//      unit, kept for weigh-ins alone, said with Undo; a number typed in the field is converted, never read again in the
//      other unit; weigh-ins, the latest and the Body card then read in it; back to the app's unit, the setting goes.
//   9  REV17-1: a weigh-in typed, the unit tapped, then Undo: the number typed comes back in its unit and is saved so;
//      tapped there and back it does not drift.
//  12  UAT-3: Log a workout now, a freestyler with no bodyweight lift: Today's card never asks, since no routine is
//      followed (freestyle mode), the starter's pull-ups included; once he does a bodyweight lift it asks, as it does
//      for anyone; a lifter on the starter's days is asked from the first day, as section 1.
//  13  How a bodyweight lift is counted (2.93, items 39, 144, 157; V 2026-12-15): Stats says once, under All-Time
//      Bests, that its totals count your bodyweight (all of it on pull-ups, chin-ups and dips, a share on push-ups and
//      the rest), and nowhere else on Stats; the workout shows the sets as done, with no share of bodyweight; the Guide
//      lists each share and where it comes from; pull-ups, chin-ups and dips count the whole body, as the note says.
//  14  A second weigh-in on a day takes the first one's place and says so, and Undo brings the first back (3.0, NEW-491).
//  15  The first weigh-in counts for the pull-ups done before it too, and the message says so (3.1; V, 2026-12-20): their weight lifted was the
//      weight added alone, 0 lb. The next weigh-in leaves them as they are, and says only that it was logged. Fails on 3.0.
// BODYWEIGHT_ONLY=1,2 runs some sections.
const { open } = require('./h');
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 1200) : ''); } else console.log('ok  ', m); return !!c; };
const FILE = process.argv[2] || 'index.html';
const ONLY = process.env.BODYWEIGHT_ONLY ? process.env.BODYWEIGHT_ONLY.split(',') : null;
const run = n => !ONLY || ONLY.includes(String(n));
const wait = ms => new Promise(r => setTimeout(r, ms));
const DAY = '2026-11-10';
// The words the note says, whichever way it is put: the lift counts bodyweight, and where to set it.
const NOTE = /counts your bodyweight/;

// A phone with the starter routine as a first run makes it, signed out, no weigh-in unless bw is given.
async function phone(o = {}) {
  const P = await open(FILE, { w: 390, h: 844, clock: DAY + 'T10:00:00', realStarter: true });
  await P.page.evaluate(o => { const L = window.__ironlog; const S = L.state; S.settings.unit = 'lb';
    if (o.onboarded) S.settings.onboarded = true;
    if (o.bw) S.bodyweights = [{ id: 'w1', date: '2026-11-01', kg: o.bw * 0.45359237 }];
    localStorage.setItem(L.KEY + '.installLater', '1'); localStorage.setItem(L.KEY + '.tipWake', '1');
    L.saveNow(); L.invalidate(); L.render(); }, o);
  await wait(150);
  return P;
}
// The toast as it stands, or ''.
const toastNow = P => P.page.evaluate(() => { const t = document.getElementById('toast'); return t && !t.hidden ? t.innerText.trim() : ''; });
// Pull-ups picked in the exercise picker opened in a mode (addDay on Plan, addBlock in a session).
async function pickPullups(P, mode) {
  await P.page.evaluate(mode => { const L = window.__ironlog; L.openModal({ kind: 'picker', mode, day: 0, title: 'Add', q: '', m: '' }); }, mode);
  await wait(200);
  await P.page.click('#modal [data-act="pickDo"][data-ex="pullup"]'); await wait(300);
}
// Settings' way to a weigh-in (3.0): "You", then its "Bodyweight" row, which opens the bodyweight sheet. The row's words are returned.
async function fromSettings(P) {
  await P.page.evaluate(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.ui.pages = []; L.ui.tab = 'settings'; L.render(); }); await wait(150);
  await P.page.click('#view [data-act="setOpen"][data-g="you"]'); await wait(200);
  const row = await P.page.evaluate(() => { const r = document.querySelector('#view [data-act="bwOpen"]'); if (r) r.scrollIntoView({ block: 'center' }); return r ? r.innerText.replace(/\s+/g, ' ').trim() : ''; });
  await P.page.click('#view [data-act="bwOpen"]'); await wait(250);
  return row;
}

(async () => {
  if (run(1)) {
    const P = await phone();
    // The first page's "Pick a Routine", then Full body, 3 days, trained (its day B has pull-ups).
    await P.page.click('#obPage [data-act="obDays"]'); await wait(250);
    await P.page.click('#obPage [data-act="tplPick"][data-k="full3t"]'); await wait(250); await P.page.click('#modal [data-act="whenAny"]'); await wait(300);
    const t = await toastNow(P);
    const card = await P.page.evaluate(() => !!document.getElementById('bwDue'));
    ok(/is ready/.test(t) && !NOTE.test(t), '1. the routine\'s own message stays, with no bodyweight note over it (2.46: "Pull-up counts your bodyweight ..." in its place)', t);
    ok(card, '1. and Today\'s bodyweight card asks, as it did', card);
    ok(!P.errors.length, '1. no page errors', P.errors);
    await P.ctx.close(); await P.browser.close();
  }

  if (run(2)) {
    const P = await phone({ onboarded: true });
    await P.page.evaluate(() => { const L = window.__ironlog; L.ui.tab = 'program'; L.render(); });
    await pickPullups(P, 'addDay');
    const t = await toastNow(P);
    const line = await P.page.evaluate(() => { const e = [...document.querySelectorAll('#view .bwwarn')].find(x => x.offsetParent !== null); return e ? e.textContent : ''; });
    ok(/added to/.test(t) && !NOTE.test(t) && /counts only the weight you add/.test(line), '2. adding pull-ups to a Plan day says what was added, and Plan asks under the pull-ups (2.46: the note alone, over "added to")', { t, line });
    await P.ctx.close(); await P.browser.close();
  }

  if (run(3)) {
    const P = await phone({ onboarded: true });
    await P.page.evaluate(() => { const L = window.__ironlog; L.ui.tab = 'program'; L.render(); L.openModal({ kind: 'templates', from: 'plan' }); });
    await wait(250);
    await P.page.click('#modal [data-act="tplPick"][data-k="full3t"]'); await P.page.click('#modal [data-act="whenAny"]'); await wait(300);
    const t = await toastNow(P);
    ok(/is your routine now\./.test(t) && /Undo/.test(t) && !NOTE.test(t), '3. adding a ready-made routine on Plan keeps its own message ("is your routine now", with Undo), nothing over it (2.46: the note alone)', t);
    await P.ctx.close(); await P.browser.close();
  }

  if (run(4)) {
    const P = await phone({ onboarded: true });
    await P.page.click('#view [data-act="startSession"]:not([data-light])'); await wait(250);
    await P.page.evaluate(() => { const t = document.getElementById('toast'); if (t) t.hidden = true; });
    await pickPullups(P, 'addBlock');
    const t = await toastNow(P);
    // The pull-ups are the last lift, a line until opened: opened, as a lifter does on reaching them.
    await P.page.evaluate(() => { const L = window.__ironlog; const i = L.state.draft.ex.findIndex(b => b.exId === 'pullup'); if (i >= 0 && !document.querySelector(`#blk-${i} [data-act="bFold"]`)) L.ACT.bOpen({ dataset: { b: String(i) } }); }); await wait(200);
    const line = await P.page.evaluate(() => { const L = window.__ironlog; const i = L.state.draft.ex.findIndex(b => b.exId === 'pullup'); const e = document.querySelector(`#blk-${i} .bwwarn`); return { i, line: e ? e.innerText : '' }; });
    ok(!NOTE.test(t), '4. adding pull-ups in a session raises no bodyweight toast (2.46: "Pull-up counts your bodyweight ...")', t);
    ok(line.i >= 0 && /counts only the weight you add/.test(line.line), '4. a guard: the line under the pull-ups still says it', line);
    await P.ctx.close(); await P.browser.close();
  }

  if (run(5)) {
    // With a weigh-in: nothing about bodyweight on Plan.
    let P = await phone({ onboarded: true, bw: 180 });
    await P.page.evaluate(() => { const L = window.__ironlog; L.ui.tab = 'program'; L.render(); });
    await pickPullups(P, 'addDay');
    let t = await toastNow(P);
    ok(/added to/.test(t) && !NOTE.test(t), '5. a guard: with a weigh-in, adding pull-ups says only what was added', t);
    await P.ctx.close(); await P.browser.close();
    // On Plan, one line for the day, under its first bodyweight lift: dips added after the pull-ups add no second one.
    P = await phone({ onboarded: true });
    await P.page.evaluate(() => { const L = window.__ironlog; L.ui.tab = 'program'; L.render(); });
    await pickPullups(P, 'addDay');
    await P.page.evaluate(() => { const L = window.__ironlog; L.openModal({ kind: 'picker', mode: 'addDay', day: 0, title: 'Add', q: '', m: '' }); }); await wait(200);
    await P.page.click('#modal [data-act="pickDo"][data-ex="dips"]'); await wait(300);
    // The day open on Plan: the other days' lists are drawn but hidden.
    const lines = await P.page.evaluate(() => [...document.querySelectorAll('#view .bwwarn')].filter(e => e.offsetParent !== null).map(e => e.closest('[data-uid]') && e.closest('[data-uid]').textContent.slice(0, 20)));
    ok(lines.length === 1 && /Pull-Up/.test(lines[0] || ''), '5. a guard: one line on the day, under the pull-ups, the first bodyweight lift', lines);
    await P.ctx.close(); await P.browser.close();
  }

  if (run(6)) {
    // History's Edit on a session of Nov 8 with no weigh-in, then pull-ups added with the picker.
    const P = await phone({ onboarded: true });
    await P.page.evaluate(() => { const L = window.__ironlog; const S = L.state; const LB = 0.45359237;
      S.sessions = [{ id: 's1', date: '2026-11-08', dayIdx: 0, dayId: null, dayName: 'Freestyle', routineId: '', notes: '', free: true,
        ex: [{ exId: 'bench', rr: [6, 10], sets: [0, 1, 2].map(() => ({ w: 135 * LB, r: 8, rir: 2, done: true })) }] }];
      L.state = L.normalize(S); L.invalidate(); L.saveNow(); L.render(); });
    await wait(100);
    await P.page.evaluate(() => window.__ironlog.ACT.histEdit({ dataset: { id: 's1' } })); await wait(300);
    await P.page.evaluate(() => { const t = document.getElementById('toast'); if (t) t.hidden = true; });
    await pickPullups(P, 'addBlock');
    const line = await P.page.evaluate(() => { const L = window.__ironlog; const d = L.state.draft; const i = d.ex.findIndex(b => b.exId === 'pullup'); const e = document.querySelector(`#blk-${i} .bwwarn`); return { editing: d.editingId, i, line: e ? e.innerText.replace(/\s+/g, ' ').trim() : '' }; });
    ok(line.editing === 's1' && line.i >= 0 && /counts only the weight you add/.test(line.line) && /Add Bodyweight/.test(line.line), '6. REV11-2: pull-ups added while editing a saved session get the line under them, with Add Bodyweight (2.47: nothing said anywhere until saved)', line);
    /* 3.0's sheet has the weigh-in's date as a field ("Saved as the weigh-in for Nov 8, 2026" in words before): it opens
       on the session's day, and Save dates the weigh-in that day. */
    const sheet = { text: '', day: '', saved: [] };
    if (line.line) { await P.page.click(`#blk-${line.i} .bwwarn [data-act="bwOpen"]`); await wait(200);
      Object.assign(sheet, await P.page.evaluate(() => { const m = document.getElementById('modal'), d = document.querySelector('#modal input#bwSheetDate'); return { text: m ? m.innerText.replace(/\s+/g, ' ') : '', day: d ? d.value : '' }; }));
      await P.page.fill('#modal input#bwSheetVal', '180'); await P.page.click('#modal [data-act="addBW"]'); await wait(250);
      sheet.saved = await P.page.evaluate(() => window.__ironlog.state.bodyweights.map(b => [b.date, Math.round(b.kg / 0.45359237)].join(' '))); }
    ok(/^Your Bodyweight/.test(sheet.text) && sheet.day === '2026-11-08' && sheet.saved.join() === '2026-11-08 180', '6. and its Add Bodyweight saves the weigh-in for the session\'s day, as the session\'s Bodyweight button does', sheet);
    ok(!P.errors.length, '6. no page errors', P.errors);
    await P.ctx.close(); await P.browser.close();
  }

  if (run(7)) {
    const P = await phone({ onboarded: true, bw: 180 });
    await P.page.evaluate(() => { const L = window.__ironlog; const S = L.state;
      S.routines = [{ id: 'R1', name: 'Mine', schedule: 'cycle', days: [{ id: 'A', name: 'Bodyweight', rest: false, items: ['pullup', 'dips', 'pushup'].map((exId, k) => ({ uid: 'A' + k, exId, sets: 3, repMin: 6, repMax: 12, rir: 2, rest: 120, ss: null })) }] }];
      S.activeRoutineId = 'R1'; S.sessions = []; L.state = L.normalize(S); L.invalidate(); L.saveNow(); L.ui.tab = 'today'; L.render(); });
    await wait(150);
    await P.page.click('#view [data-act="startSession"]:not([data-light])'); await wait(300);
    /* What a lift never done is told is its strip in 3.0, read with the lift open: "First time" over the least a set, and
       one line of what to do. */
    const strips = n => P.page.evaluate(async n => { const L = window.__ironlog, out = [];
      for (let i = 0; i < n; i++) { if (!document.querySelector(`#blk-${i} [data-act="bFold"]`)) { L.ACT.bOpen({ dataset: { b: String(i) } }); await new Promise(r => setTimeout(r, 120)); }
        const e = document.getElementById(`strip-${i}`); out.push(e ? [...e.querySelectorAll('.l, p.x')].map(x => x.textContent.trim()).join(': ') : ''); }
      return out; }, n);
    const hints = await strips(3);
    ok(hints.length === 3 && hints.every(h => h === 'First time: Bodyweight only, 6 to 12 reps. Stop with about 2 reps to spare.'), '7. three new bodyweight lifts: one short first-time line on each (2.48: a paragraph three times; V, 2026-11-14: one short line)', hints);
    await P.page.evaluate(() => { const L = window.__ironlog; L.state.draft = null; L.saveNow(); L.render(); });
    /* Each kind of first session says its own paragraph once: a new loaded lift's does not stand for a bodyweight or
       assisted lift's, whose advice differs (an easier version; setting the help). Leg extensions, then pull-ups, dips,
       and assisted pull-ups twice. */
    await P.page.evaluate(() => { const L = window.__ironlog; const S = L.state;
      S.routines[0].days[0].items = ['legExt', 'pullup', 'dips', 'assistPullup', 'assistDip'].map((exId, k) => ({ uid: 'B' + k, exId, sets: 3, repMin: 6, repMax: 12, rir: 2, rest: 120, ss: null }));
      L.invalidate(); L.saveNow(); L.ui.tab = 'today'; L.render(); });
    await wait(150);
    await P.page.click('#view [data-act="startSession"]:not([data-light])'); await wait(300);
    const mixed = await strips(5);
    ok(mixed[0] === 'First time: Pick a weight for 6 to 12 reps. Stop with about 2 reps to spare.' && mixed[1] === 'First time: Bodyweight only, 6 to 12 reps. Stop with about 2 reps to spare.' && mixed[2] === mixed[1] && mixed[3] === 'First time: Set enough help to get 6 to 12 reps. Stop with about 2 reps to spare.' && mixed[4] === mixed[3], '7. a new loaded lift, two bodyweight and two assisted: each kind\'s paragraph once, then its short line', mixed);
    ok(!P.errors.length, '7. no page errors', P.errors);
    await P.ctx.close(); await P.browser.close();
  }

  if (run(8)) {
    const P = await phone({ onboarded: true, bw: 180 });
    await P.page.evaluate(() => window.__ironlog.openModal({ kind: 'bw' })); await wait(200);
    const q = '#modal input#bwSheetVal', tap = '#modal [data-act="bodyUnit"]';
    await P.page.click(q); await P.page.keyboard.type('200');
    const before = await P.page.evaluate(() => ({ u: document.querySelector('#modal [data-act="bodyUnit"]').textContent.trim(), text: document.querySelector('#modal').innerText }));
    // The tap takes a finger 44 px wide and tall over the unit, read from the points that reach it, no other control under it.
    const reach = await P.page.evaluate(() => { const sel = '#modal [data-act="bodyUnit"]'; const b = document.querySelector(sel); const r = b.getBoundingClientRect(); const cx = r.left + r.width / 2, cy = r.top + r.height / 2, left = cx - 22;
      const hit = (x, y) => { const e = document.elementFromPoint(x, y); return !!e && e.closest(sel) === b; };
      let top = cy, bot = cy, x1 = cx, x2 = cx; while (hit(cx, top - 1) && top > cy - 90) top--; while (hit(cx, bot + 1) && bot < cy + 90) bot++;
      while (hit(x1 - 1, cy) && x1 > cx - 90) x1--; while (hit(x2 + 1, cy) && x2 < cx + 90) x2++;
      const all = Math.round(bot - top + 1) >= 44 && Math.round(x2 - x1 + 1) >= 44;
      const others = [...document.querySelectorAll('#modal button, #modal a, #modal input, #modal [data-act]')].filter(e => e !== b && !b.contains(e) && !e.contains(b)).filter(e => { const q = e.getBoundingClientRect(); return q.width && q.height && q.left < left + 44 && q.right > left && q.top < bot && q.bottom > top; }).map(e => e.outerHTML.slice(0, 80));
      return all && !others.length ? true : { all, others }; });
    await P.page.click(tap); await wait(250);
    const after = await P.page.evaluate(() => { const L = window.__ironlog; const f = document.querySelector('#modal input#bwSheetVal'); return { u: document.querySelector('#modal [data-act="bodyUnit"]').textContent.trim(), set: L.state.settings.bwUnit || null, field: f && f.value, text: document.querySelector('#modal').innerText, app: L.state.settings.unit, lift: L.liftU(L.EX('bench')) }; });
    const t1 = await toastNow(P);
    ok(before.u === 'lb' && reach === true && after.u === 'kg' && after.set === 'kg' && after.field === '90.7' && /Latest 81\.6\skg/.test(after.text) && after.app === 'lb' && after.lift === 'lb' && /^Bodyweight in kg/.test(t1),
      '8. the unit beside the field, tapped: weigh-ins in kg, 200 typed in lb shown as 90.7 kg, the latest 180 lb as 81.6 kg, the app and the lifts still in lb, with Undo', { before, reach, after, t1 });
    await P.page.click('#modal [data-act="addBW"]'); await wait(250);
    const saved = await P.page.evaluate(() => { const L = window.__ironlog; const b = [...L.state.bodyweights].sort((a, b) => (a.date < b.date ? 1 : -1))[0]; return { kg: b.kg }; });
    // Settings in 3.0: "You" has the bodyweight as a row with the latest weigh-in, and the row opens the sheet.
    saved.row = await fromSettings(P);
    saved.line = await P.page.evaluate(() => { const m = document.querySelector('#modal .sheet'); return m ? m.innerText : ''; });
    // The number typed, converted and never read again in the other unit: 200 lb exactly, read in kg as 90.7 (REV17-1).
    ok(Math.abs(saved.kg - 200 * 0.45359237) < 1e-9 && /^Bodyweight .*90\.7\skg$/.test(saved.row) && /Latest 90\.7\skg/.test(saved.line), '8. saved as the 200 typed, converted (90.7 kg shown), and Settings reads it in kg', saved);
    await P.page.click('#modal [data-act="bodyUnit"]'); await wait(250);
    const back = await P.page.evaluate(() => { const L = window.__ironlog; return { set: 'bwUnit' in L.state.settings, line: document.querySelector('#modal .sheet').innerText }; });
    ok(!back.set && /Latest 200\slb/.test(back.line), '8. tapped again, weigh-ins follow the app\'s unit again and the setting is gone: 90.7 kg reads 200 lb', back);
    await P.page.click('#toast [data-act="undo"]'); await wait(250);
    const undone = await P.page.evaluate(() => window.__ironlog.state.settings.bwUnit || null);
    ok(undone === 'kg', '8. Undo puts the scale back in kg', undone);
    ok(!P.errors.length, '8. no page errors', P.errors);
    await P.ctx.close(); await P.browser.close();
  }

  if (run(9)) {
    /* REV17-1: a number typed, the unit tapped, then Undo: the field shows what was typed again, in the unit it was typed
       in, and Save stores that (180 lb, never 81.6 lb); tapped there and back it is still 180 (no drift). On the sheet, and
       on the sheet as Settings opens it (3.0: "You", "Bodyweight"; a field on Settings' own page before). */
    const P = await phone({ onboarded: true, bw: 181 });
    const out = {};
    for (const [where, open, q] of [
      ['the sheet', () => P.page.evaluate(() => window.__ironlog.openModal({ kind: 'bw' })), '#modal input#bwSheetVal'],
      ['Settings', () => fromSettings(P), '#modal input#bwSheetVal']
    ]) {
      await open(); await wait(250);
      await P.page.click(q); await P.page.fill(q, ''); await P.page.keyboard.type('180');
      const tap = q.replace(/input#\w+$/, `[data-act="bodyUnit"][data-in="${q.split('#').pop()}"]`);
      await P.page.click(tap); await wait(200);
      const conv = await P.page.evaluate(q => document.querySelector(q).value, q);
      await P.page.click(tap); await wait(200);
      const back = await P.page.evaluate(q => document.querySelector(q).value, q);
      await P.page.click(tap); await wait(200);
      await P.page.click('#toast [data-act="undo"]'); await wait(250);
      const undone = await P.page.evaluate(q => ({ v: document.querySelector(q).value, u: window.__ironlog.bodyU() }), q);
      const save = q.startsWith('#modal') ? '#modal [data-act="addBW"]' : '#bwSet [data-act="addBW"]';
      await P.page.click(save); await wait(250);
      const kg = await P.page.evaluate(() => { const b = [...window.__ironlog.state.bodyweights].sort((a, b) => (a.date < b.date ? 1 : -1))[0]; return b.kg; });
      out[where] = { conv, back, undone, lb: Math.round(kg / 0.45359237 * 1000) / 1000 };
      await P.page.evaluate(() => { const L = window.__ironlog; L.state.bodyweights = L.state.bodyweights.filter(b => b.date !== L.today()); delete L.state.settings.bwUnit; L.invalidate(); if (L.ui.modal) L.ACT.mClose(); L.render(); }); await wait(150);
    }
    ok(Object.values(out).every(o => o.conv === '81.6' && o.back === '180' && o.undone.v === '180' && o.undone.u === 'lb' && o.lb === 180),
      '9. typed 180, tapped to kg (81.6), back (180), to kg again, then Undo: 180 in lb again, and Save stores 180 lb, on the sheet and in Settings (REV17-1)', out);
    ok(!P.errors.length, '9. no page errors', P.errors);
    await P.ctx.close(); await P.browser.close();
  }

  if (run(10)) {
    /* The scale's unit beside a weigh-in field takes 44 px or more each way, and no other control lies in the points that
       reach it, at 390 and 320 px: on Today's Body card (the Date field above the weight at 320), in Settings (since 3.0
       its "Bodyweight" row opens the sheet: the field on the page itself is gone) and in the sheet. A tap at the bottom of a control just above it does what
       that control does, never switching the scale. */
    const out = {};
    for (const w of [390, 320]) {
      const P = await phone({ onboarded: true, bw: 181 });
      await P.page.setViewportSize({ width: w, height: 844 });
      for (const [where, show, id] of [
        ["Today's Body card", () => P.page.evaluate(() => { const L = window.__ironlog; L.state.settings.hidden = (L.state.settings.hidden || []).filter(k => k !== 'today:body'); L.ui.tab = 'today'; L.ui.folds['today:body'] = true; L.render(); }), 'bwVal'],
        ['Settings', () => fromSettings(P), 'bwSheetVal'],
        ['the sheet', () => P.page.evaluate(() => window.__ironlog.openModal({ kind: 'bw' })), 'bwSheetVal']
      ]) {
        await show(); await wait(250);
        const r = await P.page.evaluate(id => {
          const b = document.querySelector(`[data-act="bodyUnit"][data-in="${id}"]`); if (!b) return { none: true };
          b.scrollIntoView({ block: 'center' });
          const q = b.getBoundingClientRect(), cx = q.left + q.width / 2, cy = q.top + q.height / 2;
          const hit = (x, y) => { const e = document.elementFromPoint(x, y); return !!e && (e === b || b.contains(e)); };
          let y1 = cy, y2 = cy, x1 = cx, x2 = cx;
          while (hit(cx, y1 - 1) && y1 > cy - 90) y1--; while (hit(cx, y2 + 1) && y2 < cy + 90) y2++;
          while (hit(x1 - 1, cy) && x1 > cx - 90) x1--; while (hit(x2 + 1, cy) && x2 < cx + 90) x2++;
          const ctrls = [...(b.closest('#modal') || document).querySelectorAll('button, a, input, select, textarea, label.btn, [data-act]')].filter(e => e !== b && !b.contains(e) && !e.contains(b) && e.getClientRects().length && !(e.closest('details:not([open])') && !e.closest('summary')));
          const others = ctrls.filter(e => { const z = e.getBoundingClientRect(); return z.width && z.height && z.left < x2 && z.right > x1 && z.top < y2 && z.bottom > y1; }).map(e => e.id || e.dataset.act || e.tagName);
          const above = ctrls.map(e => [e, e.getBoundingClientRect()]).filter(([, z]) => z.bottom <= q.top && z.bottom > q.top - 30 && z.left < x2 && z.right > x1).map(([e, z]) => ({ c: e.id || e.dataset.act || e.tagName, x: Math.max(z.left, x1) + 2, y: z.bottom - 2 }));
          return { h: Math.round(y2 - y1 + 1), w: Math.round(x2 - x1 + 1), others, above };
        }, id);
        const taps = [];
        for (const a of r.above || []) {
          await P.page.mouse.click(a.x, a.y); await wait(200);
          taps.push({ c: a.c, bwUnit: await P.page.evaluate(() => window.__ironlog.state.settings.bwUnit || null) });
          await P.page.keyboard.press('Escape'); await wait(100);
        }
        out[`${where} at ${w}`] = { r, taps };
        await P.page.evaluate(() => { const L = window.__ironlog; delete L.state.settings.bwUnit; if (L.ui.modal) L.ACT.mClose(); L.render(); }); await wait(150);
      }
      await P.ctx.close(); await P.browser.close();
    }
    const bad = Object.entries(out).filter(([, o]) => o.r.none || o.r.h < 44 || o.r.w < 44 || o.r.others.length || o.taps.some(t => t.bwUnit));
    ok(!bad.length, "10. the scale's unit takes 44 px or more each way over no other control, and a tap on the control above it never switches the scale, on Today's Body card, in Settings and in the sheet, at 390 and 320 px", bad.length ? Object.fromEntries(bad) : out);
  }

  if (run(11)) {
    /* The workout's ask for bodyweight says what it is in a few words; why it counts is in its i (V, 2026-11-14: no
       over-explaining). Since 3.0 the workout asks only where Today could not (tests/said.js, "and the workout opened
       right after does not ask the same again"): the pull-ups here are added on the day, to a plan with none. */
    const P = await phone({ onboarded: true });
    await P.page.evaluate(() => { const L = window.__ironlog; const S = L.state;
      S.routines = [{ id: 'R1', name: 'Mine', schedule: 'cycle', days: [{ id: 'A', name: 'Pull', rest: false, items: [{ uid: 'A0', exId: 'latPulldown', sets: 3, repMin: 6, repMax: 12, rir: 2, rest: 120, ss: null }] }] }];
      S.activeRoutineId = 'R1'; S.sessions = []; L.state = L.normalize(S); L.invalidate(); L.saveNow(); L.ui.tab = 'today'; L.render(); });
    await wait(150);
    await P.page.click('#view [data-act="startSession"]:not([data-light])'); await wait(300);
    await pickPullups(P, 'addBlock');
    if (await P.page.evaluate(() => !!window.__ironlog.ui.modal)) { await P.page.click('#modal [data-act="mClose"]'); await wait(200); }
    const words = await P.page.evaluate(() => { const p = document.querySelector('#bwAsk p'); if (!p) return ''; const c = p.cloneNode(true); c.querySelectorAll('button').forEach(b => b.remove()); return c.textContent.replace(/\s+/g, ' ').trim(); });
    ok(words === 'Your Bodyweight, for bodyweight lifts', '11. the workout asks for bodyweight in a few words, its reasons in its i', words);
    ok(!P.errors.length, '11. no page errors', P.errors);
    await P.ctx.close(); await P.browser.close();
  }
  if (run(12)) {
    const card = P => P.page.evaluate(() => !!document.getElementById('bwDue'));
    const P = await phone();
    // The first page's Log a workout now, the bench added, one set ticked, Finish: what the UAT's freestyler did.
    await P.page.evaluate(() => window.__ironlog.ACT.obFree({ dataset: {} })); await wait(300);
    await P.page.evaluate(() => { const L = window.__ironlog; L.openModal({ kind: 'picker', mode: 'addBlock', day: 0, title: 'Add', q: '', m: '' }); }); await wait(200);
    await P.page.click('#modal [data-act="pickDo"][data-ex="bench"]'); await wait(300);
    await P.page.fill('#view input[data-f="w"][data-b="0"][data-s="0"]', '135'); await P.page.fill('#view input[data-f="r"][data-b="0"][data-s="0"]', '10');
    await P.page.click('#view [data-act="sDone"][data-b="0"][data-s="0"]'); await wait(250);
    await P.page.click('#view [data-act="finish"]'); await wait(300);
    // "Complete Workout" asks about the sets left in one sheet: saved as it is. Then the recap is closed.
    for (let k = 0; k < 4 && await P.page.evaluate(() => !!window.__ironlog.ui.modal); k++) {
      const tap = await P.page.evaluate(() => ['finSave', 'recapKeep', 'mOk', 'mClose'].map(a => `#modal [data-act="${a}"]`).find(q => document.querySelector(q)) || '#modal .x');
      await P.page.click(tap).catch(() => {}); await wait(250); }
    const saved = await P.page.evaluate(() => window.__ironlog.state.sessions.length);
    await P.page.evaluate(() => { const L = window.__ironlog; L.closeModal && L.closeModal(); L.ui.tab = 'today'; L.render(); }); await wait(200);
    const free = await P.page.evaluate(() => window.__ironlog.state.settings.todayStart);
    ok(saved === 1 && free === 'free' && !(await card(P)), '12. a freestyler with no bodyweight lift is not asked his bodyweight on Today, the starter\'s pull-ups being no plan he follows', { saved, free, card: await card(P) });
    // He does pull-ups: from then on the card asks, as it does for anyone who did a bodyweight lift.
    await P.page.evaluate(() => { const L = window.__ironlog; const S = L.state;
      S.sessions.push({ id: 'pu', date: '2026-11-09', dayIdx: 0, dayId: null, dayName: 'Freestyle', routineId: '', free: true, notes: '', deload: false, light: false, ex: [{ exId: 'pullup', sets: [{ w: 0, r: 8, done: true }] }] });
      L.state = L.normalize(S); L.invalidate(); L.saveNow(); L.render(); }); await wait(150);
    ok(await card(P), '12. once he has done a bodyweight lift, the card asks', await card(P));
    ok(!P.errors.length, '12. no page errors', P.errors);
    await P.ctx.close(); await P.browser.close();
    // A lifter on the starter's days (not freestyle) is asked from the first day, before anything is logged.
    const Q = await phone({ onboarded: true });
    await Q.page.evaluate(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); }); await wait(150);
    ok(await card(Q), '12. (guard) a lifter following the starter routine, with its pull-ups, is asked from the first day', await card(Q));
    await Q.ctx.close(); await Q.browser.close();
  }

  if (run(13)) {
    const P = await phone({ onboarded: true, bw: 180 });
    await P.page.evaluate(() => { const L = window.__ironlog; const S = L.state;
      const ses = (id, date, exId, sets) => ({ id, date, dayIdx: 0, dayName: 'A', routineId: '', notes: '', ex: [{ exId, rr: [6, 12], sets: sets.map(([w, r]) => ({ w, r, rir: null, warm: false, drop: false, done: true })) }] });
      S.sessions = [ses('p1', '2026-11-03', 'pullup', [[0, 8], [0, 8], [0, 7]]), ses('p2', '2026-11-05', 'pushup', [[0, 20], [0, 18]]), ses('p3', '2026-11-07', 'bench', [[185, 8], [185, 8]])];
      L.state = L.normalize(S); L.invalidate(); L.ui.tab = 'dash'; L.render(); document.querySelectorAll('#view details').forEach(d => { d.open = true; }); });
    await wait(300);
    const said = await P.page.evaluate(() => [...document.querySelectorAll('#view p, #view span, #view li')].filter(e => !e.children.length || e.tagName === 'P').map(e => e.textContent.trim()).filter(t => /bodyweight on pull-ups|counts? your bodyweight|share of (your )?bodyweight/i.test(t)));
    ok(said.length === 1 && /all of your bodyweight on pull-ups, chin-ups, and dips/.test(said[0]) && /part of it on the rest/.test(said[0]), 'Stats says once that a bodyweight lift\'s totals count your bodyweight: all of it on pull-ups, chin-ups and dips, a share on push-ups and the rest', said);
    // The workout: pull-ups shown as done, with no share of bodyweight anywhere on the screen.
    await P.page.evaluate(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); });
    await wait(150);
    await P.page.evaluate(() => window.__ironlog.ACT.startFree()); await wait(200);
    if (await P.page.evaluate(() => !!window.__ironlog.ui.modal)) await P.page.evaluate(() => window.__ironlog.ACT.mClose());
    await pickPullups(P, 'addBlock');
    const wk = await P.page.evaluate(() => document.getElementById('view').innerText);
    ok(/pull-up/i.test(wk) && !/\d+\s?%\s*(of\s*)?(your\s*)?bodyweight|share of (your )?bodyweight/i.test(wk), 'the workout shows pull-ups with no share of bodyweight on the screen', wk.slice(0, 300));
    // The Guide lists each share and its source.
    const guide = await P.page.evaluate(() => { const L = window.__ironlog; L.openModal({ kind: 'guide', open: 'stats' }); return new Promise(r => setTimeout(() => r(document.getElementById('modal') ? document.getElementById('modal').innerText : ''), 250)); });
    ok(/Bodyweight Lifts in Totals/.test(guide) && /all of it on pull-ups, chin-ups, and dips/.test(guide) && /64% on a push-up/.test(guide) && /70% with the feet raised/.test(guide) && /body-segment/.test(guide), 'the Guide lists how each bodyweight lift is counted and where it comes from', guide.slice(0, 200));
    const errs = P.errors.filter(e => !/Failed to load resource/.test(e));
    ok(!errs.length, 'no page errors (13)', errs);
    await P.browser.close();
  }

  if (run(14)) {
    const P = await phone({ onboarded: true });
    const weigh = async v => { await P.page.evaluate(() => window.__ironlog.openModal({ kind: 'bw' })); await wait(200); await P.page.fill('#modal input[inputmode="decimal"]', v); await P.page.click('#modal [data-act="addBW"]'); await wait(250); return { said: await toastNow(P), lb: await P.page.evaluate(() => window.__ironlog.state.bodyweights.map(b => Math.round(b.kg / 0.45359237))) }; };
    const one = await weigh('181'), two = await weigh('179');
    ok(one.lb.join() === '181' && !/Undo/.test(one.said) && two.lb.join() === '179' && /replaced/.test(two.said) && /Undo/.test(two.said), "14. the day's second weigh-in replaces the first, and says so", { one, two });
    await P.page.click('#toast [data-act="undo"]').catch(() => {}); await wait(250);
    const back = await P.page.evaluate(() => window.__ironlog.state.bodyweights.map(b => Math.round(b.kg / 0.45359237)));
    ok(back.join() === '181', '14. Undo brings the first back', back);
    ok(!P.errors.length, '14. no page errors', P.errors);
    await P.browser.close();
  }

  if (run(15)) {
    const P = await phone({ onboarded: true });
    await P.page.evaluate(() => { const L = window.__ironlog, S = L.state, on = (id, date) => ({ id, date, dayIdx: 0, dayName: 'A', routineId: '', notes: '', ex: [{ exId: 'pullup', rr: [6, 12], sets: [8, 8, 7].map(r => ({ w: 0, r, rir: null, warm: false, drop: false, done: true })) }] });
      S.sessions = [on('p1', '2026-10-28'), on('p2', '2026-11-04')]; L.state = L.normalize(S); L.invalidate(); L.saveNow(); });
    // Each workout's weight lifted in lb, newest first, as History says it opened, and how Stats says it is counted.
    const read = () => P.page.evaluate(async () => { const L = window.__ironlog, rest = () => new Promise(r => setTimeout(r, 200)), go = async tab => { L.ui.pages = []; L.ui.tab = tab; L.render(); await rest(); }, view = () => document.getElementById('view').innerText, lb = [];
      for (const id of ['p2', 'p1']) { await go('history'); const b = () => document.querySelector(`#view [data-act="histToggle"][data-id="${id}"]`); if (b().getAttribute('aria-expanded') !== 'true') b().click(); await rest(); lb.push(+(/([\d,]+)\slb\slifted/.exec(document.getElementById('h-' + id).innerText) || [0, 'NaN'])[1].replace(/,/g, '')); }
      await go('dash'); document.querySelectorAll('#view details').forEach(d => { d.open = true; }); await rest(); return { lb, said: (view().match(/Bodyweight lifts count[^\n]*/) || [''])[0] }; });
    const weigh = async v => { await P.page.evaluate(() => window.__ironlog.openModal({ kind: 'bw' })); await wait(200); await P.page.fill('#modal input[inputmode="decimal"]', v); await P.page.click('#modal [data-act="addBW"]'); await wait(250); return toastNow(P); };
    const none = await read(), said = await weigh('180'), one = await read();
    ok(none.lb.join() === '0,0' && /only the weight you add until you log your bodyweight/.test(none.said), '15. with no weigh-in, pull-ups with nothing added lift 0 lb, and Stats says why', none);
    ok(one.lb.join() === `${180 * 23},${180 * 23}` && /Your past workouts count it too/.test(said), '15. the first weigh-in, 180 lb, counts for the pull-ups of both workouts before it: 23 reps, 4,140 lb each, and the message says so', { one, said });
    ok(/Workouts before your first weigh-in, Nov 10, use that one/.test(one.said), '15. and so does Stats', one.said);
    // Two weeks on, 10 lb heavier: the next one is that day's, and what is behind it stays.
    await P.page.evaluate(() => { const L = window.__ironlog; for (const b of L.state.bodyweights) b.date = '2026-11-02'; L.invalidate(); L.saveNow(); });
    const later = await weigh('190'), two = await read();
    ok(two.lb.join() === `${180 * 23},${180 * 23}` && /^Bodyweight logged/.test(later) && !/past workouts/.test(later), '15. the next weigh-in changes nothing of a workout behind it, and says only that it was logged', { two, later });
    ok(!P.errors.length, '15. no page errors', P.errors);
    await P.browser.close();
  }

  console.log(fails.length ? `\n${fails.length} FAILED` : '\nALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
