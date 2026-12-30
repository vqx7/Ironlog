// Do the screens agree with each other? (r46, after the r45 quality check.)
//
// Every other suite checks that behaviour does not change. None of them asked
// whether two places showing the same quantity show the same number, so three
// different PR counts, two meanings of a week's sessions, and a rest week with
// a plan target all shipped and survived from r38 to r45 with every suite
// green. This suite asks only that question, on whatever the log happens to be,
// so the next number that drifts apart is caught by a machine and not by a
// reader. It states no new rules: it compares the app to itself.
const { open } = require('./h');
const fails = []; const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 400) : ''); } else console.log('ok  ', m); };
const FILE = process.argv[2] || 'index.html';

// Everything the screens say, read the way a lifter reads it.
const readAll = () => {
  const L = window.__ironlog; const out = {};
  const num = s => { const m = /(-?\d+(?:\.\d+)?)/.exec(s || ''); return m ? +m[1] : null; };
  L.ui.tab = 'today'; L.render();
  document.querySelectorAll('#view details').forEach(d => { d.open = true; });
  L.render(); document.querySelectorAll('#view details').forEach(d => { d.open = true; });
  const ring = document.querySelector('.hero .ring');
  out.ring = ring ? { label: ring.getAttribute('aria-label'), value: ring.querySelector('.rv').textContent.replace(/\s+/g, '') } : null;
  out.weekSub = (document.querySelector('[data-mkey="week"] .sec-s') || {}).textContent || '';
  out.wkSets = (document.getElementById('wkSets') || {}).textContent || '';
  const prTile = [...document.querySelectorAll('.tile')].find(t => /PR/.test(t.textContent));
  out.todayPR = prTile ? { n: num(prTile.querySelector('.tv').textContent), label: prTile.querySelector('.tl').textContent } : null;
  const stTile = [...document.querySelectorAll('.tile')].find(t => /streak/i.test(t.textContent));
  out.todayStreak = stTile ? num(stTile.querySelector('.tv').textContent) : null;
  L.ui.tab = 'dash'; L.render();
  document.querySelectorAll('#view details').forEach(d => { d.open = true; });
  L.render(); document.querySelectorAll('#view details').forEach(d => { d.open = true; });
  /* Stats says these three in 3.0 where 2.90's three tiles did: the lifts with a PR in Progress' last row ("PRs on 13
     lifts" over "Last 4 weeks"), this week's workouts and the streak in Consistency's own line ("2 of 6 this week ·
     5-week streak"). Each is read as the tile was: its number, then its words. */
  const flat1 = e => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
  const prRow = document.querySelector('#view .prog .nav[data-sec="records"]'), consSub = flat1(document.querySelector('[data-mkey="consistency"] .sec-s'));
  const prN = /^PRs on (\d+) lifts?$/.exec(prRow ? flat1(prRow.querySelector('.a > b')) : ''), wkN = /(?:^| )(\d+) of (?:about )?(\d+) this week/.exec(consSub), skN = /(\d+)-week streak/.exec(consSub);
  out.tiles = [...(prN ? [{ k: 'pr', v: prN[1], l: flat1(prRow.querySelector('.a > span')) }] : []), ...(wkN ? [{ k: 'week', v: wkN[1] + '/' + wkN[2], l: 'this week' }] : []), ...(skN ? [{ k: 'streak', v: skN[1], l: 'streak' }] : [])];
  out.consSub = consSub;
  out.recHead = flat1(document.querySelector('#sec-records .sec-b > p'));
  out.volSub = (document.querySelector('[data-mkey="volume"] .sec-s') || {}).textContent || '';
  // Consistency's rows (3.0): "Streak" beside "5 weeks, your best", and "Planned workouts, 4 weeks" beside "24 of 24".
  const kv = name => { const e = [...document.querySelectorAll('[data-mkey="consistency"] .kv')].find(k => flat1(k.querySelector('span')).startsWith(name)); return e ? flat1(e.querySelector('b')) : ''; };
  out.consStreak = (/^(\d+) weeks?/.exec(kv('Streak')) || ['', ''])[1];
  out.adhLine = (() => { const e = [...document.querySelectorAll('[data-mkey="consistency"] .kv')].find(k => /^Planned workouts/.test(flat1(k.querySelector('span')))); return e ? flat1(e.querySelector('span')) + ': ' + flat1(e.querySelector('b')) : ''; })();
  out.dashText = document.getElementById('view').textContent.replace(/\s+/g, ' ');
  out.w = (() => { const w = L.weekStats(); return { planDays: w.planDays, doneDays: w.doneDays, got: w.got, tgt: w.tgt, rest: !!w.rest }; })();
  out.r4 = (() => {
    if (L.recent4w) { const r = L.recent4w(); return { sess: r.sess, prs: r.prs.length, lifts: new Set(r.prs.map(p => p.exId)).size, back: r.back }; }
    const d28 = L.addDays(L.today(), -27), d56 = L.addDays(L.today(), -55); const ss = L.sortedSessions();
    return { sess: ss.filter(x => x.date >= d28).length, prs: L.IDX().prs.filter(p => p.big && p.date >= d28).length, back: ss.length > 0 && ss[0].date <= d56 };
  })();
  out.streak = L.weekStreak();
  return out;
};

// Each lift the app says shows no gain, as its own card and its workout say it (2.90: never listed on Stats), with the date
// of its last session, and each PR Records lists (a lift's latest of the last 4 weeks, or the latest ever) with its date,
// the shown dates read back to days.
const noGainsAndPRs = () => {
  const L = window.__ironlog;
  L.ui.tab = 'dash'; L.render(); document.querySelectorAll('#view details').forEach(d => { d.open = true; });
  L.render(); document.querySelectorAll('#view details').forEach(d => { d.open = true; });
  const iso = {}; for (let k = 0; k < 800; k++) { const d = L.addDays(L.today(), -k); if (!(L.fmtDate(d) in iso)) iso[L.fmtDate(d)] = d; }
  const flat = Object.entries(L.IDX().exStats).filter(([, st]) => st.trend.word === 'flat').map(([id, st]) => ({ name: L.EX(id).name, last: st.last.date }));
  // Records' rows (3.0): the lift, then "Weight PR · Oct 13" under it.
  const prs = [...document.querySelectorAll('#sec-records .sec-b > .nav[data-act="liftOpen"]')].map(r => ({ name: r.querySelector('.a > b').textContent.trim(), date: iso[r.querySelector('.a > span').textContent.split(' · ').pop().trim()] }));
  return { flat, prs };
};
// A lift said to show no gain with a PR in Records dated after its last session.
const clashes = r => r.flat.filter(st => r.prs.some(p => p.name === st.name && p.date > st.last));

/* The heaviest set of lifts as a workout says it, in the strip over a lift's sets (3.0): a workout of those lifts, each opened
   in turn, then thrown away. Hands back the reader of one: "Heaviest, Nov 2: 185×8". */
const HEAVIEST = `window.__heaviest = ids => {
  const L = window.__ironlog; L.ui.tab = 'today'; L.render(); L.ACT.startSession({ dataset: { day: '0' } });
  const d = L.state.draft, b0 = d.ex[0];
  d.ex = ids.map((exId, i) => { const b = JSON.parse(JSON.stringify(b0)); b.exId = exId; delete b.vr; b.uid = 'hv' + i; b.sets.forEach((x, k) => { if (x.rid) x.rid = 'hv' + i + '_' + k; }); return b; });
  L.render(); const said = {};
  ids.forEach((id, i) => {
    if (!document.getElementById('strip-' + i)) L.ACT.bOpen({ dataset: { b: String(i) } });
    const c = [...document.querySelectorAll('#strip-' + i + ' .l')].find(x => /^Heaviest/.test(x.textContent));
    said[id] = c ? (c.textContent + ': ' + c.parentElement.querySelector('.v').textContent).replace(/\\s+/g, ' ').trim() : '';
  });
  L.state.draft = null; L.ui.tab = 'today'; L.render(); return id => said[id];
};`;

