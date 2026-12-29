// How a lift's sets are planned (V, 2026-12-27: one design for every plan), by taps in Plan: "Set Style", rows of sets,
// weeks, sets in every week, percents of a training max, and "More". A feature suite (CLAUDE.md, Tests); on the build before
// there is none of it, so every check but the guards, named so, fails there. Loads are worked out here: Wendler's
// published percents of the training max, to the nearest 5 lb, or what the workout itself asks for the same sets.
//   1  Every style: its rows, its line in the list, and "Next Time" the very loads the next workout shows in gray.
//   2  "Straight Sets" ("Same Every Set" in 2.98) brings the sets there were back, and nothing of a style stays in the log.
//   3  A row opened: its numbers, its rest, where its weight comes from, all-out; moved, added, removed and put back.
//   4  Weeks: added, a lighter one, sets in every week, one removed and put back; which one is next.
//   5  A plan built by hand is replaced only after a question, in one step that "Undo" takes back.
//   6  "Training Max" ("Plan Max" in 2.98): filled in from the log, typed, blank, a wrong number refused; "Training Max Step".
//   7  Nothing logged yet: no number made up, on the sheet, the rows and the training max.
//   8  Every kind of lift, in pounds and kilograms: only loads its equipment makes, no style it can't use.
//   9  A workout already open takes the change, and keeps the sets done.
//  10  Seen at 390 and 320 px, light and dark: nothing wider than the screen, every control 44 px, no paragraph past 22 words.
//  11  What is saved: read back the same, and a plain plan has no field of any of this.
//  12  "Your Training" applied to a routine leaves the reps of such a plan alone, and says so.
// STYLE_ONLY=1,6 runs some sections; SHOTS=dir keeps pictures.
const { setPlan, P531, planPage, asDrawn } = require('./h');
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 1200) : ''); } else console.log('ok  ', m); return !!c; };
const is = (got, want, m) => ok(JSON.stringify(got) === JSON.stringify(want), m, { got, want });
const FILE = process.argv[2] || (process.env.IRONLOG_FILE || 'index.html');
const ONLY = process.env.STYLE_ONLY ? process.env.STYLE_ONLY.split(',') : null;
const run = n => !ONLY || ONLY.includes(String(n));
const wait = ms => new Promise(r => setTimeout(r, ms));
const DAYS = ['2026-12-02', '2026-12-09', '2026-12-16'];
/* A lifter who squats 260 x 6 at best (an estimate of 302 lb, so a plan max of 270) and benches 180 for 10, 9, 9. */
const ITEMS = [['backSquat', 3, 5, 8, 180], ['bench', 3, 8, 10, 180], ['cableRow', 3, 8, 12, 120]];
const LOG = DAYS.map((d, i) => [d, [['backSquat', [5, 8], [[250 + 5 * i, 6], [250 + 5 * i, 6], [250 + 5 * i, 5]], { ps: 3 }], ['bench', [8, 10], [[180, 9 + (i > 1)], [180, 9], [180, 9]], { ps: 3 }], ['cableRow', [8, 12], [[140, 11], [140, 10], [140, 10]], { ps: 3 }]]]);

