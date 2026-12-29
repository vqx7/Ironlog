// r41 (V, 2026-10-12): numbers a lifter can act on, and less on screen.
// A lift's change is said in loads (estimated strength in lb or kg on a
// barbell or machine lift, the top set at each end on anything else), with
// the percentages behind the i; there are no predictions (no 4-week
// projection on the headline or the chart, no weeks to a goal), and the
// next session's target is shown instead. Stats loses the tiles and lines
// that repeated others, Muscles collapses the muscles that need nothing
// done, the bodyweight rate is in lb or kg a week, and Readiness waits for
// a check-in. Expected numbers are worked out here from Brzycki.
// Runs on the source and again on dist/ (tests/run.js).
const { open, asDrawn } = require('./h');
// r47 put a Why this target i beside Next session, as the session screen has.
// The i is a button inside the line, so its letter joins innerText; these
// checks still compare the line to the target exactly, with the button taken
// out of the text rather than the comparison loosened.
const fails = []; const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('ok  ', m); };
const wait = ms => new Promise(r => setTimeout(r, ms));
const FILE = 'index.html';
const brz = (load, rtf) => load * 36 / (37 - rtf);
// A lift's own page (3.0): how far it has come, how that was read (behind its i), and what it is asked next.
const liftPage = id => {
  const L = window.__ironlog; L.ui.tab = 'dash'; L.ui.pages = []; L.render(); L.ACT.liftOpen({ dataset: { ex: id } });
  const v = document.getElementById('view'), came = v.querySelector('.lp-n .w b'), next = v.querySelector('#liftNext b');
  return { head: came ? came.innerText.trim() : '', mark: came && came.querySelector('.dir') ? came.querySelector('.dir').getAttribute('aria-label') : '', tip: [...v.querySelectorAll('.lp-n .tipi')].map(b => b.dataset.tip || '').join(' ').split('Not a tested max.').pop().trim(), next: next ? next.innerText.trim() : null };
};
// What the workout asks of its first lift, read off the strip over its sets, in one line: "200 lb for 25+ reps in 3 sets".
// The day is picked by its place in the routine, or with none, the one Today offers; the workout is put away again.
const asked = day => {
  const L = window.__ironlog; L.ui.pages = []; L.ui.tab = 'today'; L.ui.todayDay = null; L.render();
  if (day == null) document.querySelector('#view [data-act="startSession"]').click(); else L.ACT.startSession({ dataset: { day: String(day) } });
  const b = L.state.draft.ex.findIndex(x => x.exId === 'bench'); L.ACT.bOpen({ dataset: { b: String(b) } });
  const t = (document.getElementById('strip-' + b).innerText.match(/Target, (\d[\d.]*\s(?:lb|kg))\s+(?:i\s+)?(\S+)\s+(in \d+ sets|total reps|a set)/) || []);
  const n = L.state.draft.ex[b].sets.filter(x => !x.warm && !x.drop).length;
  L.state.draft = null; L.render();
  // The page says a total over all the sets as "in 3 sets", where the strip says "total reps".
  return t.length ? `${t[1]} for ${t[2]} ${t[3] === 'total reps' ? `reps in ${n} sets` : t[3] === 'a set' ? 'reps a set' : 'reps ' + t[3]}` : null;
};

