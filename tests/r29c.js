// r29.5 (V, 2026-10-04): the common lifts marked (a Common tag, first in the
// exercise picker and in Plan's list, a filter in the library) instead of only
// the less common ones; the target RIR of 1 explained in the Plan editor and
// the Guide; and the Claude-only features (debrief, Ask Claude, suggested
// swaps, Claude reading typed sets) left out of the installed build, which
// never used them, while the source keeps them for the Claude artifact.
// Runs on the source and again on dist/ (tests/run.js).
const { open } = require('./h');
const fs = require('fs');
const fails = []; const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('ok  ', m); };
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const P = await open('index.html', { touch: true, clock: '2026-10-04T10:00:00' });
  const { page } = P; const ev = (f, a) => page.evaluate(f, a);
  await ev(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.saveNow(); L.render(); });

  // ---- Common lifts.
  // The library is a section of Plan again (3.1); its Most Common and Less Common filters are under More Filters.
  const openLib = () => ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.ui.pages = []; L.ui.tab = 'program'; L.ui.lib = undefined; L.ui.folds['program:library'] = true; L.render(); document.querySelector('#view [data-act="libMore"]').click(); }).then(() => page.selectOption('#view [data-mbind="day"]', '1'));  // "+ Adds To" Back, which holds no bench
  await openLib(); await wait(150);
  const lib = await ev(() => ({ chips: [...document.querySelectorAll('#view [data-act="libCommon"]')].map(b => b.innerText.trim()), on: (document.querySelector('#view [data-act="libCommon"].on') || {}).innerText, i: !!document.querySelector('#view [aria-label="About most common and less common"]') }));
  ok(lib.chips.join(',') === 'Most Common,Less Common' && lib.on === undefined && lib.i, 'the library filters All, Most common, and Less common, with an i that says what each means', lib);
  // A lift found by its name: the search's list tags every row.
  const tagOf = async name => { await page.fill('#libQ', name); await wait(100); return ev(n => { const it = [...document.querySelectorAll('#bLib .nav')].find(h => h.querySelector('b') && h.querySelector('b').innerText === n); return it ? [...it.querySelectorAll('.tag')].map(t => t.innerText) : null; }, name); };
  ok((await tagOf('Barbell Bench Press'))[0] === 'Most Common', 'a most-logged lift (Barbell Bench Press) is tagged Most common, first', await tagOf('Barbell Bench Press'));
  ok((await tagOf('Meadows Row')).includes('Less Common') && !(await tagOf('Meadows Row')).includes('Most Common'), 'a less common lift keeps its Less common tag and is not Most common');
  const neither = await tagOf('Front Squat');
  ok(!neither.includes('Most Common') && !neither.includes('Less Common'), 'a lift in neither group carries neither tag', neither);
  await page.fill('#libQ', ''); await wait(100);
  await page.click('#view [data-act="libCommon"][data-v="common"]'); await wait(100);
  const onlyC = await ev(() => { const rows = [...document.querySelectorAll('#bLib .nav')].filter(h => h.querySelector('b')); return { n: rows.length, allC: rows.every(h => { const L = window.__ironlog; const e = L.state.exercises.find(x => x.name === h.querySelector('b').innerText); return L.isCommon(e) && ![...h.querySelectorAll('.tag')].some(t => t.innerText === 'Most Common'); }), on: document.querySelector('#view [data-act="libCommon"].on').innerText, pressed: document.querySelector('#view [data-act="libCommon"][data-v="common"]').getAttribute('aria-pressed') }; });
  ok(onlyC.n === 30 && onlyC.allC && onlyC.on === 'Most Common' && onlyC.pressed === 'true', 'Most common shows only the 30 most-logged lifts (r33: 53 was too many to help), without the tag repeating the filter on every row', onlyC);
  await page.click('#view [data-act="libCommon"][data-v="rare"]'); await wait(100);
  const onlyR = await ev(() => { const rows = [...document.querySelectorAll('#bLib .nav')].filter(h => h.querySelector('b')); return { n: rows.length, allR: rows.every(h => { const L = window.__ironlog; const e = L.state.exercises.find(x => x.name === h.querySelector('b').innerText); return e.rare && ![...h.querySelectorAll('.tag')].some(t => t.innerText === 'Less Common'); }) }; });
  ok(onlyR.n > 10 && onlyR.allR, 'Less common still filters as before', onlyR);
  const chipH = await ev(() => Math.round(document.querySelector('#view [data-act="libCommon"]').getBoundingClientRect().height));
  ok(chipH >= 40, 'filter chips are full-size chips', chipH);
  // Someone who marks a staple as less common does not see it called common.
  await ev(() => { const L = window.__ironlog; const e = L.state.exercises.find(x => x.id === 'bench'); e.rare = true; L.saveNow(); });
  await openLib(); await wait(150);
  const mark = await tagOf('Barbell Bench Press');
  await ev(() => { const L = window.__ironlog; const e = L.state.exercises.find(x => x.id === 'bench'); e.rare = false; L.saveNow(); });
  ok(mark.includes('Less Common') && !mark.includes('Most Common'), 'a most-logged lift marked less common by the lifter reads Less common only', mark);
  // Nothing is stored for it.
  ok(await ev(() => !JSON.stringify(window.__ironlog.state).includes('"common"')), 'nothing about Common is saved in the log');

  // The exercise picker: Common first.
  await ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.ui.tab = 'today'; L.render(); });
  await ev(() => { const b = document.querySelector('#view .hero [data-act="startSession"]'); if (b) b.click(); });
  await wait(200);
  await ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.ACT.pickSession(); });
  await wait(150);
  const pk = await ev(() => { const L = window.__ironlog; const C = n => L.isCommon(L.state.exercises.find(x => x.name === n)); const grps = [...document.querySelectorAll('#pickList .gl')]; const g = grps.map(x => x.textContent); const of = re => { const h = grps.find(x => re.test(x.textContent)); return h ? [...h.nextElementSibling.querySelectorAll('.nav')].filter(x => x.querySelector('b')) : []; }; const between = of(/^Most Common$/), after = of(/^All Others$/); const name = x => x.querySelector('b').innerText; return { g, n: between.length, allC: between.every(x => C(name(x))), after: after.some(x => C(name(x))), repeat: between.some(x => [...x.querySelectorAll('.tag')].some(t => t.innerText === 'Most Common')), others: after.length, nIn: L.state.exercises.filter(e => !e.archived && L.isCommon(e)).length }; });
  ok(pk.g.some(x => x === 'Most Common') && pk.g.some(x => x === 'All Others') && pk.others > 0 && pk.n === 30 && pk.allC && !pk.after && !pk.repeat, 'the picker lists the Most common lifts first, then all the others, with no repeats and no tag repeating the heading', pk);
  // A muscle filter puts the common lifts for that muscle first.
  await page.click('#modal [data-act="libMore"]'); await wait(100);
  await page.selectOption('[data-mbind="m"]', 'chest'); await wait(100);
  const chest = await ev(() => [...document.querySelectorAll('#pickList .nav')].filter(x => x.querySelector('b')).map(x => ({ n: x.querySelector('b').innerText, c: [...x.querySelectorAll('.tag')].some(t => t.innerText === 'Most Common') })));
  const firstNon = chest.findIndex(x => !x.c), lastC = chest.map(x => x.c).lastIndexOf(true);
  ok(chest.length > 5 && firstNon > 0 && lastC < firstNon, 'with a muscle chosen, its common lifts come first', chest.slice(0, 12));
  await page.selectOption('[data-mbind="m"]', ''); await page.fill('#pickQ', 'curl'); await wait(100);
  const curl = await ev(() => [...document.querySelectorAll('#pickList .nav')].filter(x => x.querySelector('b')).map(x => ({ n: x.querySelector('b').innerText, c: [...x.querySelectorAll('.tag')].some(t => t.innerText === 'Most Common') })));
  const fn = curl.findIndex(x => !x.c);
  ok(curl.length > 4 && fn > 0 && curl.slice(fn).every(x => !x.c), 'a search lists the common matches first', curl.map(x => x.n + (x.c ? '*' : '')));
  await ev(() => window.__ironlog.ACT.mClose());

  // Plan's library: common first.
  await openLib(); await wait(100); await page.selectOption('[data-mbind="m"]', 'biceps'); await wait(100);
  const plan = await ev(() => [...document.querySelectorAll('#bLib .nav')].filter(x => x.querySelector('b')).map(x => ({ n: x.querySelector('b').textContent, c: [...x.querySelectorAll('.tag')].some(t => t.textContent === 'Most Common') })));
  const pfn = plan.findIndex(x => !x.c);
  ok(plan.length > 4 && pfn > 0 && plan.slice(pfn).every(x => !x.c), "Plan's Exercise Library puts common lifts first and says so", plan.slice(0, 8));

  // ---- The target RIR of 1, explained.
  const tip = await ev(async () => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.ui.pages = []; L.ui.tab = 'program'; L.render(); if (!document.querySelector('[data-act="toggleItem"]')) { document.querySelector('[data-act="dFold"]').click(); await new Promise(r => setTimeout(r, 100)); } const it = document.querySelector('[data-act="toggleItem"]'); if (it && it.getAttribute('aria-expanded') !== 'true') it.click(); await new Promise(r => setTimeout(r, 100)); document.querySelector('.ied [data-act="moreOpen"]')?.click(); await new Promise(r => setTimeout(r, 100)); const s = document.querySelector(`label.field button.tipi[aria-label="About Target RIR"]`); return s ? { tip: s.dataset.tip, i: true } : null; });
  // Since 2.34 (99, V 2026-11-08) a tip says "rule of thumb" and the sources are in the Guide's Sources section.
  ok(tip && /rule of thumb/.test(tip.tip) && !/Robinson 2024|Refalo 2024/.test(tip.tip) && !/—/.test(tip.tip), 'the Plan editor says why the target RIR is 1, as a rule of thumb, its sources in the Guide', tip);
  const guide = await ev(() => { const L = window.__ironlog; L.ACT.guideOpen({ dataset: { g: 'plan' } }); document.querySelectorAll('#modal details').forEach(d => d.open = true); return document.getElementById('modal').innerText; });
  ok(/target RIR is 1 unless you change it/i.test(guide) && /Robinson 2024/.test(guide) && /Refalo 2024/.test(guide), 'the Guide says the same under Plan, and names the sources');
  await ev(() => window.__ironlog.ACT.mClose());

  // ---- The Claude artifact was retired on 2026-09-27 (OWNER.md), and in r46 its
  // features left the source as well, so neither the source nor a build has them.
  // The page, and since r49 the source files too: the page's script is bundled and its comments are gone, and the /*ai{ markers were comments.
  const html = [fs.readFileSync(process.env.IRONLOG_FILE || 'index.html', 'utf8'), ...require('./h').sourceTexts()].join('\n');
  const words = ['AI_STYLE', 'debriefPrompt', 'reviewPrompt', 'swapPrompt', 'aiDigest', 'Ask Claude', 'Debrief with Claude', 'Reading with Claude', 'You are an experienced'];
  ok(words.every(w => !html.includes(w)) && !/\/\*ai\{|\/\*\}ai/.test(html), 'no Claude prompt, button, or block marker is left, in the source or a build', words.filter(w => html.includes(w)));
  const ai = await ev(() => { const L = window.__ironlog; return { keys: ['aiDebrief', 'aiReview', 'aiAsk', 'bAiSwap', 'aiSwapAsk'].filter(k => L.ACT[k]), fns: ['aiDigest', 'debriefPrompt', 'reviewPrompt', 'swapPrompt', 'AI'].filter(k => L[k]) }; });
  ok(!ai.keys.length && !ai.fns.length, 'and none of their actions or functions are reachable', ai);
  // Type or dictate still reads sets, and says the pattern when it cannot.
  await ev(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); });
  await wait(100);
  const q = await ev(async () => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); const d = L.state.draft; const bi = d.ex.findIndex(b => !L.EX(b.exId).timed); L.ACT.bQuick({ dataset: { b: String(bi) } }); await new Promise(r => setTimeout(r, 50)); document.getElementById('qTxt').value = 'gibberish words'; L.ACT.qFill(); await new Promise(r => setTimeout(r, 50)); const err = L.ui.modal && L.ui.modal.err; document.getElementById('qTxt').value = '100x8, 8, 7 rir 2'; L.ACT.qFill(); await new Promise(r => setTimeout(r, 80)); const b = L.state.draft.ex[bi]; return { err, done: b.sets.filter(s => s.done).map(s => [s.r, s.rir]), open: !!L.ui.modal }; });
  ok(/That can't be read\. Try it like this: 205 x 5, 175 x 10, 10, 9/.test(q.err || '') && JSON.stringify(q.done.slice(0, 3)) === '[[8,2],[8,2],[7,2]]' && !q.open, 'Type or Dictate Sets still fills sets, and explains the pattern when it cannot read the text', q);

  ok(!P.errors.length, 'no page errors', P.errors);
  await P.browser.close();
  console.log(fails.length ? `FAILURES ${fails.length}` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL crash', e && e.stack || e); process.exit(1); });