const ev = (P, f, a) => P.page.evaluate(f, a);
const text = (P, sel) => ev(P, s => [...document.querySelectorAll(s)].filter(e => e.offsetHeight).map(e => e.innerText.replace(/\s+/g, ' ').trim()), sel);
const tap = async (P, sel, n = 0) => { await P.page.locator(sel).nth(n).click(); await wait(180); };
/** A field given a value as a lifter gives it: typed and left, or picked from its list (3.0: Rest is a list). */
const type = async (P, sel, v, n = 0) => { const f = P.page.locator(sel).nth(n); if (await f.evaluate(e => e.tagName === 'SELECT')) await f.selectOption(String(v)); else { await f.fill(String(v)); await f.press('Tab'); } await wait(220); };
/** Plan, with the lift `uid` open. */
const plan = async (P, uid) => {
  await ev(P, () => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.ui.tab = 'program'; L.render(); });
  await wait(200);
  // 3.0: Plan lists a day's lifts once the day is opened by its head (2.98: a fold, opened here).
  const head = `#view .pd:has(.pdh[aria-expanded="false"])[data-did="${await ev(P, u => (window.__ironlog.activeRoutine().days.find(d => d.items.some(it => it.uid === u)) || {}).id, uid)}"] .pdh`;
  if (await P.page.locator(head).count()) await tap(P, head);
  if (!(await P.page.locator(`#view .it:has([data-act="toggleItem"][data-uid="${uid}"]) .ied`).count())) await tap(P, `#view [data-act="toggleItem"][data-uid="${uid}"]`);
};
const style = async (P, uid, k) => { await tap(P, `#view [data-act="styleOpen"][data-uid="${uid}"]`); await wait(200); await tap(P, `#modal [data-act="stylePick"][data-k="${k}"]`); await wait(250); };
/** A lift's line in Plan's list, under its name (3.0 has its next weights beside it, a part of their own). */
const said = (P, uid) => ev(P, u => document.querySelector(`#view [data-act="toggleItem"][data-uid="${u}"] .a > span`).innerText.trim(), uid);
/** The rows on screen of the lift open: [sets and reps with what is beside them, load]. */
const rows = P => ev(P, () => [...document.querySelectorAll('.ied .rw:not(.rww):not(.rws.mr .rw) > button')].filter(b => b.dataset.act === 'lnOpen').map(b => [...b.children].slice(0, 2).map(e => e.innerText.replace(/\s+/g, ' ').trim())));
const weeks = P => ev(P, () => [...document.querySelectorAll('.ied .rww > button')].map(b => [...b.children].slice(0, 2).map(e => e.innerText.replace(/\s+/g, ' ').trim())));
/** A planned exercise as it is in the log, its fields in one order. */
const item = async (P, uid) => sorted(await ev(P, u => { const it = window.__ironlog.state.routines[0].days[0].items.find(x => x.uid === u); return it && JSON.parse(JSON.stringify(it)); }, uid));
const sorted = x => Array.isArray(x) ? x.map(sorted) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map(k => [k, sorted(x[k])])) : x;
const lift = (P, id) => ev(P, i => JSON.parse(JSON.stringify(window.__ironlog.state.exercises.find(x => x.id === i))), id);
/** What the next workout shows of a lift, card by card: [sets, load in gray, reps in gray], the open lines from their fields and the others opened one by one. */
async function workout(P, exId) {
  await ev(P, () => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.ui.tab = 'today'; L.render(); });
  await wait(150);
  await tap(P, '[data-act="startSession"]');
  const at = await ev(P, id => window.__ironlog.state.draft.ex.map((b, i) => [b.exId, i]).filter(x => x[0] === id).map(x => x[1]), exId);
  const out = [];
  for (const b of at) {
    const shut = `[data-act="bOpen"][data-b="${b}"][aria-expanded="false"]`;
    if (await P.page.locator(shut).count()) await tap(P, shut);
    out.push(await ev(P, b => { const g = f => [...document.querySelectorAll(`#view input[data-f="${f}"][data-b="${b}"]`)].map(e => e.value || e.placeholder); const w = g('w'), r = g('r'); return [w.length, [...new Set(w)].join('/'), [...new Set(r)].join('/')]; }, b));
  }
  await ev(P, () => { const L = window.__ironlog; L.state.draft = null; L.invalidate(); L.saveNow(); L.render(); });
  return out;
}
/** A row's load as its number alone, as a gray box shows it. */
const bare = s => s.replace(/[^\d.+−-]/g, '').replace(/^\+/, '');
const undo = async P => { await tap(P, '#toast button, .toast button'); await wait(200); };
const shot = async (P, n) => { if (process.env.SHOTS) await P.page.screenshot({ path: `${process.env.SHOTS}/${n}.png` }); };
const shut = async P => { if (P.errors.length) ok(false, 'no error on the page', P.errors.slice(0, 3)); await P.browser.close(); };