(async () => {
  const { engine } = require('./h');
  const browser = await engine.launch();
  for (const dark of [false, true]) {
    const T = dark ? ' (dark)' : ' (light)';
    const P = await open(FILE, { browser, touch: true, dark, w: 375, h: 760, clock: '2026-10-11T12:00:00' });
    const ev = (f, a) => P.page.evaluate(f, a);

    // Eight weekly workouts: bench 165 to 200 lb x 8; cable fly 35 lb for 8 to 15; pull-ups BW+5 to BW+40 x 8.
    await ev(() => {
      const L = window.__ironlog; const LB = 0.45359237; const s = L.state; s.settings.onboarded = true; s.settings.unit = 'lb'; s.settings.hidden = [];
      s.bodyweights = [{ id: 'w0', date: '2026-09-01', kg: 180 * LB }];
      s.sessions = [0, 1, 2, 3, 4, 5, 6, 7].map(i => ({ id: 's' + i, date: L.addDays('2026-08-20', i * 7), dayIdx: 0, dayId: null, dayName: 'T', routineId: '', notes: '', ex: [
        { exId: 'bench', rr: [6, 10], sets: [0, 1, 2].map(() => ({ w: (165 + i * 5) * LB, r: 8, rir: 1, done: true })) },
        { exId: 'cableFly', rr: [10, 15], sets: [0, 1].map(() => ({ w: 35 * LB, r: 8 + i, rir: 1, done: true })) },
        { exId: 'pullup', rr: [6, 10], sets: [0, 1].map(() => ({ w: (5 + i * 5) * LB, r: 8, rir: 1, done: true })) }] }));
      s.draft = null; L.state = L.normalize(s); L.invalidate();
    });
    const lift = async id => {
      const o = await ev(liftPage, id);
      return { ...o, ...(await ev(id => { const L = window.__ironlog; const ch = window.Chart && window.Chart.getChart && window.Chart.getChart('chEx'); return { charts: ch ? ch.data.datasets.map(d => d.label) : null, st: L.IDX().exStats[id] }; }, id)) };
    };

    // ---------- 1. A lift's change in the sets lifted ----------
    const b = await lift('bench');
    // The better of its first two workouts (165, 170) and of its last two (195, 200).
    ok(b.head === '170×8 to 200×8' && b.mark === 'Up' && b.tip.startsWith('Up over 7 weeks: 170×8 to 200×8.'), 'bench: "Up over 7 weeks: 170×8 to 200×8", the sets that show it', b.head);
    ok(!/%|Est\. 1RM/.test(b.head) && /About \+[\d.]+% a week, give or take [\d.]+%, by weight and reps over 8 workouts\./.test(b.tip), 'no percentage and no estimate on the line; the weekly rate, with its margin, is behind the i', { head: b.head, tip: b.tip });
    // 5 lb a week on a mean of 182.5 is 2.7% a week.
    ok(Math.abs(+(b.tip.match(/About \+([\d.]+)%/) || [])[1] - 5 / 182.5 * 100) < 0.15, 'and that rate is the 5 lb a week the log holds, 2.7%', b.tip);
    ok(!/in 4 weeks|if it holds/.test(b.head + b.tip), 'no 4-week projection on the headline or its i');
    ok(b.charts && b.charts.length >= 1 && !b.charts.some(l => /trend holds/i.test(l)), 'the chart has no projected line', b.charts);

    // ---------- 2. The next session, the same target the session will show ----------
    const nx = await ev(asked);
    const shown = (await lift('bench')).next;
    ok(shown === asDrawn(nx) && /^200\slb for /.test(shown), 'Next Session says the target the session will show (' + nx + ')', { shown, nx });

    // ---------- 3. An isolation lift and a bodyweight lift show top sets ----------
    const f = await lift('cableFly');
    // The better of the first two (35 x 9) and of the last two (35 x 15).
    ok(f.head === '35×9 to 35×15' && f.mark === 'Up' && f.tip.startsWith('Up over 7 weeks: 35×9 to 35×15.') && !/about \d+\slb/.test(f.head + ' ' + f.tip), 'cable fly: "Up over 7 weeks: 35×9 to 35×15" (no estimate in pounds on an isolation lift)', f.head);
    const p = await lift('pullup');
    ok(p.head === 'BW+10×8 to BW+40×8' && p.mark === 'Up' && /^(Best set [^.]+\. )?Up over 7 weeks: BW\+10×8 to BW\+40×8\./.test(p.tip) && !/about \d+\slb/.test(p.head + ' ' + p.tip), 'pull-ups: top sets with the added load, not pounds of bodyweight', p.head);

    // ---------- 3b. The sets are said only when they agree with the word; pounds only from a 1RM estimate ----------
    const odd = await ev(() => {
      const L = window.__ironlog; const LB = 0.45359237; const s = L.state; const keep = s.sessions;
      // Fly reps falling across sets early on, even later: 29 reps become 37 while the best single set goes 14 to 13.
      const fly = [[14, 8, 7], [14, 9, 7], [13, 10, 8], [13, 10, 9], [12, 11, 11], [12, 12, 11], [12, 12, 12], [13, 12, 12]];
      s.sessions = fly.map((rs, i) => ({ id: 'o' + i, date: L.addDays('2026-08-20', i * 7), dayIdx: 0, dayId: null, dayName: 'T', routineId: '', notes: '', ex: [
        { exId: 'cableFly', rr: [10, 15], sets: rs.map(r => ({ w: 35 * LB, r, rir: 1, done: true })) },
        // Leg press at 16 reps: past 12, so no 1RM estimate.
        { exId: 'legPress', rr: [15, 20], sets: [0, 1, 2].map(() => ({ w: (270 + i * 10) * LB, r: 16, rir: 1, done: true })) }] }));
      L.invalidate(); const head = id => { const x = window.__t.lift(id); return x.came + ' ' + x.tip.split('Not a tested max.').pop().trim(); };
      const o = { fly: head('cableFly'), lp: head('legPress'), flyWord: L.IDX().exStats.cableFly.trend.word, lpBest: L.allTimeBests('legPress').est };
      s.sessions = keep; L.invalidate(); return o;
    });
    ok(odd.flyWord === 'up' && /Up over 7 weeks\./.test(odd.fly) && !/35×1\d to 35×1\d/.test(odd.fly), 'a fly whose best set fell while its sets rose says "Up" with no pair of sets that reads down', odd.fly);
    ok(!odd.lpBest && /Up over 7 weeks: 280×16 to 340×16\./.test(odd.lp) && !/about \d+\slb/.test(odd.lp), 'a leg press at 16 reps shows its top sets (280 to 340), not pounds of a 1RM it does not have', odd.lp);

    // ---------- 3c. Next session follows the day due when one lift sits on two days ----------
    const two = await ev(async () => {
      const L = window.__ironlog; const LB = 0.45359237; const s = L.state; const keepS = s.sessions; const keepR = JSON.parse(JSON.stringify(s.routines));
      const R = L.activeRoutine(); const tr = R.days.map((d, i) => i).filter(i => !R.days[i].rest && R.days[i].items.length); const d1 = R.days[tr[0]], d2 = R.days[tr[1]];
      d1.items[0] = { ...d1.items[0], exId: 'bench', repMin: 3, repMax: 5, sets: 3 }; d2.items[0] = { ...d2.items[0], exId: 'bench', repMin: 8, repMax: 12, sets: 3 };
      const ss = [];
      for (let i = 0; i < 4; i++) {
        ss.push({ id: 'h' + i, date: L.addDays('2026-09-14', i * 7), dayIdx: tr[0], dayId: d1.id, dayName: d1.name, routineId: R.id, notes: '', ex: [{ exId: 'bench', rr: [3, 5], sets: [0, 1, 2].map(() => ({ w: (225 + i * 5) * LB, r: 5, rir: 1, done: true })) }] });
        if (i < 3) ss.push({ id: 'l' + i, date: L.addDays('2026-09-16', i * 7), dayIdx: tr[1], dayId: d2.id, dayName: d2.name, routineId: R.id, notes: '', ex: [{ exId: 'bench', rr: [8, 12], sets: [0, 1, 2].map(() => ({ w: (175 + i * 5) * LB, r: 12, rir: 1, done: true })) }] });
      }
      s.sessions = ss; s.draft = null; L.invalidate();
      window.__keep = { keepS, keepR };
      L.ui.pages = []; L.ui.tab = 'today'; L.ui.todayDay = null; L.render(); document.querySelector('#view [data-act="startSession"]').click(); const due = L.state.draft.dayName; L.state.draft = null; L.render();
      return { due, heavy: d1.name, light: d2.name };
    });
    two.next = (await lift('bench')).next; two.tgt = await ev(asked);
    await ev(() => { const L = window.__ironlog; const s = L.state; s.sessions = window.__keep.keepS; s.routines = window.__keep.keepR; L.invalidate(); L.render(); });
    ok(two.due === two.light && two.tgt && two.next === asDrawn(two.tgt) && /8\+|for 8/.test(two.tgt), 'bench on a 3-5 day and an 8-12 day, the 8-12 day due: Next Session is the target that session shows (' + two.tgt + ')', two);

    // ---------- 3d. A weekly plan: once today's day is logged, the next day with the lift ----------
    const wk = await ev(() => {
      const L = window.__ironlog; const LB = 0.45359237; const s = L.state; const keepS = s.sessions; const keepR = JSON.parse(JSON.stringify(s.routines));
      // The clock is Sunday, Oct 11 (index 6). Bench is heavy (3-5) on Sunday and light (8-12) on Wednesday (index 2).
      const R = L.activeRoutine(); R.schedule = 'weekly'; while (R.days.length < 7) R.days.push({ ...JSON.parse(JSON.stringify(R.days[0])), id: 'pad' + R.days.length, items: [], rest: true });
      R.days = R.days.slice(0, 7); R.days.forEach(d => { d.items = d.items.filter(it => it.exId !== 'bench'); });
      const tpl = keepR.find(r => r.id === R.id).days.find(d => d.items.length).items[0];
      const sun = R.days[6], wed = R.days[2]; sun.rest = false; wed.rest = false;
      sun.items = [{ ...tpl, uid: 'uS', exId: 'bench', repMin: 3, repMax: 5, sets: 3 }]; wed.items = [{ ...tpl, uid: 'uW', exId: 'bench', repMin: 8, repMax: 12, sets: 3 }];
      const ss = [];
      for (let i = 0; i < 3; i++) {
        ss.push({ id: 'ws' + i, date: L.addDays('2026-09-20', i * 7), dayIdx: 6, dayId: sun.id, dayName: sun.name, routineId: R.id, notes: '', ex: [{ exId: 'bench', rr: [3, 5], sets: [0, 1, 2].map(() => ({ w: (225 + i * 5) * LB, r: 5, rir: 1, done: true })) }] });
        ss.push({ id: 'ww' + i, date: L.addDays('2026-09-23', i * 7), dayIdx: 2, dayId: wed.id, dayName: wed.name, routineId: R.id, notes: '', ex: [{ exId: 'bench', rr: [8, 12], sets: [0, 1, 2].map(() => ({ w: (175 + i * 5) * LB, r: 12, rir: 1, done: true })) }] });
      }
      s.sessions = ss; s.draft = null; L.invalidate();
      window.__keep = { keepS, keepR }; window.__day = { sun: sun.id };
      return {};
    });
    wk.before = (await lift('bench')).next;     wk.heavy = await ev(asked, 6);
    await ev(() => {
      const L = window.__ironlog; const LB = 0.45359237; const s = L.state; const R = L.activeRoutine(); const sun = R.days[6];
      s.sessions.push({ id: 'today', date: '2026-10-11', dayIdx: 6, dayId: sun.id, dayName: sun.name, routineId: R.id, notes: '', ex: [{ exId: 'bench', rr: [3, 5], sets: [0, 1, 2].map(() => ({ w: 240 * LB, r: 5, rir: 1, done: true })) }] });
      L.invalidate();
    });
    wk.after = (await lift('bench')).next; wk.light = await ev(asked, 2);
    await ev(() => { const L = window.__ironlog; const s = L.state; s.sessions = window.__keep.keepS; s.routines = window.__keep.keepR; L.invalidate(); L.ui.pages = []; L.render(); });
    ok(wk.heavy !== wk.light && wk.before === asDrawn(wk.heavy) && wk.after === asDrawn(wk.light), 'weekly plan: Sunday\'s heavy target until Sunday is logged, then Wednesday\'s light one', wk);

    // ---------- 4. The workout preview: the target only ----------
    const pv = await ev(() => { const L = window.__ironlog; const R = L.activeRoutine(); const d = R.days.find(x => !x.rest && x.items.length); d.items[0].exId = 'bench'; L.ui.pages = []; L.ui.tab = 'today'; L.ui.todayDay = R.days.indexOf(d); L.render(); document.querySelectorAll('#view details').forEach(x => x.open = true); const sec = document.querySelector('#view [data-sk="today:session"]'); return sec ? sec.innerText : ''; });
    ok(/Barbell Bench Press\n[^\n]*\n200\slb\n25\+ in 3 sets/.test(pv) && !/Est\. 1RM|Top sets/.test(pv), 'the workout preview shows each target, not the trend history', pv.slice(0, 200));

    // ---------- 5. Goals: no weeks, the gap in pounds on a barbell lift ----------
    const g = await ev(() => { const L = window.__ironlog; const LB = 0.45359237; const s = L.state; s.exercises.find(e => e.id === 'bench').goal = { w: 245 * LB, r: 5 }; s.exercises.find(e => e.id === 'cableFly').goal = { w: 50 * LB, r: 12 }; L.invalidate();
      const line = id => { L.ui.tab = 'dash'; L.ui.pages = []; L.render(); L.ACT.liftOpen({ dataset: { ex: id } }); document.querySelectorAll('#view details').forEach(d => d.open = true); return document.querySelector('#view [data-sk="lift:goal"]').innerText.replace(/\s+/g, ' ').trim(); };
      const o = { bench: line('bench'), fly: line('cableFly'), gs: L.goalState('bench') }; return o; });
    // 245 x 5 needs Brzycki 245 x 36/32 = 275.6; the best set is 200 x 8, worth 248.3 by its weight and reps, whatever it was rated.
    // The gap is load for 5 reps: 245 less the 220.7 that 248.3 allows for 5 (x 32/36), so 24 lb; not the 27 between the two estimates.
    const need = brz(245, 5), cur = brz(200, 8), gap = Math.round(245 - cur * 32 / 36);
    ok(g.bench === `Goal 245 lb × 5, ${Math.floor(cur / need * 100)}% there, about ${gap} lb to go ${Math.floor(cur / need * 100)}% there, about ${gap} lb to go. i Change Goal` && g.gs.weeks === undefined, `bench goal: ${Math.floor(cur / need * 100)}% there, about ${gap} lb to go (load for 5 reps), no weeks`, g.bench);
    ok(/^Goal 50\slb × 12, (\d+)% there \1% there\. i Change Goal$/.test(g.fly), 'an isolation goal shows how close, with no pounds of estimate', g.fly);

    // ---------- 6. Stats: no tile or line repeating another ----------
    /* The routine planning what the log does, one session a week (r56.2: with the starter's six a week against the
       log's one, the coach's change is the sessions made, PENDING 338 D, tests/r56-2.js), so the change is the volume
       shortfall these checks are about. Put back after them. */
    const routinesBefore = await ev(() => { const L = window.__ironlog; const s = L.state; const keep = JSON.parse(JSON.stringify({ routines: s.routines, active: s.activeRoutineId }));
      const R0 = L.activeRoutine(); const d0 = JSON.parse(JSON.stringify(R0.days.find(d => !d.rest && d.items.length)));
      s.routines = [...s.routines, { id: 'oneaweek', name: 'One a week', schedule: 'weekly', days: [d0, ...[1, 2, 3, 4, 5, 6].map(i => ({ id: 'oneaweek-r' + i, name: 'Rest', rest: true, items: [] }))] }];
      s.activeRoutineId = 'oneaweek'; L.state = L.normalize(s); L.invalidate(); return keep; });
    /* Since 2.70 (NEW-156) the coach's change is Stats' opening, after the week's word; from 2.90 its own row, the
       lifts it rests on listed in Strength and each muscle's bar in Muscles. */
    const sum = await ev(() => {
      const L = window.__ironlog; L.ui.pages = []; L.ui.tab = 'dash'; L.ui.folds['dash:exercise'] = true; L.ui.folds['dash:volume'] = true; L.render();
      const t = e => (e ? e.textContent : '').replace(/\s+/g, ' ').trim();
      document.querySelectorAll('#view details').forEach(d => d.open = true);
      const up = [...document.querySelectorAll('#sec-exercise .sec-b > button.nav')].filter(e => e.querySelector('.up3')).map(t);
      const focus = () => [t(document.querySelector('#dashSummary > b')), t(document.querySelector('#dashSummary .chg-s')).replace(/\s*i$/, '')].filter(Boolean).join('. ');
      return { up, line: focus(), act: '', muscles: t(document.querySelector('#sec-volume')), coach: L.coach() };
    });
    ok(sum.up.length && sum.up.every(x => !/%/.test(x)), 'Strength lists the lifts up, with no percentages', sum.up);
    const opening = sum.act || sum.line;
    ok(sum.coach.act && sum.coach.act.sec === 'volume' && opening.endsWith(sum.coach.text) && !sum.muscles.includes(sum.coach.text), 'the coach\'s change is the volume shortfall: said once, in the opening; Muscles says its own one thing in its own words', { opening, muscles: sum.muscles, coach: sum.coach.text });
    // Chest over a low band while the coach's change is another muscle's shortfall: its bar reads over.
    const over = await ev(() => { const L = window.__ironlog; const b = L.state.settings.bands; const keep = JSON.parse(JSON.stringify(b)); b.chest = [1, 2]; L.invalidate(); L.ui.tab = 'dash'; L.ui.folds['dash:volume'] = true; L.render();
      const row = [...document.querySelectorAll('#sec-volume .mrow')].find(r => r.children[0] && r.children[0].textContent === 'Chest');
      const chestOver = !!(row && row.querySelector('.fill.over'));
      // No number asked of any muscle: no shortfall, so the coach's change is something else and keeps its own line.
      for (const m of Object.keys(L.ML)) b[m] = [0, 40]; L.invalidate(); L.render(); const c = L.coach();
      const t = e => (e ? e.textContent : '').replace(/\s+/g, ' ').trim();
      const line = [t(document.querySelector('#dashSummary > b')), t(document.querySelector('#dashSummary .chg-s')).replace(/\s*i$/, '')].filter(Boolean).join('. ');
      L.state.settings.bands = keep; L.invalidate(); return { chestOver, c, line }; });
    ok(over.chestOver, 'a muscle above its target reads over on its bar while the coach\'s change is a shortfall', over);
    // A change about one lift is said on its card and in its workout, not as Stats' opening (V, 2026-12-13).
    const oneLift = !!(over.c.act && over.c.act.sec === 'exercise');
    ok(!(over.c.act && over.c.act.sec === 'volume') && (oneLift ? over.line === '' : over.line.endsWith(over.c.text)), 'no shortfall: the coach\'s change is the opening, as with one, unless it is about one lift (' + over.c.text + ')', over);
    await ev(k => { const L = window.__ironlog; const s = L.state; s.routines = k.routines; s.activeRoutineId = k.active; L.state = L.normalize(s); L.invalidate(); L.render(); }, routinesBefore);

    // ---------- 7. Muscles: words and sets, not percentages (Strength Return on Volume cut in 2.90) ----------
    const mu = await ev(() => { const L = window.__ironlog; L.ui.tab = 'dash'; L.render(); document.querySelectorAll('#view details').forEach(d => d.open = true); return (document.getElementById('sec-volume') || {}).innerText || ''; });
    ok(mu && !/[+-]\d+(\.\d)?%/.test(mu) && !/Strength Return on Volume/.test(mu), 'Muscles shows no percentages, and no Strength Return on Volume', mu.slice(0, 300));
    const mt = await ev(() => { const L = window.__ironlog; const sc = L.IDX().scores[0]; return sc ? L.musTrend(sc) : ''; });
    ok(mt && !/%/.test(mt), 'a muscle\'s strength trend in words: ' + mt, mt);

    // ---------- 8. Bodyweight: lb or kg a week ----------
    const bw = await ev(() => {
      const L = window.__ironlog; const LB = 0.45359237; const s = L.state; s.bodyweights = [];
      // 180 lb rising 0.1 lb a day, weighed every other day for 4 weeks: 0.7 lb a week, 0.3 kg, 0.4% of bodyweight.
      for (let i = 0; i <= 28; i += 2) s.bodyweights.push({ id: 'b' + i, date: L.addDays('2026-09-12', i), kg: (180 + i * 0.1) * LB });
      L.invalidate(); L.ui.tab = 'dash'; L.render(); document.querySelectorAll('#view details').forEach(d => d.open = true);
      const said = () => { L.ui.tab = 'dash'; L.render(); document.querySelectorAll('#view details').forEach(d => d.open = true); return (((document.querySelector('#view [data-mkey="body"] .sec-b') || {}).innerText || '').match(/[\d.]+\s(lb|kg) a week, give or take[^\n]*/) || [''])[0]; };
      const stat = said(); s.settings.bwGoalPct = 0.25; const withGoal = said(); s.settings.bwGoalPct = -0.5; const cutting = said(); delete s.settings.bwGoalPct;
      s.settings.unit = 'kg'; const kg = said(); s.settings.unit = 'lb';
      L.ui.tab = 'today'; L.render(); const today = (document.querySelector('#view [data-mkey="body"] .sub') || document.querySelector('#view [data-mkey="body"]') || {}).innerText || '';
      s.bodyweights.push({ id: 'same', date: '2026-10-11', kg: s.bodyweights[s.bodyweights.length - 1].kg }); L.invalidate(); L.render(); document.querySelectorAll('#view details').forEach(d => d.open = true);
      const same = (document.querySelector('#view [data-mkey="body"]') || {}).innerText || '';
      return { stat, withGoal, cutting, kg, today, same, up: !!document.querySelector('#view [data-mkey="body"] .dir') };
    });
    ok(/^0\.7\slb a week, give or take 0\.1\b/.test(bw.stat) && bw.up && !/%/.test(bw.stat), 'Stats: an arrow up, "0.7 lb a week, give or take 0.1", no percentage', bw.stat);
    ok(/^0\.7\slb a week, give or take 0\.1\.? (i )?Goal \+0\.25% a week: on track\./.test(bw.withGoal), 'with a goal set in percent, how the rate stands against it sits beside it', bw.withGoal);
    ok(/Goal -0\.5% a week: above it\./.test(bw.cutting), 'and gaining on a goal to lose reads above it', bw.cutting);
    ok(/^0\.3\skg a week/.test(bw.kg), 'in kg: "0.3 kg a week"', bw.kg);
    ok(/0\.7\slb\sa week/.test(bw.today) && /same as last time/.test(bw.same) && !/−0 since last time/.test(bw.same), 'Today\'s body line in lb a week; an unchanged weigh-in says "same as previous", never "−0"', { today: bw.today, same: bw.same.slice(0, 120) });

    // ---------- 9. No readiness table on Stats (cut in 2.90 as a table few logs could fill); a check-in stays with its session ----------
    const rd = await ev(() => { const L = window.__ironlog; const has = () => { L.ui.tab = 'dash'; L.render(); document.querySelectorAll('#view details').forEach(d => d.open = true); return /Readiness/.test(document.getElementById('view').innerText); };
      const none = has(); L.state.sessions[4].chk = { sleep: 3, energy: 3, joints: 3 }; L.invalidate(); const one = has(); delete L.state.sessions[4].chk; L.invalidate(); return { none, one }; });
    ok(!rd.none && !rd.one, 'Stats shows no readiness table, with or without a check-in answered', rd);

    // ---------- 10. The Guide, 320 px, errors ----------
    const guide = await ev(() => { const L = window.__ironlog; L.openModal({ kind: 'guide' }); const t = document.getElementById('modal').textContent; L.ACT.mClose(); return t; });
    ok(/A Lift on Stats shows its mark and your sets\. Beside an arrow: the better set of its first two workouts, then of its last two, or the weeks when those two don't show the change\./.test(guide) && /there are no predictions/.test(guide) && !/about how many weeks/.test(guide), 'the Guide says changes are in loads and that nothing is predicted' + T);
    await P.page.setViewportSize({ width: 320, height: 640 });
    const narrow = await ev(() => { const L = window.__ironlog; const fits = () => { document.querySelectorAll('#view details').forEach(d => d.open = true); return (document.getElementById('page')||document.documentElement).scrollWidth <= innerWidth; }; L.ui.pages = []; L.ui.tab = 'dash'; L.render(); const tab = fits(); L.ACT.liftOpen({ dataset: { ex: 'bench' } }); return fits() && tab; });
    ok(narrow, 'Stats fits 320 px' + T);
    const errs = P.errors.filter(e => !/favicon/.test(e));
    ok(!errs.length, 'no page errors' + T, errs);
    await P.page.close();
  }
  await browser.close();
  if (fails.length) { console.log(`\n${fails.length} FAILED`); process.exit(1); }
  console.log('\nALL PASS');
})().catch(e => { console.error(e); process.exit(1); });