(async () => {
  const { engine } = require('./h');
  const browser = await engine.launch();

  // ---- An ordinary log.
  {
    const P = await open(FILE, { browser, clock: '2026-10-14T10:00:00' });
    const s = await P.page.evaluate(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.makeDemo(); L.state.settings.hidden = []; L.saveNow(); return true; });
    const r = await P.page.evaluate(readAll);

    // 1. One quantity, one number: the lifts with a PR in the last 4 weeks, a lift counted once however many it set (2.90, NEW-317).
    const prKpi = r.tiles.find(k => k.k === 'pr');
    const recN = /^(\d+) lifts? with a PR in the last 4 weeks\.$/.exec(r.recHead);
    ok(r.todayPR && prKpi && r.todayPR.n === +prKpi.v && r.todayPR.n === r.r4.lifts && recN && +recN[1] === r.r4.lifts && r.r4.lifts < r.r4.prs,
      'the lifts with a PR on Today, in Stats\' Progress and over Records\' list are one number over the same weeks, fewer than the PRs set', { today: r.todayPR, stats: prKpi, records: r.recHead, r4: r.r4 });
    ok(r.todayPR && /in 4\s?weeks$/.test(r.todayPR.label) && /^Last 4 weeks$/.test(prKpi.l) && /in the last 4 weeks\.$/.test(r.recHead),
      'and all three say the same window', { today: r.todayPR && r.todayPR.label, stats: prKpi && prKpi.l, records: r.recHead });

    // 1b. History's "N PRs" on each workout (2.33, "N PRs smashed"): over the same 4 weeks they add up to the PRs those weeks hold.
    // History's title counts the workouts logged, as Stats' did until 3.0.
    const histPR = await P.page.evaluate(async () => {
      const L = window.__ironlog; L.ui.tab = 'history'; L.ui.histLimit = 1000; L.render(); await new Promise(r => setTimeout(r, 200));
      const from = L.addDays(L.today(), -27);
      let n = 0, rows = 0;
      for (const it of document.querySelectorAll('#view .hc')) {
        const id = it.querySelector('[data-act="histToggle"]').dataset.id, s = L.state.sessions.find(x => x.id === id); rows++;
        const t = it.querySelector('.prb'), m = t && /^(\d+) PRs? smashed$/.exec(t.getAttribute('aria-label') || '');
        if (s && s.date >= from && m) n += +m[1];
      }
      const head = (document.querySelector('#view .ph .meta') || {}).textContent || '';
      L.ui.tab = 'today'; L.render();
      return { n, rows, head };
    });
    ok(histPR.rows > 0 && histPR.n === r.r4.prs, 'the PRs History says on each session in the last 4 weeks add up to the PRs those weeks hold', { history: histPR, r4: r.r4.prs });

    // 2. The workouts Stats' title counts are the sessions logged; this week's are the ring's two numbers.
    ok(new RegExp('^' + (await P.page.evaluate(() => window.__ironlog.state.sessions.length)) + ' workouts since').test(histPR.head), 'the workouts History\'s title counts are the sessions logged', histPR.head);
    const wkKpi = r.tiles.find(k => k.k === 'week');
    ok(wkKpi && wkKpi.v === r.w.doneDays + '/' + r.w.planDays && (!r.ring || r.ring.value === wkKpi.v), 'Stats\' workouts this week are the ring\'s two numbers', { tile: wkKpi, ring: r.ring, w: r.w });
    const skKpi = r.tiles.find(k => k.k === 'streak');
    ok(skKpi && +skKpi.v === r.streak.weeks && (r.todayStreak == null || r.todayStreak === r.streak.weeks), 'the streak in Consistency\'s line on Stats is the streak Today and Consistency show', { tile: skKpi, today: r.todayStreak, streak: r.streak });

    // 3. The ring and This week are the same two numbers.
    ok(r.ring && new RegExp('^' + r.w.doneDays + ' of (about )?' + r.w.planDays + ' workouts this week').test(r.ring.label)
       && r.ring.value === r.w.doneDays + '/' + r.w.planDays,
      'the ring on Today counts what This week counts', { ring: r.ring, w: r.w });
    // This Week's own line says what is still to come in 3.0 (tests/said.js), no count: the ring and Consistency's line are the count's two places.

    // 4. Muscles on target, said on the map and over Stats' Muscles: one count (display.ts onTarget).
    const mapSub = await P.page.evaluate(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.ui.mapSrc = 'avg'; L.render(); const t = (document.querySelector('[data-mkey="map"] .sec-s') || {}).textContent || ''; L.ui.tab = 'dash'; L.render(); return t; });
    const volT = /(\d+) of (\d+) on target/.exec(r.volSub), mapT = /(\d+) of (\d+) on target/.exec(mapSub);
    ok(volT && mapT && volT[0] === mapT[0], 'the muscles on target over Stats\' Muscles are the map\'s count', { stats: r.volSub, map: mapSub });

    // 5. The streak on Today is the streak Consistency reports.
    ok(r.todayStreak != null && r.consStreak === String(r.todayStreak),
      'the streak on Today is the streak Consistency shows', { today: r.todayStreak, cons: r.consStreak });


    // 6. Nothing claims a number the log cannot support.
    ok(!/in the 4 weeks before/.test(r.dashText) || r.r4.back,
      'a comparison with the 4 weeks before appears only when the log covers them', { back: r.r4.back });
    // 7. A lift is not said to show no gain beside a newer PR of its own (r53, the fifth review).
    const sp = await P.page.evaluate(noGainsAndPRs);
    ok(sp.prs.length > 0 && sp.flat.every(x => x.last) && sp.prs.every(x => x.date) && clashes(sp).length === 0, 'no lift said to show no gain has a PR in Records after its last session', sp);
    ok(!P.errors.length, 'no page errors (ordinary log)', P.errors);
    await P.ctx.close();
  }

  // ---- The reason beside a target is the engine's own, so the two cannot drift (r47).
  {
    const P = await open(FILE, { browser, clock: '2026-10-15T10:00:00' });
    const r = await P.page.evaluate(() => { const L = window.__ironlog;
      L.state.settings.onboarded = true; L.makeDemo(); L.saveNow(); L.render();
      document.querySelector('[data-act="startSession"]').click(); L.render();
      // 3.0: the reason is behind the i of the strip's first cell, the target; a lift after the first is opened to see its strip.
      return L.state.draft.ex.map((b, i) => { L.ACT.bOpen({ dataset: { b: String(i) } }); L.render(); const tip = document.querySelector(`#strip-${i} > div .tipi`);
        return { target: !!b.target, shown: tip && tip.getAttribute('data-tip'), why: L.whyTarget ? L.whyTarget(b) : null, hint: b.hint || '' }; });
    });
    const withT = r.filter(x => x.target);
    ok(withT.length > 0 && withT.every(x => x.shown && x.shown === x.why),
      "every target on the session screen carries the engine's own reason, word for word", withT.filter(x => x.shown !== x.why).slice(0, 2));
    ok(withT.every(x => x.hint.includes(x.why)), 'and that reason is part of the sentence the engine wrote, never a retelling', withT.filter(x => !x.hint.includes(x.why)).slice(0, 2));
    ok(!P.errors.length, 'no page errors (reason beside target)', P.errors);
    await P.ctx.close();
  }

  // ---- A rest week: no screen asks for work, and none shows a target for it.
  {
    const P = await open(FILE, { browser, clock: '2026-10-14T10:00:00' });
    await P.page.evaluate(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.makeDemo(); L.state.settings.hidden = [];
      L.state.breaks = L.withSpan(L.state.breaks || [], { k: 'rest', from: L.weekStart(L.today()), to: L.addDays(L.weekStart(L.today()), 6) }); L.saveNow(); L.invalidate(); });
    const r = await P.page.evaluate(readAll);
    ok(!r.ring, 'a rest week shows no week ring', r.ring);
    ok(/^Rest week/.test(r.weekSub), 'This week says Rest week', r.weekSub);
    ok(!/of \d+ planned/.test(r.wkSets) && !/\d+ hard sets planned/.test(r.wkSets),
      'and nothing under it states a planned target for a week with no plan', r.wkSets);
    ok(!P.errors.length, 'no page errors (rest week)', P.errors);
    await P.ctx.close();
  }

  // ---- Breaks set with Take a Break (2.83, NEW-283): this week two of its training days rested and one workout skipped,
  // a rest week three weeks back, a deload last week. The ring, This week, the week bar's planned days, the streak on
  // Today and Consistency, and adherence are each one count.
  {
    const P = await open(FILE, { browser, clock: '2026-10-14T10:00:00' });
    await P.page.evaluate(() => { const L = window.__ironlog; L.state.settings.onboarded = true; L.makeDemo(); L.state.settings.hidden = [];
      const R = L.state.routines.find(r => r.id === L.state.activeRoutineId); R.schedule = 'weekly';
      const ws = L.weekStart(L.today()); const train = R.days.map((d, i) => [d, i]).filter(([d]) => !d.rest && d.items.length);
      const [a, b, c] = train.slice(-3);
      L.state.breaks = [{ k: 'rest', from: L.addDays(ws, -21), to: L.addDays(ws, -15) }, { k: 'deload', from: L.addDays(ws, -7), to: L.addDays(ws, -1) },
        { k: 'rest', from: L.addDays(ws, a[1]), to: L.addDays(ws, a[1]) }, { k: 'rest', from: L.addDays(ws, b[1]), to: L.addDays(ws, b[1]) }, { k: 'skip', on: L.addDays(ws, c[1]), r: R.id, day: c[0].id, t: Date.now() }];
      L.state = L.normalize(L.state); L.saveNow(); L.invalidate(); });
    const r = await P.page.evaluate(readAll);
    const bar = await P.page.evaluate(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); const R = L.activeRoutine(); return { slots: L.weekSlots(R).length, plain: R.days.filter(d => !d.rest && d.items.length).length }; });
    ok(r.w.planDays === bar.slots && bar.slots === bar.plain - 3, 'this week asks its planned days less two rest days and a skip, and the week bar plans that many', { w: r.w, bar });
    ok(!r.ring || (new RegExp('^' + r.w.doneDays + ' of (about )?' + r.w.planDays + ' workouts this week').test(r.ring.label) && r.ring.value === r.w.doneDays + '/' + r.w.planDays),
      'the ring on Today counts what This week counts, with the breaks taken off', { ring: r.ring, w: r.w });
    ok(r.todayStreak == null || r.consStreak === String(r.todayStreak), 'the streak on Today is the streak Consistency shows', { today: r.todayStreak, cons: r.consStreak });
    ok(r.consStreak === String(r.streak.weeks), 'and both are the streak the week rule counts', { streak: r.streak, cons: r.consStreak });
    const line = /^Planned workouts, (\d+) weeks?: (\d+) of (\d+)$/.exec(r.adhLine);
    ok(line && +line[1] === 3, 'adherence reads the 3 full weeks of the last 4 that asked anything', { line: r.adhLine });
    ok(!P.errors.length, 'no page errors (breaks)', P.errors);
    await P.ctx.close();
  }

  // ---- A PR on an odd day, and "No gain" (r53, the fifth review: a PR is a PR whenever it happens, V 2026-10-18). Bench press, back squat
  // and Romanian deadlift at 100 x 8 for four sets every Thursday for ten weeks, all three flat; then a Lighter day with the bench at 105 x 8,
  // one set, and a session where the squat stopped after one set of 105 x 8 (trimmed): each a weight PR.
  {
    const P = await open(FILE, { browser, clock: '2026-10-14T10:00:00' });
    await P.page.evaluate(() => { const L = window.__ironlog; const s = L.state; s.settings.onboarded = true; s.settings.hidden = []; s.injuries = []; s.draft = null;
      const set = w => ({ w, r: 8, rir: 1, done: true });
      const ses = (id, date, ex, light) => ({ id, date, dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', free: true, light: !!light, notes: '', ex });
      s.sessions = [9, 8, 7, 6, 5, 4, 3, 2, 1, 0].map(k => L.addDays('2026-10-08', -7 * k)).map((d, i) => ses('f' + i, d, ['bench', 'backSquat', 'rdl'].map(exId => ({ exId, rr: [6, 10], sets: [set(100), set(100), set(100), set(100)] }))));
      s.sessions.push(ses('l', '2026-10-10', [{ exId: 'bench', rr: [6, 10], sets: [set(105)] }], true));
      s.sessions.push(ses('t', '2026-10-11', [{ exId: 'backSquat', rr: [6, 10], cut: true, sets: [set(105)] }]));
      L.state = L.normalize(s); L.invalidate(); L.saveNow(); });
    const sp = await P.page.evaluate(noGainsAndPRs);
    ok(sp.flat.length === 1 && sp.prs.length >= 2 && clashes(sp).length === 0, 'a weight PR on a Lighter Day and one on a trimmed session are in Records, and neither lift is said to show no gain beside it (the deadlift, flat, is)', sp);
    ok(!P.errors.length, 'no page errors (a PR on an odd day)', P.errors);
    await P.ctx.close();
  }

  // ---- A lighter week, wherever it is named (r54, from the audit V asked for: Stats, the weekly averages and the coach each read lighter
  // weeks their own way, so one week could be lighter on one screen and not on the next). Three logs of bench press, back squat and Romanian
  // deadlift: all three going down with a week nothing was trained two weeks ago; four full days a week, all three holding, with the last
  // Thursday and Friday a deload at 90 for one set; and those same weeks with no deload, where one is offered (2.97: never due).
  {
    const lighterScreens = () => { const L = window.__ironlog;
      L.ui.tab = 'today'; L.render();
      // The offer is Today's one message in 3.0: "A deload?", then the full weeks without one.
      const ban = ((document.querySelector('#view #notice.k-deload') || {}).textContent || '').replace(/\s+/g, ' ').trim();
      L.ui.tab = 'dash'; L.render(); document.querySelectorAll('#view details').forEach(d => { d.open = true; });
      L.render(); document.querySelectorAll('#view details').forEach(d => { d.open = true; });
      // The last lighter week as the coach reads it, and how many main lifts are down at once.
      const lwk = L.lastLighterWeek(), o = L.lighterOffer();
      const down = Object.values(L.IDX().exStats).filter(x => x.trend.word === 'down').length;
      const change = (document.getElementById('dashSummary') || {}).textContent || '';
      // The weeks the muscles' averages read, as the line over their bars says them (since 2.94 in its i, item 170 b).
      const ap = document.getElementById('avgLine'), ai = ap && ap.querySelector('.tipi');
      const radar = ap ? `${ap.textContent} ${ai ? ai.dataset.tip : ''}`.replace(/\s+/g, ' ') : '';
      return { lw: lwk && lwk.weeks != null ? { weeks: lwk.weeks, kind: lwk.kind === 'rest' || lwk.kind === 'off' ? lwk.kind : '' } : null, down, offer: o && o.k, n: o && o.n, ban, change, radar };
    };
    const mid = dl => ['2026-08-24', '2026-08-31', '2026-09-07', '2026-09-14', '2026-09-21', '2026-09-28', '2026-10-05'].flatMap(mon => [0, 1, 3, 4].map(k => {
      const d = new Date(Date.parse(mon + 'T12:00:00Z') + k * 864e5).toISOString().slice(0, 10), on = dl && mon === '2026-10-05' && k >= 3; return [d, on ? 1 : 2, on ? 90 : 100, on ? 'deload' : '']; }));
    const logs = {
      off: ['2026-08-06', '2026-08-13', '2026-08-20', '2026-08-27', '2026-09-03', '2026-09-10', '2026-09-17', '2026-09-24', '2026-10-08'].map((d, i) => [d, 2, 110 - 2 * i, '']),
      mid: mid(true),
      none: mid(false)
    };
    for (const [name, rows] of Object.entries(logs)) {
      const P = await open(FILE, { browser, clock: '2026-10-15T10:00:00' });
      await P.page.evaluate(rows => { const L = window.__ironlog; const s = L.state; s.settings.onboarded = true; s.settings.hidden = []; s.injuries = []; s.draft = null; s.deloadWeek = null;
        // A routine of four days, so four workouts are its full week.
        const R4 = L.routineFromTemplate('ul4'); s.routines = [R4]; s.activeRoutineId = R4.id;
        s.sessions = rows.map(([date, n, w, tag], i) => ({ id: 'q' + i, date, dayIdx: 0, dayId: null, dayName: tag ? 'Session (deload)' : 'Session', routineId: '', free: true, deload: tag === 'deload', notes: '',
          ex: ['bench', 'backSquat', 'rdl'].map(exId => ({ exId, rr: [6, 10], sets: Array.from({ length: n }, () => ({ w, r: 8, rir: tag ? 3 : 1, done: true })) })) }));
        L.state = L.normalize(s); L.invalidate(); L.saveNow(); }, rows);
      const r = await P.page.evaluate(lighterScreens);
      // 3.0's words for the two offers: the coach's "A deload is an option." and Today's "A deload?".
      const asks = /deload is an option/i.test(r.change) || /A deload\?/.test(r.ban);
      if (name === 'none') ok(r.offer === 'weeks' && r.n === 7 && /7 full weeks without one/.test(r.ban) && !r.lw, 'none: seven full weeks and no lift up: Today offers a lighter week, and none is named as the last', r);
      else {
        ok(r.lw && r.lw.weeks <= 4 && (name !== 'off' || (r.lw.kind === 'off' && r.down === 3)), `${name}: the coach reads the lighter week, or the week off, of the last 4 weeks`, r);
        ok(r.offer === null && !asks, `${name}: no lighter week is offered beside one in the last 4 weeks, ${name === 'off' ? 'with three main lifts down at once' : 'after six full weeks'}`, r);
      }
      ok(!(r.lw && !r.lw.kind && r.lw.weeks <= 4) || /a deload week left out/.test(r.radar), `${name}: a lighter week inside the muscles' 4 weeks is one their average says it left out`, r);
      ok(!P.errors.length, `no page errors (lighter week, ${name})`, P.errors);
      await P.ctx.close();
    }
  }

  // ---- A lift on a break, wherever "No gain" is said (r64, the r63 audit's P-S2-2: a pull-up last done 39 days ago was Stuck on Stats and
  // "has stalled" in the coach). Pull-ups flat at BW x 8 x 3 for ten weeks, then the bench trained; in one log the pull-ups end 39 days
  // before today (a break), in the other 21 days. The lift's word, its card on Stats and the coach name the same lifts.
  for (const [name, shift, still] of [['on a break', 0, false], ['21 days ago', 18, true]]) {
    const P = await open(FILE, { browser, clock: '2026-10-26T10:00:00' });
    const r = await P.page.evaluate(shift => { const L = window.__ironlog; const s = L.state; s.settings.onboarded = true; s.settings.hidden = []; s.injuries = []; s.draft = null; s.deloadWeek = null;
      const plus = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
      const ses = (id, date, exId, w) => ({ id, date, dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', free: true, notes: '', ex: [{ exId, rr: [6, 10], sets: [0, 1, 2].map(() => ({ w, r: 8, rir: 1, done: true })) }] });
      s.sessions = [...[-3, -2, -1, 0, 1, 2, 3, 4, 5, 6].map((i, k) => ses('p' + k, plus('2026-08-06', 7 * i + shift), 'pullup', 0)), ...[0, 1, 2, 3].map(i => ses('q' + i, plus('2026-10-05', 5 * i), 'bench', 60 + 2.5 * i))];
      s.bodyweights = [{ id: 'w1', date: '2026-07-01', kg: 80 }];
      L.state = L.normalize(s); L.invalidate(); L.saveNow();
      return { word: L.IDX().exStats.pullup.trend.word, coach: L.coach().text };
    }, shift);
    // Its own card says it as the coach reads it: the lift's headline says "No gain" exactly when its word is that.
    // From 3.0 the card is the lift's own page: how its trend was read, then what comes next.
    const card = await P.page.evaluate(() => window.__t.lift('pullup').said);
    ok((r.word === 'flat') === still && /No gain in 9 weeks/.test(card.split('Best estimate')[0]) === still, `${name}: the pull-up is ${still ? '' : 'not '}said to show no gain on its card, as its word is`, { ...r, card: card.slice(0, 200) });
    ok(/no gain/.test(r.coach) === (still && /^Pull-Up: no gain in 9 weeks/.test(r.coach)), `${name}: the coach says it of no lift Stats doesn't`, r);
    ok(!P.errors.length, `no page errors (a lift ${name})`, P.errors);
    await P.ctx.close();
  }

  // ---- Two sessions in a day: every screen counts a week the same way.
  {
    const P = await open(FILE, { browser, clock: '2026-10-14T10:00:00' });
    const r = await P.page.evaluate(() => { const L = window.__ironlog; const s = L.state; s.settings.onboarded = true; s.settings.hidden = [];
      const R = L.activeRoutine(); const days = R.days.filter(d => !d.rest); const per = L.plannedPerWeek(R);
      const mk = (id, date, t) => ({ id, date, t, dayIdx: R.days.indexOf(days[0]), dayId: days[0].id, dayName: days[0].name, routineId: R.id, notes: '', ex: [{ exId: 'bench', sets: [{ w: 60, r: 8, rir: 1, done: true }] }] });
      s.sessions = []; let n = 0;
      // Each of the last 5 weeks hits the plan, with one of them as a second session on a day already trained.
      for (let k = 1; k <= 5; k++) { const ws = L.addDays(L.weekStart(L.today()), -7 * k);
        for (let d = 0; d < per - 1; d++) s.sessions.push(mk('a' + n++, L.addDays(ws, d)));
        s.sessions.push(mk('a' + n++, L.addDays(ws, 0), '18:00')); }
      L.state = L.normalize(s); L.invalidate(); L.saveNow();
      const out = {}; L.ui.tab = 'dash'; L.render(); document.querySelectorAll('#view details').forEach(d => { d.open = true; }); L.render(); document.querySelectorAll('#view details').forEach(d => { d.open = true; });
      // Consistency's row (3.0): "Planned workouts, 4 weeks" beside "24 of 24".
      out.adh = (() => { const t = e => (e ? e.textContent.replace(/\s+/g, ' ').trim() : ''), k = [...document.querySelectorAll('[data-mkey="consistency"] .kv')].find(k => /^Planned workouts/.test(t(k.querySelector('span')))); return k ? t(k.querySelector('span')) + ': ' + t(k.querySelector('b')) : ''; })();
      out.streak = L.weekStreak().weeks; out.per = per;
      return out; });
    const seen = /: (\d+) of (\d+)/.exec(r.adh);
    ok(seen && seen[1] === seen[2] && +seen[1] > 0,
      'a week that counts for the streak counts in full for adherence, a two-a-day included', { adh: r.adh, streak: r.streak });
    ok(!P.errors.length, 'no page errors (two-a-day)', P.errors);
    await P.ctx.close();
  }

  // ---- Hard sets this week against the rule written out (r47). Volume and
  // This week both read weekStats(), so comparing them cannot catch a change in
  // weekStats itself; since r47 it reads IDX's weekHard instead of walking the
  // log. This states the old walk here, as an oracle, and holds the app to it on
  // random logs: warm-ups, drop sets, blank and high RIR, the same lift twice
  // in a session, a lighter block, with Count RIR 5 as Half a Set off and
  // on, and with RIR off.
  {
    const P = await open(FILE, { browser, clock: '2026-10-14T10:00:00' });
    const bad = await P.page.evaluate(() => { const L = window.__ironlog; const s0 = L.state; s0.settings.onboarded = true;
      let seed = 7; const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
      const ids = s0.exercises.slice(0, 12).map(e => e.id); const out = [], hist = []; let checked = 0;
      for (let t = 0; t < 40; t++) {
        const s = L.state; const ss = []; const n = 4 + Math.floor(rnd() * 10);
        for (let i = 0; i < n; i++) { const ex = []; const k = 1 + Math.floor(rnd() * 4);
          for (let j = 0; j < k; j++) { const id = ids[Math.floor(rnd() * ids.length)];
            ex.push({ exId: id, ...(rnd() < 0.15 ? { light: true } : {}), sets: Array.from({ length: 1 + Math.floor(rnd() * 5) }, () => ({ w: 20 + Math.floor(rnd() * 30) * 2.5, r: Math.floor(rnd() * 15), rir: rnd() < 0.2 ? null : Math.floor(rnd() * 6), done: true, ...(rnd() < 0.15 ? { warm: true } : rnd() < 0.15 ? { drop: true } : {}) })) }); }
          ss.push({ id: 'h' + t + '_' + i, date: L.addDays(L.today(), -Math.floor(rnd() * 12)), dayName: 'A', notes: '', ex }); }
        s.sessions = ss; s.settings.rirHalf = t % 3 === 1 ? true : undefined; s.settings.rirMode = t % 3 === 2 ? 'off' : undefined;
        L.state = L.normalize(s); L.invalidate();
        // The rule from its parts (r40's hardCredit): a hard set counts its credit
        // (a drop set half); with the setting on and RIR not off, any other working
        // set past RIR 4 counts half of that; nothing else counts.
        const half = !!L.state.settings.rirHalf && L.state.settings.rirMode !== 'off';
        const credit = (q, e, day) => { if (L.isHard(q, e, day)) return L.setCredit(q); const work = !q.warm && +q.r > 0; if (!half || !work) return 0; const v = L.rirEst(q, e, day); return v != null && v > 4 ? L.setCredit(q) * 0.5 : 0; };
        const cur = L.weekStart(L.today()); let want = 0;
        for (const x of L.state.sessions) if (x.date >= cur && x.date <= L.addDays(cur, 6)) for (const b of x.ex) { const e = L.EX(b.exId); for (const q of b.sets) want += credit(q, e, x.date); }
        const got = L.weekStats().got; checked++;
        if (Math.abs(got - want) > 1e-9) out.push({ t, got, want });
        // The week's count as This Week on Today says it ("12.5 of 88", or the count alone): the same count. (History said it
        // over each week until 3.0; it has a heading a month now.)
        L.ui.tab = 'today'; L.ui.wkView = 'week'; L.render();
        const r1 = v => String(Math.round(v * 10) / 10), line = (document.getElementById('wkSets') || {}).textContent || '';
        const said = /^[\d.]+ planned$/.test(line.trim()) ? '0' : (/^([\d.]+)(?: of [\d.]+)?$/.exec(line.trim()) || [])[1]; // None done yet: what is planned alone.
        if (said !== r1(got)) hist.push({ t, got, said, line });
      }
      L.ui.tab = 'today'; L.render();
      return { out, hist, checked }; });
    ok(bad.checked === 40 && bad.out.length === 0, 'This week\'s hard sets equal the rule written out, on 40 random logs with the half-set setting off and on and with RIR off', bad);
    ok(bad.checked === 40 && bad.hist && bad.hist.length === 0, "This Week's Weekly Sets on Today is that count, on the same 40 logs", bad.hist);
    ok(!P.errors.length, 'no page errors (hard sets)', P.errors);
    await P.ctx.close();
  }

  // ---- What each kind of set counts toward (2.97, item 24): the Guide's table against what happens. A lifter's last workout with
  // two more sets of a kind, against the same workout without them: which of the app's readings move.
  {
    const P = await open(FILE, { browser, clock: '2026-12-18T10:00:00' });
    const r = await P.page.evaluate(() => {
      const L = window.__ironlog, LB = 0.45359237, KIND = { Working: {}, Drop: { drop: true }, Missed: { miss: true }, 'Partials Alone': { pt: 5 }, 'Warm-up': { warm: true } };
      const read = last => {
        const s = L.normalize(null); Object.assign(s.settings, { onboarded: true, unit: 'lb' });
        const set = ([w, r, m = {}]) => ({ w: w * LB, r: m.miss || m.pt ? 0 : r, rir: null, u: 'lb', ...(m.pt ? { pt: m.pt } : {}), ...(m.drop ? { drop: true } : {}), ...(m.warm ? { warm: true } : {}) });
        const days = [[-51, 175], [-44, 175], [-37, 175], [-30, 185], [-23, 185], [-16, 185], [-9, 185]].map(([n, w]) => [n, [[w, 10], [w, 10], [w, 10]]]);
        days.push([-2, last]);
        s.sessions = days.map(([n, sets], i) => ({ id: 's' + i, date: L.addDays(L.today(), n), dayIdx: 0, dayId: 'D', dayName: 'A', routineId: 'R', notes: '', ex: [{ exId: 'bench', rr: [8, 12], ps: 3, sets: sets.map(set) }] }));
        L.state = L.normalize(s); L.invalidate();
        const I = L.IDX(), st = I.exStats.bench, g = L.suggest('bench', { sets: 3, repMin: 8, repMax: 12, rir: 1 }, {});
        return { sets: L.weekStats().got, weight: I.sessVol[I.sessVol.length - 1].vol, best: JSON.stringify(I.prs.filter(p => p.date === L.addDays(L.today(), -2)).map(p => [p.w, p.r])), trend: JSON.stringify(st.trend.line), target: JSON.stringify([g.w, g.goal || g.tgt]) };
      };
      // Two sets short of the plan at its weight move the week, the weight lifted and the target; two better ones, the PRs; one shorter, the line.
      const short = read([[205, 8]]), top = read([[185, 10]]), two = read([[185, 12], [185, 12]]), did = {};
      for (const k in KIND) {
        const a = read([[205, 8], [205, 5, KIND[k]], [205, 5, KIND[k]]]), b = read([[185, 10], [225, 10, KIND[k]], [225, 10, KIND[k]]]), c = read([[185, 12], [185, 12], [185, 8, KIND[k]]]);
        did[k] = [(a.sets - short.sets) / 2, a.weight !== short.weight, b.best !== top.best, c.trend !== two.trend, a.target !== short.target];
      }
      L.ui.modal = { kind: 'guide', open: 'log' }; L.render();
      const t = [...document.querySelectorAll('#modal table')].find(x => /Next target/i.test(x.innerText || x.textContent));
      const guide = t ? Object.fromEntries([...t.querySelectorAll('tr')].slice(1).map(tr => { const c = [...tr.children].map(x => x.textContent.trim()); return [c[0], c.slice(1)]; })) : null;
      return { did, guide };
    });
    const want = { Working: [1, true, true, true, true], Drop: [0.5, true, false, false, false], Missed: [0, false, false, false, true], 'Partials Alone': [1, false, false, false, false], 'Warm-up': [0, false, false, false, false] };
    ok(JSON.stringify(r.did) === JSON.stringify(want), 'a set counts toward a week\'s sets, the weight lifted, PRs, the trend and the next target by its kind, and nothing else', r.did);
    const yes = b => (b ? 'Yes' : '–'), said = Object.fromEntries(Object.entries(want).map(([k, [n, w, b, , g]]) => [k, [n === 0.5 ? 'Half' : n ? String(n) : '–', yes(w), yes(b), yes(g)]]));
    ok(JSON.stringify(r.guide) === JSON.stringify(said), "the Guide's table says the same", r.guide);
    ok(!P.errors.length, 'no page errors (what a set counts toward)', P.errors);
    await P.ctx.close();
  }

  // ---- A muscle against its target, wherever it is read (r54, from the review: the coach, Stats' summary, Muscles, Volume, the map and a
  // muscle's own headline each judged it themselves, so a muscle on plan could read below target in one and not another). On four logs:
  // Strength 5 x 5 on Monday, Wednesday and Friday followed set for set (every muscle on target), the same with half the bench sets left
  // out (chest below), the starter routine with its last set of every lift skipped (several below), and a rotation of six workouts done
  // three a week, set for set, whose four weeks hold some workouts once and others twice (muscles on plan).
  {
    const P = await open(FILE, { browser, clock: '2026-10-15T10:00:00', realStarter: true });
    for (const [name, kind] of [['in full', 'str5'], ['bench sets left out', 'str5cut'], ['sets skipped', 'starter'], ['a long rotation', 'six']]) {
      const r = await P.page.evaluate((kind) => {
        const L = window.__ironlog; const S = L.state; S.settings.onboarded = true; S.settings.hidden = [];
        // The starter by name: the logs before it made Strength 5 x 5 active (until r55 the starter's log was made on it too).
        let R = S.routines.find(x => x.name === 'Upper / lower, 4 days') || L.activeRoutine();
        if (kind !== 'starter') { R = S.routines.find(x => x.name === 'Strength, 5 x 5') || L.routineFromTemplate('str5'); if (!S.routines.includes(R)) S.routines.push(R); }
        if (kind === 'six') { const it = (exId, n) => ({ uid: 'x' + n, exId, sets: 5, repMin: 6, repMax: 10, rir: 2, rest: 120, ss: null });
          const lifts = [['bench', 'incBench'], ['latPulldown', 'cableRow'], ['backSquat', 'legPress'], ['ohp', 'dbLateral'], ['dbCurl', 'pressdown'], ['rdl', 'lyingCurl']].map(d => d.filter(id => S.exercises.some(e => e.id === id)));
          R = { id: 'R6', name: 'Six', schedule: 'cycle', days: lifts.flatMap((d, i) => [{ id: 'z' + i, name: 'Day ' + (i + 1), rest: false, items: d.map((id, k) => it(id, 10 * i + k)) }, { id: 'zr' + i, name: 'Rest', rest: true, items: [] }]) }; S.routines.push(R); }
        S.activeRoutineId = R.id;
        S.settings.bands = Object.fromEntries(Object.entries(L.BANDS).map(([m, b]) => [m, b.slice()]));
        const tr = R.days.map((d, i) => i).filter(i => !R.days[i].rest && R.days[i].items.length);
        const out = []; let k = 0;
        for (let t = Date.parse('2026-09-14T12:00:00Z'); ; t += 864e5) {
          const date = new Date(t).toISOString().slice(0, 10); if (date >= '2026-10-15') break;
          const wd = new Date(t).getUTCDay();
          let di;
          if (kind === 'starter') { di = (wd + 6) % 7; if (!tr.includes(di)) continue; } else { if (![1, 3, 5].includes(wd)) continue; di = tr[k % tr.length]; }
          const day = R.days[di];
          out.push({ id: 'h' + k, date, dayIdx: di, dayId: day.id, dayName: day.name, routineId: R.id, notes: '', ex: day.items.map(it => ({ exId: it.exId, rr: [+it.repMin, +it.repMax], sets: Array.from({ length: +it.sets - (kind === 'starter' && date >= '2026-09-21' ? 1 : kind === 'str5cut' && it.exId === 'bench' ? 3 : 0) }, () => ({ w: 40 + 2.5 * k, r: +it.repMin, rir: +it.rir, done: true })) })) });
          k++;
        }
        S.sessions = out; S.draft = null; L.state = L.normalize(S); L.invalidate(); L.saveNow();
        const txt = el => el ? el.textContent.replace(/\s+/g, ' ').trim() : '';
        const ML = Object.fromEntries(L.BANDS ? Object.keys(L.BANDS).map(m => [m, (window.__ironlog.ML || {})[m] || m]) : []);
        const a = L.actualAvg4(); const st = L.muscleStatus(a);
        const under = Object.keys(st).filter(m => st[m].st === 'under').map(m => ML[m]).sort();
        const plan = Object.keys(st).filter(m => st[m].st === 'plan').map(m => ML[m]).sort();
        const c = L.coach();
        L.ui.tab = 'dash'; L.ui.folds['dash:volume'] = true; L.render();
        // The one thing Stats says to do (3.0: Where to Focus, whose button opens the muscle): the muscle furthest under its target.
        const toDo = document.querySelector('#dashSummary [data-act="goDash"][data-m]'), act = toDo ? ML[toDo.dataset.m] : '';
        const rows = [...document.querySelectorAll('#sec-volume .mrow')];
        const rowsUnder = rows.filter(e => e.querySelector('.fill.under')).map(e => txt(e.querySelector(':scope > span'))).sort();
        const rowsPlan = rows.filter(e => e.querySelector('.fill.plan')).map(e => txt(e.querySelector(':scope > span'))).sort();
        const volSub = txt(document.querySelector('[data-mkey="volume"] .sec-s'));
        // A muscle's own page (3.0), opened from its row: how its weekly sets stand, in its first line.
        const heads = {};
        for (const m of Object.keys(st)) { L.ACT.muscleOpen({ dataset: { m } }); heads[ML[m]] = txt(document.querySelector('#view .lp-n .w b')).replace(/ i$/, ''); L.ui.pages = []; }
        L.render();
        L.ui.tab = 'today'; L.ui.folds['today:map'] = true; L.ui.mapSrc = 'avg'; L.render();
        const legend = txt(document.querySelector('.bm-legend'));
        const chips = [...document.querySelectorAll('#view .chip[data-act="mapSel"]')].filter(e => /^Below Target:/.test(txt(e.parentNode))).map(x => txt(x)).sort();
        // The map's count on target, This week's planned sets, and Plan's header (r55, from the audit: 15 of 19 beside "Every muscle at target", and 46 beside 39).
        const mapSub = txt(document.querySelector('[data-mkey="map"] .sec-s')); const wk = txt(document.getElementById('wkSets'));
        const allHard = R.days.every(d => d.items.every(it => +it.rir <= 4));
        L.ui.tab = 'program'; L.ui.bRoutine = R.id; L.render(); const head = (/(?:about )?\d+ sets(?: a week)?/.exec(txt(document.getElementById('view'))) || [''])[0];
        const gap = m => st[m].lo - st[m].v;
        const furthest = Object.keys(st).filter(m => st[m].st === 'under' && !L.injuredSet().has(m)).sort((x, y) => gap(y) - gap(x)).map(m => ML[m])[0] || '';
        return { under, plan, coach: c.text, why: c.why || '', act, furthest, rowsUnder, rowsPlan, volSub, heads, legend, chips, mapSub, wk, head, allHard };
      }, kind);
      const n = (re, s) => { const m = re.exec(s); return m ? +m[1] : 0; };
      // The coach says one muscle, the furthest under, by its name and its number, or none (3.0: it counts no others).
      const coachM = (/^Finish all your [^.]+\. ([^:]+): [\d.]+ weekly sets? lately\. (?:At [\d.]+ workouts a week your|Your) plan has [\d.]+\.$/.exec(r.coach) || [])[1] || '';
      ok(kind === 'starter' ? r.under.length > 1 : kind === 'str5cut' ? r.under.includes('Chest') : kind === 'str5' ? !r.under.length && !r.plan.length : !r.under.length && r.plan.length > 0, `${name}: the log reads as meant (${r.under.length} below target, ${r.plan.length} on plan)`, { under: r.under, plan: r.plan });
      ok(JSON.stringify(r.rowsUnder) === JSON.stringify(r.under) && r.act === r.furthest && (!r.act || r.under.includes(r.act)) && r.chips.length === Math.min(8, r.under.length) && r.chips.every(m => r.under.includes(m)) && n(/Below Target (\d+)/, r.legend) === r.under.length && coachM === r.furthest,
        `${name}: Muscles' rows and its one action, the map's chips and legend, and the coach name the same muscles below target`, { under: r.under, act: r.act, furthest: r.furthest, rows: r.rowsUnder, chips: r.chips, legend: r.legend, coach: r.coach });
      ok(JSON.stringify(r.rowsPlan) === JSON.stringify(r.plan) && n(/On Plan (\d+)/, r.legend) === r.plan.length && (r.under.length || !r.plan.length || (r.coach === 'Every muscle is on plan' && (r.plan.length > 4 || r.plan.every(m => r.why.includes(m))))),
        `${name}: Muscles' rows, the map's legend and the coach name the same muscles on plan`, { plan: r.plan, rows: r.rowsPlan, legend: r.legend, coach: r.coach, why: r.why });
      ok(Object.entries(r.heads).every(([m, h]) => r.under.includes(m) ? /^[\d.]+ below your target of [\d.]+ to \d+ sets$/.test(h) : r.plan.includes(m) ? /^On plan, [\d.]+ below your target of [\d.]+ to \d+ sets$/.test(h) : !!h && !/ below your |on plan/i.test(h)),
        `${name}: each muscle's own headline says below, on plan or neither, as the rest do`, r.heads);
      const onT = /(\d+) of (\d+) on target/.exec(r.mapSub);
      ok(onT && +onT[1] === +onT[2] - r.under.length - r.plan.length && (!/every muscle is on target/i.test(r.coach) || onT[1] === onT[2]) && r.volSub === onT[0],
        `${name}: the map and Muscles count on target every muscle the others do not name below target or on plan, a minimum of 0 met by nothing included`, { map: r.mapSub, muscles: r.volSub, under: r.under.length, plan: r.plan.length, coach: r.coach });
      // 3.0: Plan says "4 workouts a week · 88 sets" on the routine's card, and This Week "31 of 88".
      const planHead = (/(\d+) sets/.exec(r.head) || [])[1], planWk = (/ of (\d+)$/.exec(r.wk) || [])[1];
      // On a rotation that isn't a whole number of workouts a week, Plan's number is an average and says so.
      const avg = /^about \d+ sets a week$/.test(r.head);
      ok(!r.allHard || (planHead && (avg ? kind === 'str5' || kind === 'str5cut' || kind === 'six' : planHead === planWk)), `${name}: Plan's header plans the sets a week This week does, every planned set being hard, or says it is an average`, { head: r.head, wk: r.wk });
    }
    ok(!P.errors.length, 'no page errors (a muscle against its target)', P.errors);
    await P.ctx.close();
  }

  // ---- A day with two sessions, wherever it is shown (r47): the week bar, the
  // calendar, the day picker, This month's title and History all read one index
  // of sessions by date (dateIndex), in one order (sessCmp). Until r47 each
  // grouped the log itself and the week bar ordered the day by id, so the
  // morning session could be named second.
  {
    const P = await open(FILE, { browser, clock: '2026-10-14T10:00:00' });
    const r = await P.page.evaluate(() => { const L = window.__ironlog; const s = L.state; s.settings.onboarded = true; s.settings.hidden = [];
      const R = L.activeRoutine(); const days = R.days.filter(d => !d.rest);
      const mk = (id, date, t, name) => ({ id, date, t, dayIdx: R.days.indexOf(days[0]), dayId: days[0].id, dayName: name, routineId: R.id, notes: '', ex: [{ exId: 'bench', sets: [{ w: 60, r: 8, rir: 1, done: true }] }] });
      const ws = L.weekStart(L.today()); const mon = ws;
      // The ids are in the opposite order to the clock, so only a reader that orders by start time names the morning first.
      s.sessions = [mk('zz-morning', mon, Date.parse(mon + 'T07:00:00'), 'Morning'), mk('aa-evening', mon, Date.parse(mon + 'T18:00:00'), 'Evening'), mk('bb-other', L.addDays(ws, 2), Date.parse(L.addDays(ws, 2) + 'T09:00:00'), 'Other')];
      L.state = L.normalize(s); L.invalidate(); L.saveNow();
      const out = { mon };
      L.ui.tab = 'today'; L.ui.wkView = 'week'; L.render();
      const wb = [...document.querySelectorAll('#wkbar button')].find(b => b.querySelector('.dn').textContent === String(+mon.slice(8)));
      // 3.0: the bar shows each day's date, and names its workouts to a reader and on the row under it.
      out.bar = wb ? { name: (document.querySelector(`.wkdays [data-date="${mon}"] .wkday-n`) || {}).textContent, label: wb.getAttribute('aria-label') } : null;
      // Tapping that day on the bar opens the day, as the calendar does: its workouts one under the other.
      const dayRows = () => [...document.querySelectorAll('#modal .dayh')].map(b => b.textContent.replace(/\s+/g, ' ').trim());
      if (wb) wb.click();
      out.barPick = L.ui.modal && L.ui.modal.kind === 'day' ? dayRows() : (L.ui.modal ? 'sheet ' + L.ui.modal.kind : 'tab ' + L.ui.tab);
      L.ACT.mClose(); L.ui.tab = 'today'; L.render();
      L.ACT.wkView({ dataset: { v: 'month' } }); L.render();
      const cal = document.querySelector(`#view .cal-inline [data-act="dayOpen"][data-date="${mon}"]`);
      out.cal = cal ? { x: cal.querySelector('.x').textContent, label: cal.getAttribute('aria-label') } : null;
      out.monthTitle = (document.querySelector('[data-mkey="week"] .sec-s') || {}).textContent || '';
      out.calMarks = [...document.querySelectorAll('#view .cal-inline [data-act="dayOpen"].on')].reduce((a, b) => a + (+(b.querySelector('.x').textContent.replace('×', '')) || 1), 0);
      if (cal) cal.click();
      out.pick = dayRows();
      L.ACT.mClose();
      L.ui.tab = 'history'; L.render();
      out.hist = [...document.querySelectorAll('#view [data-act="histToggle"][data-id]')].map(b => b.dataset.id);
      return out; });
    ok(r.bar && r.bar.name === 'Morning, Evening, done' && /: Morning, Evening, done\./.test(r.bar.label), 'the week bar and the day under it name the morning workout first, then the second', r.bar);
    ok(r.cal && r.cal.x === '×2' && /Morning, Evening/.test(r.cal.label), 'the calendar marks the day ×2 in the same order', r.cal);
    ok(r.pick.length === 2 && /^Morning/.test(r.pick[0]) && /^Evening/.test(r.pick[1]), 'the day picker lists them in that order', r.pick);
    ok(Array.isArray(r.barPick) && r.barPick.join('|') === r.pick.join('|'), 'tapping the day on the week bar opens the same list the calendar opens', { bar: r.barPick, cal: r.pick });
    ok(/^3 workouts/.test(r.monthTitle) && r.calMarks === 3, 'This month counts what the calendar marks', { title: r.monthTitle, marks: r.calMarks });
    ok(r.hist.indexOf('aa-evening') < r.hist.indexOf('zz-morning') && r.hist.includes('bb-other'), 'History, newest first, puts the evening above the morning', r.hist);
    ok(!P.errors.length, 'no page errors (two sessions in a day)', P.errors);
    await P.ctx.close();
  }

  // ---- What is planned ahead (329, r59): the week bar's days ahead and the calendar's are one plan, on a weekly
  // routine and on a cycle, and one of them opened on the calendar shows that day's workout.
  for (const sched of ['weekly', 'cycle']) {
    const P = await open(FILE, { browser, clock: '2026-10-21T10:00:00' });
    const r = await P.page.evaluate(async sched => { const L = window.__ironlog; const s = L.state; s.settings.onboarded = true; L.makeDemo();
      const R = L.activeRoutine(); R.schedule = sched; L.state = L.normalize(s); L.invalidate(); L.saveNow();
      L.ui.tab = 'today'; L.ui.todayDay = null; L.render(); await new Promise(res => setTimeout(res, 60));
      const t = L.today();
      // Each planned day by its date and the workout its label names: "Thu Oct 22: Shoulders. Open", "Thu, Oct 22, 2026: Shoulders".
      const named = b => b.getAttribute('aria-label').replace(/^[^:]*: /, '').replace(/\. Open$/, '');
      const bar = [...document.querySelectorAll('#wkbar button[data-act="dayOpen"]')].filter(b => b.dataset.date > t && b.classList.contains('plan')).map(b => b.dataset.date + ':' + named(b));
      L.ACT.calOpen({ dataset: { ym: t.slice(0, 7) } }); await new Promise(res => setTimeout(res, 100));
      const we = L.addDays(L.weekStart(t), 6);
      const cal = [...document.querySelectorAll('#modal .cd.plan')].filter(b => b.dataset.date <= we).map(b => b.dataset.date + ':' + named(b));
      const one = document.querySelector('#modal .cd.plan'), on = one ? one.dataset.date : '';
      if (one) one.click(); await new Promise(res => setTimeout(res, 120));
      // 3.0: the day opens on a sheet of its own, with its workout's name and lifts.
      const lifts = [...document.querySelectorAll('#modal .nav[data-act="liftOpen"] .a > b')].map(b => b.textContent).join();
      const want = (bar.find(x => x.startsWith(on + ':')) || '').slice(on.length + 1) || null, day = R.days.find(d => d.name === want);
      return { bar, cal, name: (document.querySelector('#modal .dayh b') || {}).textContent, want, lifts, its: day ? day.items.map(i => L.EX(i.exId).name).join() : null };
    }, sched);
    ok(r.bar.length > 0 && r.bar.join() === r.cal.join(), `the week bar's planned days ahead are the calendar's (${sched})`, r);
    ok(r.name === r.want && !!r.lifts && r.lifts === r.its, `a planned day ahead on the calendar opens the workout the bar names for it, with its lifts (${sched})`, r);
    ok(!P.errors.length, `no page errors (planned ahead, ${sched})`, P.errors);
    await P.ctx.close();
  }

  // ---- The workout Today offers, wherever it is named (2.75, the full review's L4-10): on a fixed-weekday routine with
  // Monday's Push not done, the card offers Push; "Next" on the bench's page is Push's bench target, not that of
  // today's own day; and on a rest weekday the line under Today says the hidden Workout preview has Push to show.
  {
    const it = (uid, exId, lo, hi) => ({ uid, exId, sets: 3, repMin: lo, repMax: hi, rir: 2, rest: 120, ss: null });
    const R = { id: 'RW', name: 'Week', schedule: 'weekly', days: [
      { id: 'Dmon', name: 'Push', rest: false, items: [it('a1', 'bench', 6, 10)] },
      { id: 'Dtue', name: 'Pull', rest: false, items: [it('b1', 'cableRow', 8, 12), it('b2', 'bench', 12, 15)] },
      { id: 'Dwed', name: 'Legs', rest: false, items: [it('c1', 'backSquat', 6, 10)] },
      { id: 'Dthu', name: 'Rest', rest: true, items: [] }, { id: 'Dfri', name: 'Rest', rest: true, items: [] },
      { id: 'Dsat', name: 'Rest', rest: true, items: [] }, { id: 'Dsun', name: 'Rest', rest: true, items: [] }] };
    const old = [{ id: 'o1', date: '2026-10-26', dayIdx: 0, dayId: 'Dmon', dayName: 'Push', routineId: 'RW', notes: '', ex: [{ exId: 'bench', rr: [6, 10], sets: [8, 8, 8].map(r => ({ w: 185 * 0.45359237, r, rir: 2 })) }] }];
    const read = async (clock, hide) => {
      const P = await open(FILE, { browser, clock });
      const r = await P.page.evaluate(async ([R, ss, hide]) => {
        const L = window.__ironlog; const S = L.state; S.settings.onboarded = true; S.settings.unit = 'lb'; S.routines = [R]; S.activeRoutineId = R.id; S.sessions = ss; S.draft = null;
        if (hide) S.settings.hidden = [...(S.settings.hidden || []), 'today:session'];
        L.state = L.normalize(S); L.invalidate(); L.saveNow(); L.ui.tab = 'today'; L.ui.todayDay = null; L.render(); await new Promise(res => setTimeout(res, 80));
        const h = document.querySelector('#view .hero');
        const card = h ? ((h.querySelector('h2') || {}).textContent || '').trim() : null;
        const foot = !!document.querySelector('#moreLine [data-k="today:session"]');
        // 3.0: "Next" is a card on the lift's own page. It says a target load first, "185 lb for 25+ reps in 3 sets"; put
        // here in the engine's order, "25+ reps over 3 sets at 185 lb".
        const next = window.__t.lift('bench').next.replace(/([\d.]+\slb) for (\d+\+ reps) in (\d+ sets)/, '$2 over $3 at $1').replace(/\u00a0/g, ' ');
        const push = L.suggest('bench', R.days[0].items[0]).target, pull = L.suggest('bench', R.days[1].items[1]).target;
        return { card, foot, next, push, pull };
      }, [R, old, hide]);
      await P.ctx.close();
      return r;
    };
    const tue = await read('2026-11-03T08:00:00', false);
    ok(tue.card === 'Push' && tue.push !== tue.pull && tue.next.includes(tue.push) && !tue.next.includes(tue.pull), "Tuesday with Monday's Push not done: the card offers Push, and Stats' Next Session for the bench is Push's target, not Pull's (L4-10)", tue);
    const thu = await read('2026-11-05T08:00:00', true);
    ok(thu.card === 'Push' && thu.foot, "Thursday, a rest day, with Monday's Push not done and the Workout Preview hidden: the card offers Push and the line under Today offers the preview (L4-10)", thu);
  }

  // ---- A lift's best set, wherever it is named (2.75, the full review's L4-11): the lift's page (Stats' headline and
  // its Best set tile until 3.0), All-Time Bests and the lift's own best name one set. A farmer hold done at 30 kg a hand for 5 s and at 28 kg for 12 s: the
  // headline ranks a hold by its load, then its seconds, and so do the tile and the sheet (2.74's tile, ranking by an
  // estimate read from the seconds, said 28 for 12s under a headline of 30 for 5s).
  {
    const P = await open(FILE, { browser, clock: '2026-11-11T10:00:00' });
    const r = await P.page.evaluate(async () => {
      const L = window.__ironlog; const S = L.state; S.settings.onboarded = true; S.settings.unit = 'kg';
      const mk = (id, date, w, r) => ({ id, date, dayIdx: 0, dayId: null, dayName: 'Grip', routineId: '', free: true, notes: '', ex: [{ exId: 'farmerHold', rr: null, sets: [{ w, r, rir: 2 }, { w, r, rir: 2 }] }] });
      S.sessions = [mk('f1', '2026-11-03', 30, 5), mk('f2', '2026-11-07', 28, 12)]; S.draft = null;
      L.state = L.normalize(S); L.invalidate(); L.saveNow();
      // 3.0: the lift's page opens on its best ("30 for 5s", "Longest hold" under it), and All-Time Bests has it by the lift's name.
      const lp = window.__t.lift('farmerHold'), big = / Longest hold/.test(lp.stand) ? /^(\S+ for \S+)/.exec(lp.stand) : null, head = big ? `Best hold ${big[1]}.` : lp.stand;
      const bd = document.createElement('div'); bd.innerHTML = L.bestsBoard().html;
      const row = bd.querySelector('.nav[data-ex="farmerHold"] .v b'), tile = row ? row.textContent.trim() : null;
      // The lift's own best, where the build has the one rule to read it by (2.75); the screens are compared on any build.
      const top = (L.allTimeBests('farmerHold') || {}).top;
      return { head, tile, best: top ? [top.p.w, top.p.r] : null };
    });
    const said = /Best hold ([^.]*)\./.exec(r.head);
    ok(said && said[1] === '30 for 5s' && r.best && r.best[0] === 30 && r.best[1] === 5 && (r.tile === null || r.tile === said[1]), "a hold's best set is one set on Stats: the headline's best hold, the tile's and the lift's own best (30 kg for 5 s, over 28 kg for 12 s) (L4-11)", { ...r, said: said && said[1] });
    ok(!P.errors.length, 'no page errors (the best set)', P.errors);
    await P.ctx.close();
  }

  // ---- The words that state a rule read its constant (2.75, the full review's L4-16): a build with a lighter day of a
  // third of the sets at 80% of the loads says so on Take a Break's Deload (Change's Lighter day until 2.83; "20% less
  // weight" from 3.0) and in the Guide, and says it nowhere as half the sets or 90% (Today's help on Change went in 3.0).
  {
    const fs = require('fs'), os = require('os'), path = require('path');
    const part = 'app/formulas.ts', src = fs.readFileSync(path.join(__dirname, '..', 'src', part), 'utf8');
    const changed = src.replace('export const LIGHTER_SET_SHARE = 1 / 2;', 'export const LIGHTER_SET_SHARE = 1 / 3;').replace('export const LIGHT_SHARE = 0.9;', 'export const LIGHT_SHARE = 0.8;');
    ok(changed !== src && changed.includes('1 / 3') && changed.includes('= 0.8;'), 'the build with other lighter-day numbers finds both constants', part);
    const file = path.join(os.tmpdir(), 'ironlog-l416-coherence.html');
    fs.writeFileSync(file, require('../scripts/join').build({ override: { [part]: changed } }).html);
    const P = await open(file, { browser, clock: '2026-11-11T10:00:00' });
    const r = await P.page.evaluate(async () => {
      const L = window.__ironlog; const S = L.state; S.settings.onboarded = true; L.makeDemo(); L.saveNow();
      L.ui.tab = 'today'; L.render(); await new Promise(res => setTimeout(res, 80));
      const alt = document.querySelector('.hero [data-act="brkOpen"]'); if (alt) alt.click(); await new Promise(res => setTimeout(res, 120));
      const change = ((document.querySelector('#modal .sheet') || {}).innerText || '').replace(/\s+/g, ' ');
      L.ACT.mClose && L.ACT.mClose();
      // The Guide's own words on a deload (3.0's Change has none: "Take a Break" is a button of its own beside it).
      L.ui.modal = { kind: 'guide' }; L.render(); const help = [...document.querySelectorAll('#modal p')].map(x => x.textContent.replace(/\s+/g, ' ').trim()).filter(t => /^A Deload:/.test(t)).join(' '); L.ui.modal = null; L.render();
      // A deload day: the card's count of sets is the sets the session then holds (NEW-285).
      S.breaks = [{ k: 'deload', from: L.today(), to: L.today() }]; L.state = L.normalize(S); L.saveNow(); L.invalidate(); L.render(); await new Promise(res => setTimeout(res, 80));
      const cardSets = +((/(\d+) sets/.exec(document.querySelector('#view .hero h2 + p').textContent) || [])[1]);
      document.querySelector('#view .hero [data-act="startSession"]').click(); await new Promise(res => setTimeout(res, 150));
      const sessionSets = L.state.draft ? L.state.draft.ex.reduce((a, b) => a + b.sets.filter(x => !x.warm).length, 0) : null;
      return { change, help, cardSets, sessionSets };
    });
    const said = t => /a third the sets/i.test(t) && /\b20% less weight/.test(t) && !/half the sets/i.test(t) && !/\b10% less/.test(t);
    ok(said(r.change), "Take a Break's Deload says the build's numbers: a third the sets, about 20% less weight (L4-16)", r.change.slice(0, 400));
    ok(/a third the sets/.test(r.help) && /80%/.test(r.help) && !/half the sets|half sets|90%/.test(r.help), "The Guide's words on a deload say them too: a third the sets, about 80% of the load (L4-16)", r.help);
    ok(r.cardSets > 0 && r.cardSets === r.sessionSets, "a deload day's card counts the sets its session then holds, by the build's share (NEW-285)", { card: r.cardSets, session: r.sessionSets });
    ok(!P.errors.length, 'no page errors (the build with other lighter-day numbers)', P.errors);
    await P.ctx.close();
  }

  // ---- One PR, every screen (r72, 387-B4 and NEW-65): a set's PR as the row and the toast say it as it is ticked
  // (livePR, against the log as it stood before that day, as in a workout) is the PR the counted list holds for its
  // session, which Today's tile, Stats' count, Recent PRs and the recap all read. On the demo, and on a log of lifts
  // climbing a rep at a time past 12 reps to failure with reserve rated, where r71 scored one more rep below the one
  // before it.
  for (const which of ['demo', 'edge']) {
    const P = await open(FILE, { browser, clock: '2026-11-04T10:00:00' });
    const r = await P.page.evaluate(which => { const L = window.__ironlog; const S = L.state; S.settings.onboarded = true;
      const LB = 0.45359237, add = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
      if (which === 'demo') { L.makeDemo(); for (const x of S.sessions) delete x.demo; }
      else {
        S.sessions = [];
        const lifts = [['dbLateral', 20 * LB, [10, 11, 12, 13], 2], ['legPress', 100, [12, 13, 14, 15], 3]];
        lifts.forEach(([exId, w, reps, rir], k) => reps.forEach((r, i) => S.sessions.push({ id: 'edge' + k + i, date: add('2026-11-04', -7 * (reps.length - i) - k), dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', free: true, notes: '', ex: [{ exId, rr: [10, 20], sets: [0, 1, 2].map(() => ({ w, r, rir, warm: false, drop: false })) }] })));
      }
      const all = L.normalize(S); all.draft = null;
      // Effort as typed, every set rated: a blank is read with the whole log in the list and the log as it was in the toast.
      for (const x of all.sessions) for (const b of x.ex) for (const t of b.sets) if (t.rir == null) t.rir = 2;
      L.state = all; L.invalidate();
      const kind = p => (p.type === 'e1RM' ? 'Best' : p.type);
      const list = new Map(L.IDX().prs.filter(p => p.big).map(p => [p.sid + '|' + p.exId, kind(p)]));
      const rank = { 'Weight PR': 3, Best: 2, 'Rep PR': 1, 'Time PR': 1 }, norm = k => (k === 'Time PR' ? 'Rep PR' : k);
      const sess = [...all.sessions].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
      let n = 0, counted = 0; const off = [];
      for (const x of sess) {
        if (sess.some(y => y.date === x.date && y.id !== x.id)) continue;
        L.state = { ...all, sessions: all.sessions.filter(y => y.date < x.date) }; L.invalidate();
        for (const b of x.ex) {
          if (x.ex.filter(c => c.exId === b.exId).length > 1 || b.nw) continue;
          let best = null;
          for (const t of b.sets) { if (t.warm || t.drop || !(t.r > 0)) continue; const k = L.livePR(b.exId, { ...t, done: true }, x.date); if (k && (!best || rank[k] > rank[best])) best = k; }
          const want = list.get(x.id + '|' + b.exId) || null; n++; if (want) counted++;
          if (norm(want) !== norm(best) && off.length < 4) off.push({ date: x.date, ex: b.exId, list: want, toast: best });
        }
      }
      L.state = all; L.invalidate();
      return { n, counted, off };
    }, which);
    ok(r.n > (which === 'demo' ? 50 : 6) && r.off.length === 0, `every session's PR in the counted list is the one its sets were announced with as they were ticked, and none is counted that no set announced (${which}: ${r.n} sessions, ${r.counted} with a PR)`, r.off);
    if (which === 'edge') ok(r.counted === 6, 'a rep more at the same load and reserve is a PR past 12 reps to failure as below it: the raises\' 11, 12 and 13 and the leg press\'s 13, 14 and 15 (r71: 4 of the 6, not the raises\' 11 and 12, scored past 12 reps to failure on reps alone)', r);
    ok(!P.errors.length, `no page errors (one PR, every screen, ${which})`, P.errors);
    await P.ctx.close();
  }

  // ---- The best since you came back, every screen (NEW-110, 2.47): on the demo with its first half moved back a year
  // and made a fifth heavier, so its lifts have a long break and an older best ever, All-time bests' lines are the records allTimeBests and sinceBack read, the second
  // only when the best ever is older than the return, and the workout's strip names the board's heaviest set,
  // each date with its year when not this one (NEW-111).
  {
    const P = await open(FILE, { browser, clock: '2026-11-04T10:00:00' });
    await P.page.evaluate(HEAVIEST);
    const r = await P.page.evaluate(() => { const L = window.__ironlog; const S = L.state; S.settings.onboarded = true; S.settings.unit = 'lb';
      L.makeDemo(); for (const x of S.sessions) delete x.demo;
      const sorted = [...S.sessions].sort((a, b) => (a.date < b.date ? -1 : 1)); const half = sorted[Math.floor(sorted.length / 2)].date;
      const back = d => { const t = new Date(Date.parse(d + 'T12:00:00Z')); t.setUTCFullYear(t.getUTCFullYear() - 1); return t.toISOString().slice(0, 10); };
      // The year before, a fifth heavier: so most lifts' best ever is older than the return.
      for (const x of S.sessions) if (x.date < half) { x.date = back(x.date); for (const b of x.ex) for (const t of b.sets) if (t.w > 0) t.w *= 1.2; }
      L.state = L.normalize(S); L.invalidate(); L.saveNow();
      const d = document.createElement('div'); d.innerHTML = L.bestsBoard().html;
      // A date as the screens write it: its year when it is not this one.
      const yr = date => new Date(date + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(date.slice(0, 4) === '2026' ? {} : { year: 'numeric' }) });
      const out = []; let two = 0, n = 0;
      const ids = Object.keys(L.IDX().byEx), heaviest = window.__heaviest(ids);
      for (const id of ids) {
        const s = d.querySelector(`.nav[data-ex="${id}"]`); if (!s) continue;
        n++;
        // 3.0: the lift's row has its heaviest set at its end, and under its name the day of it with the best estimate or set;
        // since a break, that break's own on a line under those.
        const top = s.querySelector('.v b').textContent.trim(), lines = window.__t.lines(s.querySelector('.a > span'));
        const a = L.allTimeBests(id), b = L.sinceBack(id);
        // The bests its line says: the heaviest, and the best estimate or, where no 1RM is said of it, the best set.
        const older = !!b && [a.heavy, /best estimate /.test(lines[0]) ? a.est : a.top].some(x => !!x && x.date < b.from);
        if (older) two++;
        const dated = h => new RegExp(`Heaviest( and best estimate [^·]*)?, ${yr(h.date)}( ·|$)`);
        const okFirst = !a.heavy || (dated(a.heavy).test(lines[0]) && lines[0].startsWith('Heaviest'));
        const okSecond = older
          ? lines.length === 2 && /^Since your break: [^.]*\d\. Heaviest/.test(lines[1]) && dated(b.heavy).test(lines[1])
          : lines.length === 1;
        // The strip over the lift's sets in a workout: "Heaviest" with its day, or its year when it is not this one, over that set.
        const line = heaviest(id);
        const okLine = !a.heavy || line === `Heaviest, ${a.heavy.date.slice(0, 4) === '2026' ? yr(a.heavy.date) : a.heavy.date.slice(0, 4)}: ${top}`;
        if (!(okFirst && okSecond && okLine) && out.length < 4) out.push({ id, lines, line, from: b && b.from, heavy: a.heavy && a.heavy.date });
      }
      return { n, two, out };
    });
    ok(r.two >= 3 && r.out.length === 0, `All-Time Bests' best ever and best since you came back are the records allTimeBests and sinceBack read, and the session's heaviest line agrees, each date with its year when not this one (${r.n} lifts, ${r.two} with both)`, r);
    ok(!P.errors.length, 'no page errors (best since you came back)', P.errors);
    await P.ctx.close();
  }

  // ---- A lift marked in kg in an lb app, every screen (2.66, 390's Release B): the demo's dumbbell lift marked kg, its
  // sets typed in kg; All-time bests' heaviest, the session's heaviest line and History's line for it quote its heaviest
  // set alike, with kg named, and the lifts beside it stay in lb with no unit named.
  {
    const P = await open(FILE, { browser, clock: '2026-11-04T10:00:00' });
    await P.page.evaluate(HEAVIEST);
    const r = await P.page.evaluate(() => { const L = window.__ironlog; const S = L.state; S.settings.onboarded = true; S.settings.unit = 'lb';
      L.makeDemo(); for (const x of S.sessions) delete x.demo;
      const id = Object.keys(L.IDX().byEx).find(k => L.EX(k).equip === 'dumbbell' && !L.EX(k).bw && !L.EX(k).timed);
      for (const x of S.sessions) for (const b of x.ex) if (b.exId === id) for (const t of b.sets) if (t.w > 0) t.w = Math.round(t.w / 2.5) * 2.5;
      S.exercises.find(e => e.id === id).unit = 'kg';
      L.state = L.normalize(S); L.invalidate(); L.saveNow();
      const h = L.allTimeBests(id).heavy;
      const want = `${Math.round(h.p.w * 10) / 10} kg×${h.p.r}`;
      const d = document.createElement('div'); d.innerHTML = L.bestsBoard().html;
      // 3.0: the heaviest set is the row's value, "35 kg×8" at its end, with its day under the lift's name.
      const saidOf = e => ('heaviest ' + e.querySelector('.v').textContent + ', ' + e.querySelector('.a > span').textContent).replace(/\s+/g, ' ').trim();
      const board = [...d.querySelectorAll(`.nav[data-ex="${id}"]`)].map(saidOf);
      const other = [...d.querySelectorAll('.nav[data-ex]')].filter(e => e.dataset.ex !== id).map(saidOf);
      const line = window.__heaviest([id])(id);
      const sid = [...S.sessions].filter(x => x.ex.some(b => b.exId === id)).sort((a, b) => (a.date < b.date ? 1 : -1))[0].id;
      L.ui.tab = 'history'; L.ui.histOpen = sid; L.render();
      const hp = [...document.querySelectorAll(`#h-${sid} .hl`)].find(p => p.querySelector('.n') && p.querySelector('.n').textContent === L.EX(id).name), hs = hp && hp.querySelector('.s'), hist = hs ? hs.textContent.replace(/\s+/g, ' ') : '';
      return { id, want, board, line, hist, otherKg: other.filter(x => /\skg/.test(x)) };
    });
    ok(r.board.some(x => x.includes('heaviest ' + r.want)) && r.line.includes(r.want) && /\d\skg×\d/.test(r.hist) && !/\d\slb/.test(r.hist) && !r.otherKg.length,
      `a lift marked kg (${r.id}): All-Time Bests, the session's heaviest line and History quote its heaviest set alike, ${r.want}, and no other lift is said in kg`, r);
    ok(!P.errors.length, 'no page errors (a lift in kg)', P.errors);
    await P.ctx.close();
  }

  // ---- Stats' opening and Strength (2.90, V 2026-12-13): the coach's one change, as Today's Coach says it, and no
  // word or count read from the lifts up, stuck and down anywhere; Strength says which lifts are up, the ones Today's Lifts
  // Moving and Progress name, and the weak spots by muscle by the one rule (its lifts going down, or with no gain in
  // months). On the demo, on four main lifts rising beside three flat, on a lift falling alone, and on one rising and
  // one falling in the same muscle (REV20-4).
  {
    const logs = {
      demo: null,
      // Each lift: its load in the first week and its change a week, in kilograms.
      'four rising, three flat': [['ohp', 40, 0.6], ['incBench', 80, 1], ['hackSquat', 120, 1.5], ['rdl', 100, 1.2], ['bbRow', 80, 0], ['backSquat', 120, 0], ['legPress', 150, 0]],
      'one falling': [['rdl', 110, -2]],
      'one rising, one falling': [['bench', 80, 1], ['dbBench', 34, -0.8]]
    };
    for (const [name, lifts] of Object.entries(logs)) {
      const P = await open(FILE, { browser, clock: '2026-11-16T10:00:00' });
      const r = await P.page.evaluate(lifts => { const L = window.__ironlog; const S = L.state; S.settings.onboarded = true; S.settings.hidden = []; S.injuries = []; S.draft = null; S.deloadWeek = null;
        if (!lifts) { L.makeDemo(); for (const x of S.sessions) delete x.demo; }
        else S.sessions = [-63, -56, -49, -42, -35, -28, -21, -14, -7, 0].flatMap((k, i) => lifts.map(([exId, w0, dw], j) => ({ id: `v${i}_${j}`, date: L.addDays('2026-11-16', k), dayIdx: 0, dayId: null, dayName: 'Session', routineId: '', free: true, notes: '',
          ex: [{ exId, rr: [6, 10], sets: [0, 1, 2].map(() => ({ w: w0 + dw * i, r: 8, rir: 2, done: true })) }] })));
        L.state = L.normalize(S); L.invalidate(); L.saveNow();
        const t = e => { if (!e) return ''; const c = e.cloneNode(true); c.querySelectorAll('.tipi').forEach(x => x.remove()); return c.textContent.replace(/\s+/g, ' ').trim(); };
        L.ui.tab = 'today'; L.ui.folds['today:coach'] = true; L.ui.folds['today:moving'] = true; L.render();
        // 3.0: the coach is a headline and a sentence, on Today under its title and in its section, and on Stats in Where to Focus.
        const pill = t(document.querySelector('[data-mkey="coach"] .sec-s')), said = (head, line) => (line ? `${head}. ${line}` : head), body = said(pill, t(document.querySelector('[data-mkey="coach"] .sec-b .chg-s')));
        const movingToday = [...document.querySelectorAll('[data-mkey="moving"] .mvrow')].map(e => e.dataset.ex);
        L.ui.tab = 'dash'; L.ui.folds['dash:exercise'] = true; L.ui.dashMore = { lifts: true }; L.render();
        const focus = document.getElementById('dashSummary'), opening = t(focus), act = said(t(focus.querySelector(':scope > b')), t(focus.querySelector('.chg-s')));
        const progress = [...document.querySelectorAll('#view > .prog .nav[data-ex]')].map(e => e.dataset.ex);
        const sec = document.querySelector('#sec-exercise .sec-b'), strength = t(sec);
        // Every lift logged is a row, the ones going up first, each said "Up"; under By Muscle, the muscle that stands out is a
        // row and the others with no gain or falling are named in a line each.
        const up = [...sec.querySelectorAll(':scope > .nav[data-ex]')].filter(e => e.querySelector('.up3')).map(e => e.dataset.ex), weak = [...sec.querySelectorAll(':scope > .nav[data-m]')].map(e => e.dataset.m);
        for (const p of sec.querySelectorAll(':scope > p.kv')) if (/^(No gain|Holding|Weaker)$/.test(t(p.querySelector('span')))) weak.push(...t(p.querySelector('b')).split(/, and |, | and /).map(n => Object.keys(L.ML).find(k => L.ML[k] === n) || n));
        // The rule, read from the lifts' own words: any down and none up is falling; any with no gain, and none up or down, is no gain.
        const words = {}; for (const [id, st] of Object.entries(L.IDX().exStats)) if (st.trend.word && !L.noE1(L.EX(id))) (words[L.EX(id).primary] || (words[L.EX(id).primary] = [])).push(st.trend.word);
        const ruleWeak = Object.keys(words).filter(m => !words[m].includes('up') && (words[m].includes('down') || words[m].includes('flat')));
        const n = w => Object.values(words).flat().filter(x => x === w).length, v = { up: n('up'), down: n('down'), flat: n('flat') }; const co = L.coach();
        return { pill, head: co.head, body, opening, act, strength, up, weak: weak.sort(), ruleWeak: ruleWeak.sort(), moving: L.liftsMoving().map(m => m.id), movingToday, progress, v, coach: L.coach().text };
      }, lifts);
      ok(r.act === r.coach && r.body === r.coach && r.pill === r.head && /^Where to Focus/.test(r.opening),
        `${name}: Stats' Where to Focus is the coach's one change, as Today's Coach says it, its headline over it`, r);
      const counted = /\b\d+ (lifts? )?(up|stuck|down)\b|\bStuck\b|Progressing|Regressing|Stalled\.|Mixed\./;
      ok(!counted.test(r.opening) && !counted.test(r.strength) && !counted.test(r.pill),
        `${name}: no word or count of lifts up, stuck or down, on Stats or Today's Coach`, { opening: r.opening, strength: r.strength.slice(0, 300), pill: r.pill });
      ok(r.up.join() === r.moving.join() && r.movingToday.join() === r.moving.slice(0, 3).join() && (!r.moving.length || r.progress.join() === r.movingToday.join()),
        `${name}: the lifts Strength says are up are Today's Lifts Moving, the fastest first, and Progress names the same three`, r);
      ok(JSON.stringify(r.weak) === JSON.stringify(r.ruleWeak),
        `${name}: Strength's weak spots are the muscles the one rule names`, { weak: r.weak, rule: r.ruleWeak });
      ok(!(r.v.down && /^(Every muscle is on target|Every muscle is on plan|Want to bring up a muscle\?|Keep going with .*)$/.test(r.coach)) && !(r.v.up >= r.v.down && /deload|lighter week/i.test(r.act)),
        `${name}: the coach never says all is well and no more beside a lift going down, nor a deload where as many lifts go up`, { coach: r.coach, v: r.v });
      ok(!P.errors.length, `no page errors (Stats' opening, ${name})`, P.errors);
      await P.ctx.close();
    }
  }

  // ---- More load, wherever it is said (2.97): the lift's getting-easier line and "Its next target has more weight" are
  // said only when the target beside them is at more load than last time; and "Next" on the lift's page (3.0; Stats' Next
  // Session before) asks a lift eased back in after an injury as Today does. Made-up lifters, one lift each, three or ten
  // Tuesdays. (Today's tag "Load Due" went in 3.0, and its coach names muscles, not a lift with no gain.)
  {
    const three = (w, r, rirs) => rirs.map(q => [[w, r, q], [w, r, q], [w, r, q]]);
    const ten = (w, rs) => Array.from({ length: 10 }, () => rs.map(r => [w, r, null]));
    const CASES = [
      ['225 x 8 with 1, 2, then 3 in reserve, 2 planned: the same weight again', 'bench', [3, 6, 10, 2], three(225, 8, [1, 2, 3])],
      ['225 x 8 with 2, 3, then 4 in reserve, 2 planned: two more than planned is not yet clearly easy, so the same weight again', 'bench', [3, 6, 10, 2], three(225, 8, [2, 3, 4])],
      ['225 x 8 with 2, 3, then 5 in reserve, 2 planned: clearly easy, so more weight', 'bench', [3, 6, 10, 2], three(225, 8, [2, 3, 5])],
      ['a lateral raise at 10 lb x 15, the top of 12 to 15, workout after workout, where 5 lb more is a big jump: the third brings it, so more weight', 'dbLateral', [3, 12, 15, 1], ten(10, [15, 15, 15])],
      ['a lateral raise back at 10 lb x 15 after 15 lb came back down: more reps first', 'dbLateral', [3, 12, 15, 1], ten(10, [15, 15, 15]).map((s, i) => (i === 8 || !i ? [[15, i ? 5 : 6, null], [10, 15, null], [10, 15, null]] : s))],
      ['a bench press held at 200 lb x 10, the top of 6 to 10: more weight', 'bench', [3, 6, 10, 1], ten(200, [10, 10, 10])],
      ['a bench press held at its heaviest load, 200 lb x 10', 'bench', [3, 6, 10, 1], ten(200, [10, 10, 10]), { max: 200 }],
      ['a bench press held at 200 lb x 8, inside 6 to 10', 'bench', [3, 6, 10, 1], ten(200, [8, 8, 8])],
      ['eased back in after a shoulder injury', 'bench', [4, 6, 10, 2], three(185, 8, [2, 2, 2]), { ease: 'j_shoulder' }],
      ['on a deload day', 'bench', [4, 6, 10, 2], three(185, 8, [1, 2, 3]), { deload: true }],
      ['back after six weeks off', 'bench', [3, 6, 10, 2], three(185, 8, [1, 2, 3]), { ago: 43 }]
    ];
    const P = await open(FILE, { browser, clock: '2026-11-10T10:00:00', rir: 'show' });
    for (const [name, ex, plan, rows, o = {}] of CASES) {
      const r = await P.page.evaluate(([ex, plan, rows, o]) => {
        const L = window.__ironlog, S = L.state, LB = 0.45359237;
        Object.assign(S.settings, { onboarded: true, unit: 'lb', rirMode: 'show' });
        S.routines = [{ id: 'R1', name: 'Mine', schedule: 'cycle', days: [{ id: 'D1', name: 'Day', items: [{ uid: 'u1', exId: ex, sets: plan[0], repMin: plan[1], repMax: plan[2], rir: plan[3], rest: 120, ss: null }] }] }];
        S.activeRoutineId = 'R1';
        S.sessions = rows.map((sets, i) => ({ id: 'h' + i, date: L.addDays('2026-11-10', -(o.ago || 7) - 7 * (rows.length - 1 - i)), dayIdx: 0, dayId: 'D1', dayName: 'Day', routineId: 'R1', notes: '', ex: [{ exId: ex, rr: [plan[1], plan[2]], ps: plan[0], sets: sets.map(([w, r, rir]) => ({ w: w * LB, r, rir, done: true })) }] }));
        S.exercises = S.exercises.map(e => (e.id === ex ? { ...e, maxLoad: o.max ? o.max * LB : null } : e));
        S.breaks = o.deload ? [{ id: '2026-11-10', k: 'deload', from: '2026-11-10', to: '2026-11-10' }] : []; S.injuries = []; S.ease = o.ease ? [{ id: o.ease, on: '2026-11-08' }] : [];
        // Every muscle's least at 0, so the coach reaches its line about a lift with no gain.
        for (const m in S.settings.bands) S.settings.bands[m] = [0, S.settings.bands[m][1]];
        L.state = L.normalize(S); L.invalidate();
        const txt = e => (e ? e.textContent.replace(/\s+/g, ' ').trim() : '');
        L.ui.tab = 'today'; L.ui.folds['today:session'] = true; L.render();
        /* 3.0: Today's Workout Preview has the lift's load over what its sets are to give ("235 lb" over "6+ a set"), and the
           lift's page the same ask in a sentence ("235 lb for 6+ reps a set"), with the lines under it: getting easier, no gain
           and what is next about it. Today's is put in the page's words here. */
        const v = document.querySelector('.pvw .nav .v'), out = { load: txt(v && v.querySelector('b')), need: v ? [...v.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim() : '', coach: L.coach().text, last: rows[rows.length - 1][0][0] };
        out.today = out.load + (/^\d+\+ a set$/.test(out.need) ? ' for ' + out.need.replace(' a set', ' reps a set') : /^\d+\+ total reps$/.test(out.need) ? ' for ' + out.need.replace(' total reps', ` reps in ${plan[0]} sets`) : out.need ? ', ' + out.need : '');
        L.ACT.liftOpen({ dataset: { ex } }); const card = document.getElementById('liftNext'), under = [...card.querySelectorAll(':scope > span')].map(txt);
        out.next = txt(card.querySelector(':scope > b')); out.easier = under.find(t => / is getting easier: same reps, and /.test(t)) || ''; out.head = under.find(t => /^(No gain in|Losing strength over) /.test(t)) || '';
        L.ui.pages = []; L.ui.tab = 'dash'; L.render();
        out.flat = L.IDX().exStats[ex].trend.word === 'flat';
        return out;
      }, [ex, plan, rows, o]);
      const at = t => { const m = /([\d.]+)\slb/.exec(t); return m ? +m[1] : null; };
      const up = at(r.today) > r.last;
      const says = { stats: /Room to add weight/.test(r.easier), head: /Your next target is heavier/.test(r.head), coach: /more weight/.test(r.coach) };
      ok(at(r.today) != null && r.next === r.today, `More load: ${name}: Stats' Next Session is Today's target`, r);
      ok(up || !Object.values(says).some(Boolean), `More load: ${name}: with the target at the same load or less, no screen says to add any`, { ...says, ...r });
      if (/more weight$/.test(name)) ok(up && (r.flat ? says.head : says.stats), `More load: ${name}: with the target at more load, the lift's page says so under it`, { ...says, ...r });
      if (/more reps/.test(name)) ok(!up && r.flat && /^10\slb each for 15\+ reps a set$/.test(r.next) && !/weight|Back Off/.test(r.head) && !/weight|Back Off/.test(r.coach), `More load: ${name}: the target beside them asks for the reps, and neither Stats nor the coach says anything else`, { ...says, ...r });
    }
    ok(!P.errors.length, 'no page errors (more load)', P.errors);
    await P.ctx.close();
  }

  await browser.close();
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS'); process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL crashed:', e && e.stack || e); process.exit(1); });
