// History: every workout and cardio entry under its month, found by a search and the chips, its card opened, done again,
// edited and deleted, and Recently Deleted. A search finds a lift by any name it goes by, and shows its sets. An edit saved
// or cancelled comes back to its card, and keeps what a newer build wrote on a set. HISTORY_ONLY=2,4 runs those sections.
const { open } = require('./h');
const FILE = process.argv[2] || process.env.IRONLOG_FILE || 'index.html';
const ONLY = (process.env.HISTORY_ONLY || '').split(',').filter(Boolean);
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 700) : ''); } else console.log('ok  ', m); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const LB = 0.45359237, TODAY = '2026-12-23';
const day = n => new Date(Date.parse(TODAY + 'T12:00:00Z') - n * 864e5).toISOString().slice(0, 10);
let P;
const ev = (f, a) => P.page.evaluate(f, a);
const click = async s => { await P.page.locator(s).filter({ visible: true }).first().click(); await wait(200); };
const text = s => ev(q => [...document.querySelectorAll(q)].map(e => e.innerText.replace(/\s+/g, ' ').trim()), s);
const set = (w, r, o = {}) => ({ w: w * LB, r, u: 'lb', rir: null, warm: false, drop: false, ...o });
const work = (id, ago, name, ex, o = {}) => ({ id, date: day(ago), t: Date.parse(day(ago) + 'T18:00:00Z'), dayName: name, routineId: 'R', dayId: 'd-' + name, dayIdx: 0, durMin: 50, notes: '', ex: ex.map(([exId, sets, x = {}]) => ({ exId, note: '', rr: [6, 10], ps: sets.length, sets, ...x })), ...o });
const seed = async (sessions, cardio = [], hidden = []) => {
  await ev(([sessions, cardio, hidden]) => {
    const L = window.__ironlog, st = L.state;
    Object.assign(st.settings, { onboarded: true, unit: 'lb', rirMode: 'off', hidden });
    const it = exId => ({ uid: 'u' + exId, exId, sets: 3, repMin: 6, repMax: 10, rir: 2, rest: 120, ss: null });
    Object.assign(st, { routines: [{ id: 'R', name: 'Mine', schedule: 'cycle', days: ['Push', 'Pull', 'Legs'].map(n => ({ id: 'd-' + n, name: n, rest: false, items: [it('bench')] })) }], activeRoutineId: 'R', sessions, cardio, breaks: [], bodyweights: [], measurements: [], injuries: [], draft: null, trash: [] });
    L.state = L.normalize(st); Object.assign(L.ui, { tab: 'history', modal: null, pages: [], histOpen: null, histLimit: 25 }); if ('histChip' in L.ui) Object.assign(L.ui, { histChip: '', histQ: '' });
    document.getElementById('modal').hidden = true; L.invalidate(); L.saveNow(); L.render();
  }, [sessions, cardio, hidden]);
  await wait(200);
};
const bench = (w, r = 8) => ['bench', [set(w, r), set(w, r), set(w, r)]], row = w => ['cableRow', [set(w, 10), set(w, 10)]], rdl = w => ['rdl', [set(w, 8), set(w, 7)]];
const LOG = () => [work('a', 58, 'Push', [bench(150)]), work('b', 51, 'Pull', [row(100), rdl(185)]), work('c', 16, 'Push', [bench(155)]), work('d', 9, 'Pull', [row(100), rdl(195)]), work('e', 2, 'Push', [bench(150, 6)])];
const CARDIO = () => [{ id: 'k1', date: day(3), kind: 'run', min: 32, dist: 5, hr: 145, when: 'solo', note: 'Easy pace', demo: false }, { id: 'k2', date: day(2), kind: 'bike', min: 20, dist: null, hr: null, when: 'after', note: '', demo: false }];
const sections = {
  async 1() { // the list
    await seed(LOG(), CARDIO());
    ok(/^5 workouts since/.test((await text('#view .meta'))[0]), 'the count of workouts and the first date', await text('#view .meta'));
    const m = await text('#view .mh');
    ok(m.length === 3 && /^December 3 workouts · \d PRs? · 2 cardio$/i.test(m[0]) && /^November 1 workout/i.test(m[1]) && /^October 1 workout/i.test(m[2]), 'a head for each month with what it holds', m);
    const c = await text('#view .hch');
    ok(c.length === 7 && /^Mon 21 Push 6|^Mon 21 Push 3 sets · 50\smin/i.test(c[0]) && /Bike 20\smin/.test(c[1]) && /Run 32\smin · 3\.1\d?\smi · 145 bpm/.test(c[2]), 'a card each, newest first, cardio after the workout of its day', c);
    // Two workouts of one day each say when.
    await seed([...LOG(), work('e2', 2, 'Pull', [row(100)], { t: Date.parse(day(2) + 'T23:30:00Z') })]);
    const two = (await text('#view .hch')).slice(0, 2);
    ok(two.every(t => /\d:\d\d/.test(t)), 'two workouts on one day say their start times', two);
    ok(!/\d:\d\d/.test((await text('#view .hch'))[2]), 'one alone on its day does not');
    // Last year's months say the year.
    await seed([work('old', 400, 'Push', [bench(150)])]);
    ok(/November 2025/i.test((await text('#view .mh'))[0]), "a month of another year says its year", await text('#view .mh'));
    await seed([]);
    ok(/No workouts yet/.test((await text('#view .meta'))[0]) && await ev(() => !!document.querySelector('[data-act="pastOpen"]') && !!document.querySelector('[data-act="impOpen"]') && !!document.querySelector('[data-act="calOpen"]')), 'with nothing logged: a past workout, an import and the calendar are there', await text('#view'));
  },
  async 2() { // search and chips
    await seed(LOG(), CARDIO());
    const chips = await text('#view .flt .chip');
    ok(chips.join() === 'All,PRs Only,Push,Pull,Cardio', 'the chips: all, PRs, each day of the plan done, the latest first, cardio', chips);
    const cards = () => ev(() => [...document.querySelectorAll('#view .hc')].map(e => e.id.slice(2)).join());
    const q = async t => { await P.page.fill('[data-hq]', t); await wait(150); };
    await q('rdl');
    ok(await cards() === 'd,b', 'a lift found by the short name lifters use', await cards());
    ok(/Romanian Deadlift 195\s?lb?\s?×\s?8|Romanian Deadlift 195×8, 195×7/.test((await text('#h-d'))[0]) && !/Cable/.test((await text('#h-d'))[0]), "its sets are read without opening the card, and no other lift's", await text('#h-d'));
    ok(await ev(() => document.activeElement === document.querySelector('[data-hq]') && document.querySelector('[data-hq]').value === 'rdl'), 'the field keeps the focus while the list is drawn again');
    await click('[data-act="histChip"][data-v="prs"]');
    const prs = await ev(() => { const L = window.__ironlog; return L.IDX().prs.filter(p => p.big && p.exId === 'rdl').map(p => p.sid).sort().reverse().join(); });
    ok(prs && await cards() === prs, "with PRs Only, the workouts with a PR on that lift", [prs, await cards()]);
    await q('');
    const all = await ev(() => [...new Set(window.__ironlog.IDX().prs.filter(p => p.big).map(p => p.sid))].length);
    ok(all > 0 && (await cards()).split(',').length === all, 'PRs Only alone: every workout with a counted PR', [all, await cards()]);
    await click('[data-act="histChip"][data-v="day:Pull"]');
    ok(await cards() === 'd,b', 'a day of the plan alone', await cards());
    await q('bench');
    ok(await cards() === '' && /Nothing found/.test(await ev(() => document.getElementById('view').innerText)), 'nothing found says so', await cards());
    await click('[data-act="histClear"]');
    ok((await cards()).split(',').length === 7 && await ev(() => document.querySelector('[data-hq]').value === ''), 'and Show All brings the whole list back', await cards());
    await click('[data-act="histChip"][data-v="cardio"]');
    ok(await cards() === 'k2,k1', 'cardio alone', await cards());
    await q('run');
    ok(await cards() === 'k1', 'a kind of cardio found by its name', await cards());
    await click('[data-act="histChip"][data-v=""]'); await q('push');
    ok(await cards() === 'e,c,a', 'a workout found by its name', await cards());
    // Cardio hidden in 2.98 stays hidden, with the way to show it.
    await seed(LOG(), CARDIO(), ['history:cardio']);
    ok((await cards()).split(',').length === 5 && !(await text('#view .flt .chip')).includes('Cardio') && await ev(() => !!document.querySelector('[data-act="secShow"][data-k="history:cardio"]')), 'cardio hidden: no cards, no chip, and + Cardio at the foot', await cards());
    // A plan of many days keeps the ones done last.
    await seed(Array.from({ length: 30 }, (_, i) => work('w' + i, i, 'Day ' + i, [bench(100)])));
    ok((await text('#view .flt .chip')).length === 14, 'at most 12 days of the plan as chips', await text('#view .flt .chip'));
    ok((await cards()).split(',').length === 25, 'a page of the list is 25 cards'); await click('[data-act="histMore"]');
    ok((await cards()).split(',').length === 30, 'and the rest is one tap away');
  },
  async 3() { // a card opened
    await seed([work('w', 2, 'Push', [['bench', [set(135, 10, { warm: true }), set(185, 8), set(185, 8), set(185, 7, { pt: 2 })], { note: 'Felt strong' }], ['dbCurl', [set(30, 10), set(30, 9)]]], { notes: 'Good gym', chk: { sleep: 1 } })]);
    await click('#h-w .hch');
    const t = (await text('#h-w'))[0];
    ok(/Bench Press/.test(t) && /185\s?×\s?8/.test(t) && /Felt strong/.test(t) && /Good gym/.test(t) && /Felt: sleep low/i.test(t), 'opened: how it felt, each lift, its sets and notes', t);
    const vol = await ev(() => Math.round(window.__ironlog.IDX().sessVol.find(v => v.id === 'w').vol / 0.45359237).toLocaleString());
    ok(t.includes(vol + ' lb lifted'), 'and the weight lifted, as the rest of the app has it', [vol, t]);
    ok(await ev(() => ['histRepeat', 'histEdit', 'histDel'].every(a => document.querySelector(`#h-w [data-act="${a}"]`))), 'Do Again, Edit and Delete');
    await click('#h-w [data-act="liftOpen"]');
    ok(/Bench Press/i.test((await text('#view h2'))[0]), "a lift's name opens its page", await text('#view h2'));
    await P.page.goBack(); await wait(300);
    ok(await ev(() => window.__ironlog.ui.tab === 'history' && !!document.querySelector('#h-w .hcb')), 'and Back returns to the card, still open');
    await click('#h-w [data-act="histRepeat"]');
    ok(await ev(() => window.__ironlog.state.draft.ex.map(b => b.exId).join() === 'bench,dbCurl'), 'Do Again starts a workout with its lifts');
  },
  async 4() { // an edit
    const s = work('w', 9, 'Push', [['bench', [set(185, 8, { rid: 'r1', zz: 7, pt: 1 }), set(185, 8, { rid: 'r2' })]]]);
    await seed([...LOG(), s]);
    await click('#h-w .hch'); await click('#h-w [data-act="histEdit"]');
    await P.page.fill('input[data-f="r"][data-b="0"][data-s="0"]', '9'); await wait(150);
    await click('[data-act="finish"]'); if (await ev(() => !!window.__ironlog.ui.modal)) await click('#modal .btn.primary');
    await wait(300);
    const r = await ev(() => { const L = window.__ironlog, x = L.state.sessions.find(q => q.id === 'w').ex[0].sets[0]; const el = document.getElementById('h-w'); return { tab: L.ui.tab, open: !!el && !!el.querySelector('.hcb'), at: el && el.getBoundingClientRect().top, r: x.r, zz: x.zz, pt: x.pt, draft: !!L.state.draft }; });
    ok(!r.draft && r.r === 9 && r.tab === 'history' && r.open && r.at >= 0 && r.at < 700, 'an edit saved comes back to its card, open and in view', r);
    ok(r.zz === 7 && r.pt === 1, "and keeps what it doesn't know on a set, and its partials", r);
    await click('#h-w [data-act="histEdit"]'); await click('#view [data-act="discard"]');
    ok(await ev(() => window.__ironlog.ui.tab === 'history' && !!document.querySelector('#h-w .hcb') && !window.__ironlog.state.draft), 'an edit left with nothing changed comes back too');
    // Opened from elsewhere, a workout past the first page is reached.
    await seed(Array.from({ length: 60 }, (_, i) => work('w' + i, i, 'Push', [bench(100)])));
    await ev(() => { const L = window.__ironlog; L.ui.histQ = 'zzz'; L.ui.tab = 'today'; L.render(); L.ACT ? L.ACT.wkOpen({ dataset: { id: 'w50' } }) : 0; }); await wait(300);
    ok(await ev(() => !!document.querySelector('#h-w50 .hcb')), 'one opened from another screen is reached, whatever was searched before');
  },
  async 5() { // deleting and Recently Deleted
    await seed(LOG(), CARDIO());
    const n = () => ev(() => { const s = window.__ironlog.state; return [s.sessions.length, s.cardio.length, s.trash.length].join(); });
    await click('#h-e .hch'); await click('#h-e [data-act="histDel"]');
    ok(await n() === '5,2,0' && /Recently Deleted for 30 days/.test((await text('#modal'))[0]), 'Delete asks first, and says where it goes', await text('#modal'));
    await click('#modal [data-act="mOk"]');
    ok(await n() === '4,2,1' && await ev(() => /Undo/.test(document.getElementById('toast').innerText)), 'deleted, with Undo', await n());
    await click('#h-k1 .hch'); await click('#h-k1 [data-act="cardioDel"]'); await click('#modal [data-act="mOk"]');
    ok(await n() === '4,1,2', 'cardio deleted the same way', await n());
    await click('[data-act="trashOpen"]');
    ok((await text('#modal .nav')).length === 2 && /Run/.test((await text('#modal'))[0]) && /Push/.test((await text('#modal'))[0]), 'both are in Recently Deleted', await text('#modal .nav'));
    await click('#modal [data-act="restore"][data-k="session"]');
    ok(await n() === '5,1,1' && await ev(() => window.__ironlog.ui.modal && window.__ironlog.ui.modal.kind === 'trash'), 'a restored workout is back, and the sheet stays', await n());
    await click('#modal [data-act="trashDel"]');
    ok(await n() === '5,1,0' && /Nothing here/.test((await text('#modal'))[0]), 'one deleted for good', await n());
    await click('#modal [data-act="mClose"]');
    ok(await ev(() => !document.querySelector('[data-act="trashOpen"]')), 'its row goes with nothing in it');
    await click('#h-c .hch'); await click('#h-c [data-act="histDel"]'); await click('#modal [data-act="mOk"]'); await click('[data-act="trashOpen"]');
    await click('[data-act="trashEmpty"]'); await click('#modal [data-act="mOk"]');
    ok(await n() === '4,1,0' && await ev(() => window.__ironlog.ui.modal && window.__ironlog.ui.modal.kind === 'trash'), 'all deleted for good after a question, and back on the sheet', [await n(), await ev(() => window.__ironlog.ui.modal && window.__ironlog.ui.modal.kind)]);
  },
  async 6() { // small phones, and what the page weighs
    for (const [w, h] of [[320, 568], [375, 667]]) {
      await P.page.setViewportSize({ width: w, height: h });
      await seed([work('w', 2, 'Upper Body Hypertrophy Emphasis', [['inclineDbPress', [set(185, 8), set(185, 8), set(185, 8), set(185, 8), set(185, 8), set(185, 7)]]]), ...LOG()], CARDIO());
      await click('#h-w .hch');
      const bad = await ev(() => ({ wide: document.documentElement.scrollWidth > innerWidth, small: [...document.querySelectorAll('#view button,#view input')].filter(e => { const r = e.getBoundingClientRect(); return r.width && r.height < 43.5 && getComputedStyle(e, '::before').position !== 'absolute' && !e.classList.contains('linkbtn'); }).map(e => e.innerText) }));
      ok(!bad.wide && !bad.small.length, `at ${w} x ${h}: nothing runs off, and every button is a thumb wide`, bad);
    }
    await P.page.setViewportSize({ width: 390, height: 844 });
    await seed(Array.from({ length: 900 }, (_, i) => work('w' + i, i, ['Push', 'Pull', 'Legs'][i % 3], [bench(100 + i % 40), row(90), rdl(150)])));
    const ms = await ev(async () => { const f = document.querySelector('[data-hq]'); let worst = 0; for (const t of ['b', 'be', 'ben', 'benc', 'bench']) { const a = performance.now(); f.value = t; f.dispatchEvent(new Event('input', { bubbles: true })); worst = Math.max(worst, performance.now() - a); } return worst; });
    ok(ms < 400, '900 workouts searched as fast as it is typed', ms);
  }
};
(async () => {
  P = await open(FILE, { w: 390, h: 844, touch: true, clock: TODAY + 'T10:00:00' });
  P.page.setDefaultTimeout(4000);
  for (const k of Object.keys(sections)) if (!ONLY.length || ONLY.includes(k)) { console.log('-- ' + k); try { await sections[k](); } catch (e) { ok(false, `section ${k} ran to its end`, e.message.split('\n').slice(0, 5).join(' ')); } }
  ok(!P.errors.length, 'no error on the page', P.errors.slice(0, 4));
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL', e.message.slice(0, 900)); process.exit(1); });