(async () => {
  if (run(1) || run(2)) {
    const P = await planPage(FILE, { items: ITEMS, sessions: LOG });
    const before = [await item(P, 'u0'), await item(P, 'u1')];
    if (!(await (async () => { await plan(P, 'u1'); return P.page.locator('#view [data-act="styleOpen"]').count(); })())) { ok(false, '1. an exercise open in Plan has "Set Style"'); await shut(P); }
    else {
      is(await said(P, 'u1'), '3 × 8-10, rest 3:00', '1. a guard: a plain lift reads as it always did');
      is(await text(P, '.ied .selb'), ['Straight Sets'], '1. its style is "Straight Sets"');
      ok(!(await P.page.locator('.ied .rws:not(.mr)').count()) && (await P.page.locator('.ied [data-it="sets"], .ied [data-it="repMin"], .ied [data-it="repMax"], .ied [data-it="rest"]').count()) === 4, '1. and its sets, reps and rest are the fields they were');
      await tap(P, '.ied [data-act="styleOpen"]'); await wait(250);
      const offered = await ev(P, () => [...document.querySelectorAll('#modal [data-act="stylePick"]')].map(b => [b.querySelector('b').innerText, b.querySelector('span').innerText.replace(/\s+/g, ' '), b.getAttribute('aria-pressed')]));
      is(offered.map(x => x[0]), ['Straight Sets', 'Top Set + Back-Offs', 'Pyramid', '5/3/1', 'Custom'], '1. five styles, the usual first');
      is(offered.map(x => x[2]), ['true', 'false', 'false', 'false', 'false'], '1. the one it has is marked');
      ok(offered.slice(0, 4).every(x => /\d+\slb/.test(x[1])), '1. each shows what it gives in the lifter\'s own weights', offered);
      await shot(P, 'style-sheet'); await tap(P, '#modal .mx, #modal [data-act="mClose"]');
      for (const [k, name, line, n] of [['heavy', 'Top Set + Back-Offs', '1 × 5, 3 × 8-10, rest 3:00', 2], ['pyramid', 'Pyramid', '12, 10, 8, 6, rest 3:00', 4]]) {
        await plan(P, 'u1'); await style(P, 'u1', k);
        is([await text(P, '.ied .selb'), await said(P, 'u1')], [[name], line], `1. "${name}": its name on the button, its sets on the lift's line`);
        const r = await rows(P); await shot(P, `style-${k}`);
        ok(r.length === n && r.every(x => /^\d+\slb$/.test(x[1])), `1. "${name}": ${n} rows, each with its next weight`, r);
        const want = offered.find(x => x[0] === name)[1].match(/\d+(?=\slb)|\d+(?= ×(?! ?\d+-))/g).filter(x => +x > 20);
        ok(r.every(x => want.includes(bare(x[1]))), `1. "${name}": the weights the sheet showed`, { r, want });
        const w = await workout(P, 'bench');
        is(w.map(x => x[1]), r.map(x => bare(x[1])), `1. "${name}": "Next Time" is what the next workout shows in gray`);
        is(w.map(x => x[0]), r.map(x => +x[0].match(/^\d+/)[0]), `1. "${name}": and its sets`);
      }
      // Wendler's table on 270 lb: 65, 75, 85 / 70, 80, 90 / 75, 85, 95 percent, to the nearest 5 lb.
      await plan(P, 'u0'); await style(P, 'u0', '531');
      is(await said(P, 'u0'), '5/3/1, week 1 next', '1. "5/3/1": its line says which week is next');
      is(await P.page.inputValue('.ied [data-pmax]'), '270', '1. "5/3/1": "Plan Max" is filled in, 90% of the best estimate of 302 lb');
      is((await weeks(P)).map(x => x[1]), ['175×5, 200×5, 230×5+', '190×3, 215×3, 245×3+', '200×5, 230×3, 255×1+'], '1. "5/3/1": three weeks in the lifter\'s weights, as the published percents give them');
      ok(/^Week 1 Next$/.test((await weeks(P))[0][0]) && !(await weeks(P)).slice(1).some(x => /Next/.test(x[0])), '1. "5/3/1": week 1 is marked next, and only it');
      ok((await text(P, '.ied .rwn')).join() === '5+: do 5, then as many more as you can.', '1. "5+" is said in words, once', await text(P, '.ied .rwn'));
      is((await workout(P, 'backSquat')).map(x => x.slice(1)), [['175', '5'], ['200', '5'], ['230', '5']], '1. "5/3/1": the workout asks week 1 of it');
      // 2: back again.
      for (const [uid, i] of [['u0', 0], ['u1', 1]]) { await plan(P, uid); await style(P, uid, 'same'); is(await item(P, uid), before[i], `2. "Same Every Set" on ${uid}: the plan is what it was, field for field`); }
      is(await said(P, 'u1'), '3 × 8-10, rest 3:00', '2. and its line reads as before');
      ok(!(await P.page.locator('#modal:not([hidden]) .sheet').count()), '2. with no question: nothing of the lifter\'s own was in it');
      await shut(P);
    }
  }
  if (run(3)) {
    const P = await planPage(FILE, { items: ITEMS, sessions: LOG }); await plan(P, 'u1'); await style(P, 'u1', 'heavy');
    await tap(P, '.ied [data-act="lnOpen"]', 1);
    is(await ev(P, () => [...document.querySelectorAll('.ied [data-ln]')].map(e => [e.dataset.ln, e.value])), [['n', '3'], ['lo', '8'], ['hi', '10'], ['rest', '']], '3. a row opened has its sets, reps and rest');
    ok(/up once every set hits 10 reps\. It never goes heavier than the 5-rep set\./.test((await text(P, '.ied .rwb .small')).join(' ')), '3. and says how its weight goes', await text(P, '.ied .rwb .small'));
    await type(P, '.ied [data-ln="n"]', 4); await type(P, '.ied [data-ln="lo"]', 6); await type(P, '.ied [data-ln="rest"]', 90);
    is((await item(P, 'u1')).sp, sorted({ weeks: [{ lines: [{ n: 1, lo: 5, hi: 5 }, { n: 4, lo: 6, hi: 10, rest: 90 }] }], by: 'heavy' }), '3. numbers typed are kept, and the style keeps its name');
    is((await workout(P, 'bench')).map(x => x[0]), [1, 4], '3. and the workout has them');
    await plan(P, 'u1');
    await type(P, '.ied [data-ln="lo"]', 12); is([(await item(P, 'u1')).sp.weeks[0].lines[1].lo, (await item(P, 'u1')).sp.weeks[0].lines[1].hi], [12, 12], '3. a minimum over the maximum moves the maximum, as in a plain plan');
    await type(P, '.ied [data-ln="hi"]', 10); is([(await item(P, 'u1')).sp.weeks[0].lines[1].lo, (await item(P, 'u1')).sp.weeks[0].lines[1].hi], [10, 10], '3. and a maximum under the minimum moves the minimum');
    // Lighter by a percent: of the heaviest, 10% unless typed.
    await P.page.selectOption('.ied [data-lnfrom]', 'off'); await wait(200);
    let r = await rows(P); is([r[1][0], await P.page.inputValue('.ied [data-ln="pc"]')], ['4 × 10 10% lighter', '10'], '3. "Lighter by %" starts at 10% and says so on its row');
    // 210 x 5 is this lifter's five: 190 is a tenth under it, and more than they can lift ten times.
    is([r[1][1], /10% lighter than set 1 is 190\slb, too heavy for 10 reps, so go lighter\./.test((await text(P, '.ied .rwb .small')).join(' '))], ['175 lb', true], '3. at 10 reps the weight is lighter than its percent, and says why', await text(P, '.ied .rwb .small'));
    await type(P, '.ied [data-ln="lo"]', 5); await type(P, '.ied [data-ln="hi"]', 5); r = await rows(P); is(r.map(x => x[1]), ['210 lb', '190 lb'], '3. at 5 it is 10% under the heaviest, on a load the bar makes');
    await type(P, '.ied [data-ln="pc"]', 20); r = await rows(P); ok(+bare(r[1][1]) === Math.round((+bare(r[0][1]) * 0.8) / 5) * 5, '3. a percent typed moves it', r);
    await type(P, '.ied [data-ln="hi"]', 10); await type(P, '.ied [data-ln="lo"]', 10); await P.page.selectOption('.ied [data-lnfrom]', 'top'); await wait(200); is((await rows(P)).map(x => /Heaviest/.test(x[0])), [false, true], '3. "Heaviest Set" marks one row');
    await P.page.selectOption('.ied [data-lnfrom]', 'auto'); await wait(200); ok(!(await item(P, 'u1')).sp.weeks[0].lines.some(l => l.top || l.off || l.pc), '3. "Automatic" takes every mark off');
    await P.page.setChecked('.ied [data-lnout]', true); await wait(200); is((await rows(P))[1][0], '4 × 10+', '3. "All-Out Last Set" shows as "10+"'); ok((await text(P, '.ied .rwn')).filter(t => /as many more as you can/.test(t)).length === 1, '3. what "10+" asks is said once');
    // Moved, added, taken out and put back.
    await tap(P, '.ied [data-act="lnMove"][data-by="-1"]'); is((await item(P, 'u1')).sp.weeks[0].lines.map(l => l.lo), [10, 5], '3. the arrow moves a row up'); is(await P.page.locator('.ied [data-ln="n"]').inputValue(), '4', '3. and it stays open');
    ok(await P.page.locator('.ied [data-act="lnMove"][data-by="-1"]').isDisabled(), '3. the first can\'t go further up');
    is(await text(P, '.ied .selb'), ['Top Set + Back-Offs'], '3. the style keeps its name while its rows are the same');
    await tap(P, '.ied [data-act="lnAdd"]'); const three = await item(P, 'u1');
    is([three.sp.weeks[0].lines.length, three.sp.by, await text(P, '.ied .selb')], [3, undefined, ['Custom']], '3. "+ Different Sets" adds a row, and the plan is "Custom" from then on');
    ok((await P.page.locator('.ied .rw.open [data-ln="n"]').count()) === 1, '3. the row added is open');
    await tap(P, '.ied [data-act="lnDel"]'); is((await item(P, 'u1')).sp.weeks[0].lines.length, 2, '3. "Remove These Sets" takes it out'); await undo(P);
    is(await item(P, 'u1'), three, '3. and "Undo" puts it back as it was');
    for (let i = 0; i < 24; i++) if (await P.page.locator('.ied [data-act="lnAdd"]').isEnabled()) await tap(P, '.ied [data-act="lnAdd"]');
    ok(await P.page.locator('.ied [data-act="lnAdd"]').isDisabled() && (await item(P, 'u1')).sp.weeks[0].lines.length === 20, '3. rows end at a limit, 20', (await item(P, 'u1')).sp.weeks[0].lines.length);
    await shut(P);
  }
  if (run(4)) {
    const P = await planPage(FILE, { items: ITEMS, sessions: LOG }); await plan(P, 'u1'); await style(P, 'u1', 'custom');
    ok((await P.page.locator('.ied .rw.open').count()) === 1, '4. "Custom" on a plain lift opens its one row');
    for (let i = 0; i < 3; i++) await tap(P, '.ied [data-act="wkAdd"]');
    is([(await weeks(P)).length, await said(P, 'u1')], [4, '4 weeks, week 1 next'], '4. "+ Week" three times: four weeks');
    await type(P, '.ied [data-wkoff]', 20); is((await weeks(P))[3][0], 'Week 4 20% lighter', '4. "Lighter by %" makes the last week a lighter one');
    const load = +bare((await rows(P))[0][1]), usual = +(await weeks(P))[0][1].match(/at (\d+)$/)[1]; ok(load === Math.round((usual * 0.8) / 5) * 5, '4. its weight is 20% under the usual', { load, usual });
    // Sets in every week, once under them all.
    await tap(P, '.ied [data-act="lnAdd"][data-w="e"]'); is(((await item(P, 'u1')).sp.every ?? []).length, 1, '4. "+ Sets in Every Week" adds one row for them all'); ok(/every week/i.test((await rows(P)).pop()[0]), '4. which says so', await rows(P));
    ok((await workout(P, 'bench')).length === 2, '4. and the workout has it after the week\'s own'); await plan(P, 'u1');
    const four = await item(P, 'u1'); if (!(await P.page.locator('.ied .rww.open').count())) await tap(P, '.ied [data-act="weekOpen"]', 3); await tap(P, '.ied [data-act="wkDel"]'); is((await weeks(P)).length, 3, '4. "Remove Week" takes one out'); await undo(P); is(await item(P, 'u1'), four, '4. and "Undo" puts it back');
    for (let i = 0; i < 4; i++) { await plan(P, 'u1'); const n = (await weeks(P)).length; if (n < 2) break; if (!(await P.page.locator('.ied .rww.open').count())) await tap(P, '.ied [data-act="weekOpen"]', n - 1); await tap(P, '.ied [data-act="wkDel"]'); }
    const one = await item(P, 'u1'); is([one.sp.weeks.length, one.sp.every, one.sp.weeks[0].lines.length], [1, undefined, 2], '4. with one week left, the sets of every week are its own');
    await shut(P);
    // Which week is next: read from the workouts done.
    const at = (d, wk) => [d, [['backSquat', [5, 5], [[200, 5], [200, 5], [200, 5]], { ps: 3, ln: { wk: [wk, 3], all: [3, 0] } }]]];
    const Q = await planPage(FILE, { items: [['backSquat', 3, 5, 5, 180, { sp: setPlan('3x5 / 4x5 / 5x5') }]], sessions: [at(DAYS[0], 1), at(DAYS[1], 2)] }); await plan(Q, 'u0');
    is([await said(Q, 'u0'), (await weeks(Q)).map(x => /Next/.test(x[0]))], ['3 weeks, week 3 next', [false, false, true]], '4. two weeks done: week 3 is next'); is((await workout(Q, 'backSquat')).map(x => x[0]), [5], '4. and the workout has its five sets');
    await shut(Q);
  }
  if (run(5)) {
    const P = await planPage(FILE, { items: [ITEMS[0], ['bench', 3, 8, 10, 180, { sp: setPlan('3x8-10 / 4x8-10 / 5x8-10 / 2x8-10 ~20%') }], ['cableRow', 3, 8, 12, 120, { sp: setPlan('1x6, 2x8, 1x15') }]], sessions: LOG });
    const was = await item(P, 'u1'); await plan(P, 'u1'); await style(P, 'u1', 'pyramid');
    is(await text(P, '#modal h3, #modal p, #modal .btn'), ['Replace your 4 weeks?', 'Barbell Bench Press will be 12, 10, 8, 6 instead. Your logged workouts stay.', 'Use Pyramid', 'Cancel'], '5. four weeks built by hand: the question says what goes and what comes');
    await tap(P, '#modal .btn:text-is("Cancel")'); is(await item(P, 'u1'), was, '5. "Cancel" changes nothing');
    const n = await ev(P, () => window.__ironlog.undoStack.length); await style(P, 'u1', 'pyramid'); await tap(P, '#modal .btn:text-is("Use Pyramid")'); await wait(200);
    is([await said(P, 'u1'), (await ev(P, () => window.__ironlog.undoStack.length)) - n], ['12, 10, 8, 6, rest 3:00', 1], '5. "Use Pyramid" replaces them in one step'); await undo(P); is(await item(P, 'u1'), was, '5. and "Undo" brings the four weeks back');
    await tap(P, '#view [data-act="toggleItem"][data-uid="u1"]'); await plan(P, 'u2'); await style(P, 'u2', '531');
    is((await text(P, '#modal h3, #modal p')), ['Replace your 3 rows?', 'Seated Cable Row will be 5/3/1 over 3 weeks instead. Your logged workouts stay.'], '5. rows built by hand: the same question'); await tap(P, '#modal .btn:text-is("Cancel")');
    await shut(P);
  }
  if (run(6)) {
    const P = await planPage(FILE, { items: ITEMS, sessions: LOG }); await plan(P, 'u0'); await style(P, 'u0', '531');
    is((await text(P, '.ied .grid3 p.two'))[0], asDrawn('Your percentages go by this. About 90% of your best lately, 302 lb, is a good start.').replace(/\u00a0/g, ' '), '6. "Plan Max" says what it is, and of what');
    await type(P, '.ied [data-pmax]', 300); is([(await weeks(P))[0][1], Math.round((await lift(P, 'backSquat')).pmax / 0.45359237)], ['195×5, 225×5, 255×5+', 300], '6. one typed moves every week at once, and is kept on the lift');
    await type(P, '.ied [data-pmax]', 0); is([Math.round((await lift(P, 'backSquat')).pmax / 0.45359237), await P.page.inputValue('.ied [data-pmax]')], [300, '300'], '6. 0 is no max: the one there was stays, on screen too'); ok(/Enter a training max over 0, or leave it blank/.test(await ev(P, () => document.body.innerText)), '6. and why is said');
    await type(P, '.ied [data-pmax]', ''); is([await said(P, 'u0'), (await lift(P, 'backSquat')).pmax ?? null], ['5/3/1, no training max yet', null], '6. left blank: none, and the line says so');
    is((await weeks(P))[0][1], '65%×5, 75%×5, 85%×5+', '6. and the weeks show their percents');
    await type(P, '.ied [data-pmax]', 270); await tap(P, '.ied [data-act="moreOpen"]'); await type(P, '.ied [data-it="maxBy"]', 10); await wait(900);
    is([Math.round((await lift(P, 'backSquat')).pmaxBy / 0.45359237), (await P.page.locator('.ied [data-it="rir"]').count())], [10, 0], '6. "Plan Max Step" under "More" is kept; "Reps to Spare" is not asked where every set is a percent');
    await tap(P, '.ied [data-act="moreOpen"]'); ok(/Training max step 10\slb/.test((await text(P, '.ied .mr'))[0]), '6. closed, "More" says what was changed from the usual', await text(P, '.ied .mr'));
    await shut(P);
  }
  if (run(7)) {
    const P = await planPage(FILE, { items: ITEMS }); await plan(P, 'u1'); await tap(P, '.ied [data-act="styleOpen"]'); await wait(200);
    is(await ev(P, () => [...document.querySelectorAll('#modal [data-act="stylePick"] span')].map(e => e.innerText)), ['3 × 8-10', '1 × 5, then 3 × 8-10', '12, 10, 8, 6 reps, heavier each set', '3 weeks of 5, 3, and 1 reps, from a training max', 'Your own sets, percentages, and weeks'], '7. nothing logged: the sheet makes up no weight'); ok(/Weights show after your first workout\./.test((await text(P, '#modal p')).join()), '7. and says when they come');
    await tap(P, '#modal [data-act="stylePick"][data-k="heavy"]'); await wait(250); is([(await rows(P)).map(x => x[1]), (await text(P, '.ied .rwn')).join()], [['–', '–'], 'Weights show after your first workout.'], '7. a dash for each, and the same line');
    await style(P, 'u1', '531'); is([await said(P, 'u1'), await P.page.inputValue('.ied [data-pmax]'), (await text(P, '.ied .grid3 p.two'))[0]], ['5/3/1, no training max yet', '', 'Type about 90% of your best single, or leave it blank and your first workout finds it.'], '7. "5/3/1": no max made up, and what to do about it');
    await shut(P);
  }
  if (run(8)) {
    const KINDS = [['dbBench', 60, 10, 'lb'], ['cableRow', 140, 10, 'lb'], ['legPress', 360, 20, 'lb'], ['pullup', 25, 5, 'lb'], ['assistPullup', -50, 10, 'lb'], ['bench', 80, 2.5, 'kg'], ['dbBench', 28, 2, 'kg']];
    for (const [id, w, step, unit] of KINDS) {
      const P = await planPage(FILE, { unit, bw: unit === 'kg' ? 82 : 180, items: [[id, 3, 8, 10, 120]], sessions: DAYS.map(d => [d, [[id, [8, 10], [[w, 9], [w, 9], [w, 8]], { ps: 3 }]]]) });
      for (const k of ['heavy', 'pyramid', '531']) {
        await plan(P, 'u0'); await style(P, 'u0', k); const r = k === '531' ? null : await rows(P), wk = k === '531' ? (await weeks(P)).map(x => x[1]).join() : '';
        ok(!/NaN|undefined|–|%×/.test(JSON.stringify(r) + wk), `8. ${id} in ${unit}, "${k}": a weight on every row`, r ?? wk);
        const got = (await workout(P, id)).map(x => x[1]);
        if (r) is(got, r.map(x => id === 'assistPullup' ? bare(x[1]).replace('−', '') : bare(x[1]) || '0'), `8. ${id} in ${unit}, "${k}": the workout's own`);
        const loads = got.map(x => (id === 'assistPullup' ? -1 : 1) * +x); ok(loads.every(x => Number.isFinite(x)) && (k !== 'heavy' || loads[0] >= loads[1]), `8. ${id} in ${unit}, "${k}": the heavy set is the heaviest`, loads);
        if (k === 'pyramid') ok(loads.every((x, i) => !i || x >= loads[i - 1]) && loads[3] > loads[0], `8. ${id} in ${unit}, "pyramid": never lighter than the set before`, loads);
        if (!['bench'].includes(id)) ok(loads.every(x => Math.abs((x - w) / step - Math.round((x - w) / step)) < 0.02 || Math.abs((x - w) / (step / 2) - Math.round((x - w) / (step / 2))) < 0.02), `8. ${id} in ${unit}, "${k}": loads the equipment has`, loads);
      }
      await shut(P);
    }
    const H = await planPage(FILE, { items: [['plank', 3, 30, 60, 60]], sessions: DAYS.map(d => [d, [['plank', [30, 60], [[0, 50], [0, 45], [0, 40]], { ps: 3 }]]]) }); await plan(H, 'u0'); await tap(H, '.ied [data-act="styleOpen"]'); await wait(200);
    is(await ev(H, () => [...document.querySelectorAll('#modal [data-act="stylePick"] b')].map(e => e.innerText)), ['Straight Sets', 'Custom'], '8. a hold is offered the styles that aren\'t in reps'); await tap(H, '#modal [data-act="stylePick"][data-k="custom"]'); await wait(200);
    ok(!(await H.page.locator('.ied [data-lnout]').count()) && /Min Seconds/.test((await text(H, '.ied')).join()), '8. and its rows are in seconds, with no all-out set'); await shut(H);
  }
  if (run(9)) {
    const P = await planPage(FILE, { items: ITEMS, sessions: LOG }); await tap(P, '[data-act="startSession"]'); const b0 = await ev(P, () => window.__ironlog.state.draft.ex.findIndex(b => b.exId === 'bench'));
    await tap(P, `#view [data-act="sDone"][data-b="${b0}"]`); await wait(300); const did = () => ev(P, () => window.__ironlog.state.draft.ex.filter(b => b.exId === 'bench').flatMap(b => b.sets.filter(s => s.done).map(s => [Math.round(s.w / 0.45359237), s.r]))); const done = await did();
    await plan(P, 'u1'); await style(P, 'u1', 'heavy'); is(await did(), done, '9. a style picked during the workout: the set done is still there, as it was'); ok(done.length === 1, '9. a guard: one was done', done);
    await ev(P, () => { const L = window.__ironlog; L.ui.tab = 'workout'; L.render(); }); await wait(150); ok(!/NaN|undefined/.test(await ev(P, () => document.getElementById('view').innerText)), '9. and the workout still draws'); await undo(P).catch(() => {}); await shut(P);
  }
  if (run(10)) for (const [w, dark] of [[390, true], [390, false], [320, true], [320, false]]) {
    const at = `10. ${w} px, ${dark ? 'dark' : 'light'}: `, P = await planPage(FILE, { w, dark, items: [['backSquat', 3, 5, 8, 180, { sp: { ...setPlan(P531, '531') } }], ['bench', 3, 8, 10, 180, { sp: setPlan('1x5 top, 3x8-10 -10% / 3x8-10 ~20% // 5x10 50%') }], ITEMS[2]], sessions: LOG, max: { backSquat: [270, '2026-12-01'], bench: [210, '2026-12-01'] } });
    const bad = [];
    const look = async name => { const r = await ev(P, () => { const p = document.getElementById('page'), m = document.querySelector('#modal:not([hidden]) .sheet'), root = m || document.querySelector('.ied'); const wide = [document.documentElement, p, m].filter(Boolean).some(e => e.scrollWidth > e.clientWidth + 1);
      const small = [...root.querySelectorAll('button, select, input[type="text"], label.check-inline')].filter(e => { const b = e.getBoundingClientRect(), h = Math.max(b.height, parseFloat(getComputedStyle(e, '::before').height) || 0); return b.height && h < 43.5 && !e.classList.contains('tipi') && !e.closest('.row') ; }).map(e => `${e.className || e.dataset.ln} ${Math.round(e.getBoundingClientRect().height)}`);
      const cut = [...root.querySelectorAll('.a, .w:not(.sum), .selb, b')].filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => e.innerText);
      const long = [...root.querySelectorAll('p')].map(e => e.innerText.trim()).filter(t => t.split(/\s+/).filter(x => /[A-Za-z]/.test(x)).length > 22); return { wide, small, cut, long }; }); if (r.wide || r.small.length || r.cut.length || r.long.length) bad.push([name, r]); await shot(P, `set-style-${name}-${w}-${dark ? 'dark' : 'light'}`); };
    await plan(P, 'u0'); await look('531'); await tap(P, '.ied [data-act="weekOpen"]'); await tap(P, '.ied [data-act="lnOpen"]', 2); await look('531 row'); await tap(P, '.ied [data-act="moreOpen"]'); await look('531 more'); await tap(P, '.ied [data-act="styleOpen"]'); await wait(250); await look('sheet'); await tap(P, '#modal [data-act="mClose"], #modal .mx');
    await plan(P, 'u1'); await look('weeks'); await tap(P, '.ied [data-act="weekOpen"]', 1); await look('a lighter week'); await tap(P, '.ied [data-act="lnOpen"][data-w="e"]'); await look('every week');
    ok(!bad.length, at + 'nothing is wider than the screen or cut, every control is 44 px, no paragraph runs long', bad); await shut(P);
  }
  if (run(11)) {
    const sp = setPlan('1x5+ 85%, 3x8-10 / 1x3+ 90%, 3x8-10 -15% / 1x5 top, 2x12 ~20% // 5x10 50%'), P = await planPage(FILE, { items: [['bench', 3, 8, 10, 180, { sp }], ['cableRow', 3, 8, 12, 120], ['backSquat', 3, 5, 5, 180, { out: true }]], sessions: LOG, max: { bench: [210, '2026-12-01'] } });
    is((await item(P, 'u0')).sp, sorted(sp), '11. a plan of weeks, percents and sets in every week is read as it was written');
    await ev(P, () => window.__ironlog.saveNow()); await wait(200); await P.page.reload(); await wait(800); is([(await item(P, 'u0')).sp, (await item(P, 'u2')).out], [sorted(sp), true], '11. and after the app is opened again');
    is(Object.keys(await item(P, 'u1')), ['exId', 'inc', 'repMax', 'repMin', 'rest', 'rir', 'sets', 'ss', 'uid'], '11. a plain plan has no field of any of it');
    const junk = await ev(P, () => { const L = window.__ironlog, s = JSON.parse(JSON.stringify(L.state)), it = s.routines[0].days[0].items[0]; it.sp = { weeks: [{ lines: [{ n: 'x', lo: -3, hi: 1e9, pc: 40 }, null, 7] }, 'no', { lines: [] }], every: 'no', by: '<b>' }; const n = L.normalize(s).routines[0].days[0].items[0]; return n.sp ?? null; });
    ok(junk === null || junk.weeks.every(w => w.lines.length && w.lines.every(l => l.n >= 1 && l.lo >= 1 && l.hi >= l.lo && l.hi < 1000 && (l.pc == null || l.pc <= 1.5))) && !/<b>/.test(JSON.stringify(junk)), '11. broken fields in a file are read as something a lifter can do, or left out', junk);
    await shut(P);
  }
  if (run(12)) {
    const P = await planPage(FILE, { items: [['bench', 3, 8, 10, 60, { sp: setPlan('1x5 top, 3x8-10') }], ['backSquat', 3, 5, 5, 60, { out: true }], ['deadlift', 3, 8, 10, 60]], sessions: LOG });
    await ev(P, () => { const L = window.__ironlog; L.state.settings.profile = { goal: 'strength', exp: 'over' }; L.saveNow(); L.ui.tab = 'settings'; L.render(); }); await wait(250);
    // 3.0: "You" is a page of Settings (2.98: "Your Training", a section of it).
    await tap(P, '#setTab [data-act="setOpen"][data-g="you"]'); await wait(200); await tap(P, '#view [data-act="profApply"]'); await wait(200);
    const q = (await text(P, '#modal .sheet')).join(' ');
    ok(/3 exercises\. Heavy compounds go to 3 to 6 reps.*Different sets and all-out sets keep their reps\./.test(q), '12. "Your Training" says which reps stay before it changes the routine', q);
    await tap(P, '#modal [data-act="mOk"]'); await wait(250);
    const it = await Promise.all(['u0', 'u1', 'u2'].map(u => item(P, u)));
    is(it.map(x => [x.repMin, x.repMax, x.rest]), [[8, 10, 180], [5, 5, 180], [3, 6, 180]], '12. sets of their own keep their reps and get the rest; a plain lift gets both');
    is(it[0].sp, sorted(setPlan('1x5 top, 3x8-10')), '12. and the rows stay as they were');
    await shut(P);
  }
  console.log(fails.length ? `\n${fails.length} FAILED` : '\nALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error('FAIL', e); process.exit(1); });
