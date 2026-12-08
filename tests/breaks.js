// Take a Break (NEW-283; V, 2026-12-06 and 12-07: "one clear button that comprehensively takes care of the rest", a
// break never "counted against me", "easily optionality to carry over or skip a day in a plan", charts that draw a
// deload or an injury apart, and a lifter's asks V passed on: a deload every 4 to 6 weeks asked about, a choice on coming
// back from an injury). A feature suite (CLAUDE.md, Tests): new checks of breaks, skips and the deload ask go here.
// Run on the build before (`node tests/breaks.js /tmp/r131.html`, 2.82) every section fails there.
//   1  Rest days lower what a week asks: the week bar, Today's slots, the streak, adherence and the averages skip them.
//   2  Deload days: a session on one is a deload, marked before or after it was saved; Today starts a deload session.
//   3  Today on a break: the pill in the date line's place; on a rest day Train Anyway, not the big orange start.
//   4  The sheet by taps: the kinds, the calendar, the lengths, the button's words, set, Undo, the list.
//   5  Spans: one over another takes its days; End keeps the days before today; Remove; an older build's marks.
//   6  Skip or carry over on fixed weekdays: the carried-over banner, Skip It, Change's Skip It, Undo; a day just
//      missed still reads missed (a guard).
//   7  A cycle: Skip It moves it on now; rest days hold it.
//   8  An injury: flagged on the body by taps with its note, asked about after its week, Ease Back In or Pick Up
//      Where I Left Off.
//   9  The deload ask after 6 straight weeks of training; Not Now; none with a break planned or a lighter week lately.
//  10  Charts: a deload session drawn apart from the line; a deload week striped and named.
//  11  Stored as normalize keeps it: checked, sorted, in one key order, absent when none.
//  12  The card and Change: no More Options, the two dropdowns, Change's choices; one line at 320 px.
//  13  The independent review's findings (REV44): each one it confirmed, held.
// BREAKS_ONLY=1,4 runs some sections.
const { open } = require('./h');
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 1500) : ''); } else console.log('ok  ', m); return !!c; };
const FILE = process.argv[2] || 'index.html';
const ONLY = process.env.BREAKS_ONLY ? process.env.BREAKS_ONLY.split(',') : null;
const run = n => !ONLY || ONLY.includes(String(n));
const wait = ms => new Promise(r => setTimeout(r, ms));
const addD = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const WED = '2026-12-09';
const MON = '2026-12-07';

// A routine on fixed weekdays: Mon Chest, Tue Back, Wed Shoulders, Thu Legs, Fri Arms, weekend rest.
const WEEKLY = (() => {
  const it = (u, exId) => [{ uid: u, exId, sets: 3, repMin: 6, repMax: 10, rir: 2, rest: 120, ss: null }];
  return { id: 'R1', name: 'Five Days', schedule: 'weekly', days: [
    { id: 'd1', name: 'Chest', items: it('u1', 'bench') },
    { id: 'd2', name: 'Back', items: it('u2', 'bbRow') },
    { id: 'd3', name: 'Shoulders', items: it('u3', 'ohp') },
    { id: 'd4', name: 'Legs', items: it('u4', 'backSquat') },
    { id: 'd5', name: 'Arms', items: it('u5', 'dbCurl') },
    { id: 'd6', name: 'Rest', rest: true, items: [] },
    { id: 'd7', name: 'Rest', rest: true, items: [] }
  ] };
})();
const CYCLE = {
  id: 'R2', name: 'Cycle', schedule: 'cycle', days: [
    { id: 'c1', name: 'Day A', items: [{ uid: 'v1', exId: 'bench', sets: 3, repMin: 6, repMax: 10, rir: 2, rest: 120, ss: null }] },
    { id: 'c2', name: 'Day B', items: [{ uid: 'v2', exId: 'backSquat', sets: 3, repMin: 6, repMax: 10, rir: 2, rest: 120, ss: null }] },
    { id: 'c3', name: 'Rest', rest: true, items: [] },
    { id: 'c4', name: 'Day C', items: [{ uid: 'v3', exId: 'bbRow', sets: 3, repMin: 6, repMax: 10, rir: 2, rest: 120, ss: null }] }
  ]
};
const LIFT = { 0: 'bench', 1: 'bbRow', 2: 'ohp', 3: 'backSquat', 4: 'dbCurl' };

/* A lifter in lb on the routine given, with sessions [date, dayIdx, lb, reps] (3 sets each, RIR 2), and the settings,
   injuries and deload week given. */
async function lifter({ clock = WED, routine = WEEKLY, sessions = [], settings = {}, injuries = [], deloadWeek = null, w = 390, h = 844 } = {}) {
  const P = await open(FILE, { w, h, clock: clock + 'T10:00:00', rir: 'on' });
  await P.page.evaluate(([routine, sessions, settings, injuries, deloadWeek, LIFT]) => {
    const L = window.__ironlog; const S = L.state; const LB = 0.45359237;
    S.settings.onboarded = true; S.settings.unit = 'lb'; S.settings.autoDone = false;
    Object.assign(S.settings, settings);
    S.routines = [routine]; S.activeRoutineId = routine.id;
    S.sessions = sessions.map(([date, di, lb, reps, marks], i) => {
      const d = routine.days[di];
      const exId = d.items[0].exId;
      return { id: 's' + i, date, t: Date.parse(date + 'T09:00:00Z'), dayIdx: di, dayId: d.id, dayName: d.name, routineId: routine.id, notes: '', ...(marks || {}),
        ex: [{ exId, rr: [6, 10], sets: [0, 1, 2].map(() => ({ w: lb * LB, r: reps, rir: 2, done: true })) }] };
    });
    S.injuries = injuries;
    S.deloadWeek = deloadWeek;
    L.state = L.normalize(S);
    localStorage.setItem(L.KEY + '.installLater', '1'); localStorage.setItem(L.KEY + '.tipWake', '1');
    L.invalidate(); L.saveNow(); L.ui.tab = 'today'; L.render();
  }, [routine, sessions, settings, injuries, deloadWeek, LIFT]);
  await wait(120);
  return P;
}
// Four weeks of the routine done in full, Mondays from `from`: [date, dayIdx, lb, reps].
const fullWeeks = (from, n, skip = () => false) => {
  const out = [];
  for (let k = 0; k < n; k++) for (let di = 0; di < 5; di++) { const d = addD(from, 7 * k + di); if (!skip(d)) out.push([d, di, 100 + 5 * k, 8]); }
  return out;
};
const ev = (P, f, a) => P.page.evaluate(f, a);
const toastText = P => ev(P, () => { const t = document.getElementById('toast'); return t && !t.hidden ? t.innerText.replace(/\s+/g, ' ').trim() : ''; });
const barLabel = (P, d) => ev(P, d => { const b = document.querySelector(`.wkbar .w[data-date="${d}"]`); return b ? { label: b.getAttribute('aria-label'), cls: b.className } : null; }, d);

(async () => {
  if (run(1)) {
    // Mon Dec 7 done; Tue Dec 8 a rest day; the weeks before done in full, but Nov 23 with Mon and Tue rest and three done.
    const sessions = [...fullWeeks('2026-11-09', 4, d => d === '2026-11-23' || d === '2026-11-24'), [MON, 0, 125, 8]];
    const P = await lifter({ sessions, settings: { breaks: [{ k: 'rest', from: '2026-11-23', to: '2026-11-24' }, { k: 'rest', from: '2026-12-08', to: '2026-12-08' }] } });
    const r = await ev(P, () => { const L = window.__ironlog; const a = L.actualAvg4(); return {
      need: L.weekNeed('2026-12-07'), needNov23: L.weekNeed('2026-11-23'), needNov16: L.weekNeed('2026-11-16'),
      streak: L.weekStreak().weeks, slots: (L.weekSlots ? L.weekSlots(L.activeRoutine()) : []).map(x => x.di), rest: L.restDay ? L.restDay('2026-12-08') : null,
      brk: a ? a._brk : null, weeks: a ? a._weeks : null, ring: L.weekStats().planDays }; });
    ok(r.need === 4 && r.ring === 4, '1. a week of five workouts with Tuesday a rest day asks four, and This week says so', r);
    ok(r.needNov23 === 3 && r.needNov16 === 5, '1. a past week with two rest days asks three; one with none asks five', r);
    ok(r.streak === 4, '1. the week with two rest days and its three workouts done keeps the streak: four weeks, not one', r);
    ok(r.rest === true && !r.slots.includes(1), '1. Tuesday is a rest day: no slot for Back this week, so it is neither offered nor missed', r);
    ok(r.brk === 1, '1. the weekly averages leave out the week with rest days, as a lighter week', r);
    const tue = await barLabel(P, '2026-12-08');
    ok(tue && /rest day/.test(tue.label) && !/\bmiss\b/.test(tue.cls) && /\brest\b/.test(tue.cls), "1. the week bar's Tuesday reads rest, not missed", tue);
    // A whole week of rest is a rest week: the streak passes over it, This week says so.
    await ev(P, () => { const L = window.__ironlog; L.state.settings.breaks = [{ k: 'rest', from: '2026-12-07', to: '2026-12-13' }]; L.invalidate(); L.render(); });
    const rw = await ev(P, () => { const L = window.__ironlog; return { rest: L.isRestWeek('2026-12-07'), need: L.weekNeed('2026-12-07'), wk: L.weekStats().rest, coach: L.coach().text }; });
    ok(rw.rest && rw.need === 0 && rw.wk && /^Rest week/.test(rw.coach), '1. seven rest days are a rest week: nothing asked, This week and the coach say so', rw);
    ok(!P.errors.length, '1. no page error', P.errors);
    await P.ctx.close();
  }

  if (run(2)) {
    // Bench on Mondays at 200 x 8; the Monday of Nov 23 at 170, marked a deload after it was saved.
    const sessions = [['2026-11-02', 0, 200, 8], ['2026-11-09', 0, 200, 8], ['2026-11-16', 0, 200, 8], ['2026-11-23', 0, 170, 8], ['2026-11-30', 0, 205, 8]];
    const P = await lifter({ sessions, settings: { breaks: [{ k: 'deload', from: '2026-11-23', to: '2026-11-29' }, { k: 'deload', from: MON, to: '2026-12-13' }] } });
    const r = await ev(P, () => { const L = window.__ironlog; const x = (L.IDX().byEx.bench || []).find(q => q.date === '2026-11-23'); return { deload: x ? x.deload : null, today: L.deloadToday() }; });
    ok(r.deload === true, '2. a session on a day marked a deload afterwards is read as a deload: out of its trend and its target', r);
    ok(r.today === true, '2. today is a deload day', r);
    const card = await ev(P, () => ({ pill: (document.querySelector('#view .hero .kpill') || {}).innerText || '', start: (document.querySelector('#view .hero [data-act="startSession"]') || {}).innerText || '', primary: !!document.querySelector('#view .hero [data-act="startSession"].primary') }));
    ok(/^Deload · Day 3\/7$/i.test(card.pill.trim()) && /^Start Deload Session$/i.test(card.start.trim()) && card.primary, "2. Today's card: the Deload pill, day 3 of 7, and Start Deload Session", card);
    await P.page.click('#view .hero [data-act="startSession"]'); await wait(200);
    const d = await ev(P, () => { const D = window.__ironlog.state.draft; return D ? { deload: D.deload, sets: D.ex.map(b => b.sets.length) } : null; });
    ok(d && d.deload === true && d.sets.every(n => n === 2), "2. it starts a deload session: half the sets, rounded up", d);
    ok(!P.errors.length, '2. no page error', P.errors);
    await P.ctx.close();
  }

  if (run(3)) {
    const P = await lifter({ sessions: fullWeeks('2026-11-16', 3), settings: { breaks: [{ k: 'rest', from: WED, to: WED }] } });
    const card = await ev(P, () => { const h = document.querySelector('#view .hero'); const b = h && h.querySelector('[data-act="startSession"]'); return { pill: (h.querySelector('.kpill') || {}).innerText || '', resting: h.classList.contains('resting'), start: b ? b.innerText.trim() : '', primary: !!(b && b.classList.contains('primary')), coach: window.__ironlog.coach().text }; });
    ok(/^Rest · Today$/i.test(card.pill.trim()) && card.resting, '3. a rest day: the Rest pill in the date line\'s place, the workout greyed', card);
    ok(/^Train Anyway$/i.test(card.start) && !card.primary, '3. its start is Train Anyway, not the big orange one', card);
    ok(/^Resting through Dec 9\.$/.test(card.coach), '3. the coach says the rest and its last day', card);
    await P.ctx.close();
  }

  if (run(4)) {
    const P = await lifter({ sessions: fullWeeks('2026-11-16', 3) });
    await P.page.click('#view [data-act="brkOpen"]'); await wait(150);
    const s0 = await ev(P, () => { const m = document.querySelector('#modal .sheet.brk'); return m ? { tiles: [...m.querySelectorAll('.brk-tile')].map(t => t.querySelector('b').innerText + ':' + t.getAttribute('aria-checked')), go: m.querySelector('[data-act="brkGo"]').innerText.trim(), days: m.querySelectorAll('.brk-d').length, ok: (m.querySelector('.brk-ok') || {}).innerText } : null; });
    ok(s0 && s0.tiles.join('|') === 'Deload:true|Rest:false|Injury:false' && s0.go === 'Start 7-Day Deload' && s0.days === 14 && /Doesn.t count against your stats/.test(s0.ok), '4. Take a Break opens on Deload, today for a week, on a two-week calendar', s0);
    const go = () => ev(P, () => document.querySelector('#modal [data-act="brkGo"]').innerText.trim());
    await P.page.click('#modal [data-act="brkKind"][data-k="rest"]');
    ok((await go()) === 'Start 7-Day Rest', '4. Rest: Start 7-Day Rest', await go());
    await P.page.click('#modal [data-act="brkDay"][data-d="2026-12-14"]');
    ok((await go()) === 'Plan 7-Day Rest', '4. a day ahead tapped starts it there, its length kept: Plan 7-Day Rest', await go());
    await P.page.click('#modal [data-act="brkDay"][data-d="2026-12-16"]');
    ok((await go()) === 'Plan 3-Day Rest', '4. the next day tapped ends it there: Plan 3-Day Rest', await go());
    await P.page.click('#modal [data-act="brkLen"][data-n="14"]');
    ok((await go()) === 'Plan 14-Day Rest', '4. 2 Weeks: Plan 14-Day Rest', await go());
    await P.page.click('#modal [data-act="brkGo"]'); await wait(200);
    const set = await ev(P, () => JSON.stringify(window.__ironlog.state.settings.breaks));
    const tt = await toastText(P);
    ok(set === JSON.stringify([{ k: 'rest', from: '2026-12-14', to: '2026-12-27' }]) && /^Rest set: Dec 14 to Dec 27\./.test(tt), '4. set: the rest from Dec 14 to Dec 27, said in a toast with Undo', { set, tt });
    await P.page.click('#toast [data-act="undo"]'); await wait(200);
    ok(await ev(P, () => window.__ironlog.state.settings.breaks === undefined), '4. Undo takes it back off');
    // Past days, after the fact: the calendar goes back four weeks and no further.
    await P.page.click('#view [data-act="brkOpen"]'); await wait(150);
    for (let k = 0; k < 6; k++) { const dis = await ev(P, () => document.querySelector('#modal [data-act="brkWk"][data-n="-1"]').disabled); if (dis) break; await P.page.click('#modal [data-act="brkWk"][data-n="-1"]'); await wait(60); }
    const wk = await ev(P, () => window.__ironlog.ui.modal.wk);
    ok(wk === '2026-11-09', '4. the calendar goes back four weeks to mark a break after the fact', wk);
    await P.page.click('#modal [data-act="brkDay"][data-d="2026-11-16"]');
    await P.page.click('#modal [data-act="brkDay"][data-d="2026-11-18"]');
    ok((await go()) === 'Mark 3-Day Deload', '4. days past: Mark 3-Day Deload', await go());
    ok(!P.errors.length, '4. no page error', P.errors);
    await P.ctx.close();
  }

  if (run(5)) {
    const P = await lifter({ settings: { breaks: [{ k: 'deload', from: MON, to: '2026-12-13' }] } });
    await P.page.click('#view [data-act="brkOpen"]'); await wait(150);
    await P.page.click('#modal [data-act="brkKind"][data-k="rest"]');
    await P.page.click('#modal [data-act="brkDay"][data-d="2026-12-10"]');
    await P.page.click('#modal [data-act="brkDay"][data-d="2026-12-11"]');
    await P.page.click('#modal [data-act="brkGo"]'); await wait(150);
    const b1 = await ev(P, () => JSON.stringify(window.__ironlog.state.settings.breaks));
    ok(b1 === JSON.stringify([{ k: 'deload', from: MON, to: '2026-12-09' }, { k: 'rest', from: '2026-12-10', to: '2026-12-11' }, { k: 'deload', from: '2026-12-12', to: '2026-12-13' }]), '5. a rest set over a deload takes its days: the deload split around it', b1);
    await ev(P, () => { const L = window.__ironlog; L.state.settings.breaks = [{ k: 'deload', from: '2026-12-07', to: '2026-12-13' }, { k: 'rest', from: '2026-12-21', to: '2026-12-27' }]; L.invalidate(); L.render(); });
    await P.page.click('#view [data-act="brkOpen"]'); await wait(150);
    const rows = await ev(P, () => [...document.querySelectorAll('#modal .brk-rows li')].map(li => li.innerText.replace(/\s+/g, ' ').trim()));
    ok(rows.length === 2 && /^Deload Dec 7 to Dec 13 · day 3 of 7 End$/.test(rows[0]) && /^Rest Dec 21 to Dec 27 Remove$/.test(rows[1]), '5. On and Planned lists each with End or Remove', rows);
    await P.page.click('#modal .brk-rows li:first-child [data-act="brkEnd"]'); await wait(150);
    ok(await ev(P, () => JSON.stringify(window.__ironlog.state.settings.breaks)) === JSON.stringify([{ k: 'deload', from: MON, to: '2026-12-08' }, { k: 'rest', from: '2026-12-21', to: '2026-12-27' }]), '5. End keeps the days before today and lets today go');
    await P.page.click('#modal .brk-rows [data-act="brkEnd"][data-k="rest"]'); await wait(150);
    ok(await ev(P, () => JSON.stringify(window.__ironlog.state.settings.breaks)) === JSON.stringify([{ k: 'deload', from: MON, to: '2026-12-08' }]), '5. Remove takes a break not begun');
    await P.ctx.close();
    // An older build's rest week and deload week read as spans, ended the same way.
    const Q = await lifter({ settings: { restWeeks: ['2026-11-30', '2026-12-07'] }, deloadWeek: null });
    const q = await ev(Q, () => { const L = window.__ironlog; return { rest: L.restDay('2026-12-09'), need: L.weekNeed('2026-12-07') }; });
    ok(q.rest === true && q.need === 0, "5. an older build's rest week is seven rest days", q);
    await Q.page.click('#view [data-act="brkOpen"]'); await wait(150);
    await Q.page.click('#modal .brk-rows [data-act="brkEnd"]'); await wait(150);
    const q2 = await ev(Q, () => { const s = window.__ironlog.state.settings; return { rw: s.restWeeks, b: s.breaks }; });
    ok(JSON.stringify(q2) === JSON.stringify({ rw: ['2026-11-30'], b: [{ k: 'rest', from: MON, to: '2026-12-08' }] }), "5. ending it takes the week's mark off and keeps its days before today as the lifter's own", q2);
    await Q.ctx.close();
    const R = await lifter({ deloadWeek: MON });
    ok(await ev(R, () => window.__ironlog.deloadToday()), "5. an older build's deload week is this week's deload");
    await R.ctx.close();
  }

  if (run(6)) {
    // Monday's Chest done, Tuesday's Back not: Wednesday's card carries Back over.
    const P = await lifter({ sessions: [...fullWeeks('2026-11-16', 3), [MON, 0, 120, 8]] });
    const c0 = await ev(P, () => { const h = document.querySelector('#view .hero'); return { h2: h.querySelector('h2').innerText, ban: (h.querySelector('.kban') || {}).innerText || '', skip: !!h.querySelector('.kban [data-act="skipIt"]'), own: (h.querySelector('.kban [data-act="todayOwn"]') || {}).innerText || '' }; });
    ok(/^back$/i.test(c0.h2) && /Carried over from Tue/.test(c0.ban) && c0.skip && /^Do Shoulders Instead$/.test(c0.own.trim()), "6. Tuesday's Back carried over to Wednesday, with Skip It and Do Shoulders Instead", c0);
    await P.page.click('#view .kban [data-act="skipIt"]'); await wait(200);
    // The skip as stored, with when it was skipped (a time) set aside.
    const c1 = await ev(P, () => { const L = window.__ironlog; const t = (L.state.settings.breaks || []).map(b => b.t); return { b: JSON.stringify((L.state.settings.breaks || []).map(({ t: _t, ...b }) => b)), t: t.every(x => Number.isInteger(x) && x > 0), need: L.weekNeed('2026-12-07'), h2: document.querySelector('#view .hero h2').innerText }; });
    const tt = await toastText(P);
    ok(c1.b === JSON.stringify([{ k: 'skip', on: '2026-12-08', r: 'R1', day: 'd2' }]) && c1.t && c1.need === 4 && /^shoulders$/i.test(c1.h2) && /^Back skipped\./.test(tt), "6. Skip It: Back is not owed this week, the week asks four, and the card moves on to today's Shoulders", { c1, tt });
    const tue = await barLabel(P, '2026-12-08');
    ok(tue && /Back, skipped/.test(tue.label) && !/\bmiss\b/.test(tue.cls), "6. the week bar's Tuesday says skipped, not missed", tue);
    await P.page.click('#toast [data-act="undo"]'); await wait(200);
    ok(await ev(P, () => window.__ironlog.state.settings.breaks === undefined && /back/i.test(document.querySelector('#view .hero h2').innerText)), '6. Undo carries Back over again');
    // Change's Skip It, on the workout the card shows.
    await P.page.click('#view [data-act="startAltOpen"]'); await wait(150);
    const opts = await ev(P, () => [...document.querySelectorAll('#modal .ob-opt b')].map(b => b.innerText));
    ok(JSON.stringify(opts) === JSON.stringify(['Short on Time', 'Limited Equipment', 'Pick for Me', 'Blank Session', 'Skip It', 'Log Cardio']), "6. Change's choices: no Lighter Day (it is Take a Break's 1-day deload); Limited Equipment, Skip It and Log Cardio here", opts);
    await P.page.click('#modal .ob-opt[data-go="skipIt"]'); await wait(200);
    ok(await ev(P, () => window.__ironlog.weekNeed('2026-12-07') === 4), "6. Change's Skip It lets the card's workout go the same way");
    await P.ctx.close();
    // A day just missed, not skipped, still reads missed once it is past (a guard: carry over is the default).
    const Q = await lifter({ clock: '2026-12-10', sessions: [...fullWeeks('2026-11-16', 3), [MON, 0, 120, 8], ['2026-12-09', 2, 95, 8]] });
    const tue2 = await barLabel(Q, '2026-12-08');
    ok(tue2 && /\bmiss\b/.test(tue2.cls) && /Back, missed/.test(tue2.label), '6. a day missed and not skipped still reads missed (a guard)', tue2);
    await Q.ctx.close();
  }

  if (run(7)) {
    const P = await lifter({ routine: CYCLE, sessions: [[MON, 0, 100, 8]] });
    const n0 = await ev(P, () => window.__ironlog.cycleState(window.__ironlog.activeRoutine()).next);
    await P.page.click('#view [data-act="startAltOpen"]'); await wait(150);
    const sub = await ev(P, () => { const b = document.querySelector('#modal .ob-opt[data-go="skipIt"] span'); return b ? b.innerText : ''; });
    ok(n0 === 1 && /^On to Day C$/.test(sub), "7. a cycle on Day B: Change's Skip It says the next one, Day C", { n0, sub });
    await P.page.click('#modal .ob-opt[data-go="skipIt"]'); await wait(200);
    const c = await ev(P, () => { const L = window.__ironlog; return { next: L.cycleState(L.activeRoutine()).next, h2: document.querySelector('#view .hero h2').innerText }; });
    ok(c.next === 3 && /^day c$/i.test(c.h2), '7. skipped, the cycle moves on now: Day C is ready today', c);
    await ev(P, () => { const L = window.__ironlog; L.ACT.undo(); L.state.settings.breaks = [{ k: 'rest', from: '2026-12-10', to: '2026-12-11' }]; L.invalidate(); L.render(); });
    const pa = await ev(P, () => { const L = window.__ironlog; const p = L.planAhead('2026-12-14'); return Object.fromEntries(Object.entries(p).map(([d, v]) => [d, v.day.name])); });
    ok(!pa['2026-12-10'] && !pa['2026-12-11'] && pa['2026-12-12'] && pa['2026-12-12'] === 'Rest', '7. rest days hold a cycle: nothing on them, and it goes on after them where it stood', pa);
    ok(!P.errors.length, '7. no page error', P.errors);
    await P.ctx.close();
  }

  if (run(8)) {
    const P = await lifter({ sessions: fullWeeks('2026-11-16', 3) });
    await P.page.click('#view [data-act="brkOpen"]'); await wait(150);
    await P.page.click('#modal [data-act="brkKind"][data-k="injury"]');
    await P.page.click('#modal .brk-j.j-knl');
    await P.page.click('#modal [data-act="brkInjLen"][data-n="7"]');
    const s = await ev(P, () => { const m = document.querySelector('#modal .sheet.brk'); return { who: m.querySelector('.brk-who b').innerText, knee: m.querySelector('.brk-j.j-knl').getAttribute('aria-pressed'), note: [...m.querySelectorAll('p.small')].map(p => p.innerText).join(' | '), go: m.querySelector('[data-act="brkGo"]').innerText.trim() }; });
    ok(s.who === 'Knee' && s.knee === 'true' && /Asks how you are on Dec 16/.test(s.note) && s.go === 'Flag Knee', '8. the knee tapped on the body, for a week: Flag Knee, asked about on Dec 16', s);
    // A note typed, then a length tapped (the sheet drawn again keeps it), as the injury sheet before 2.83 took one (NEW-287).
    await P.page.click('#modal [data-act="brkInjLen"][data-n="14"]'); await P.page.fill('#injNote', 'left knee, squats only');
    await P.page.click('#modal [data-act="brkInjLen"][data-n="7"]'); await wait(60);
    const kept = await ev(P, () => (document.getElementById('injNote') || {}).value);
    await P.page.click('#modal [data-act="brkGo"]'); await wait(150);
    const inj = await ev(P, () => window.__ironlog.state.injuries.map(x => ({ m: x.m, note: x.note, date: x.date, ask: x.ask })));
    ok(kept === 'left knee, squats only' && JSON.stringify(inj) === JSON.stringify([{ m: 'j_knee', note: 'left knee, squats only', date: WED, ask: '2026-12-16' }]), '8. flagged from today with its note, asked about a week on', { kept, inj });
    await P.page.click('#view [data-act="brkOpen"]'); await wait(150);
    const listed = await ev(P, () => ([...document.querySelectorAll('#modal .brk-rows li.k-inj small')].map(x => x.innerText)));
    ok(listed.length === 1 && /left knee, squats only/.test(listed[0]), "8. On and Planned shows the knee with its note", listed);
    await ev(P, () => window.__ironlog.ACT.mClose());
    await P.ctx.close();
    // A week on: Today asks; Clear It; Ease Back In.
    const Q = await lifter({ clock: '2026-12-16', sessions: fullWeeks('2026-11-16', 3), injuries: [{ id: 'j1', m: 'j_knee', note: '', date: WED, ask: '2026-12-16' }] });
    const ban = await ev(Q, () => (document.querySelector('#view .hero .kban.k-inj') || {}).innerText || '');
    ok(/Knee/.test(ban) && /Ready to come back\?/.test(ban), '8. a week on, the card asks about the knee', ban);
    await Q.page.click('#view .kban [data-act="injClear"]'); await wait(150);
    const sh = await ev(Q, () => [...document.querySelectorAll('#modal .brk-pk b')].map(b => b.innerText));
    ok(JSON.stringify(sh) === JSON.stringify(['Ease Back In', 'Pick Up Where I Left Off']), '8. the one ask: Ease Back In or Pick Up Where I Left Off', sh);
    await Q.page.click('#modal [data-how="ease"]'); await wait(150);
    const q = await ev(Q, () => { const L = window.__ironlog; return { inj: L.state.injuries.length, ease: L.state.settings.ease }; });
    ok(q.inj === 0 && JSON.stringify(q.ease) === JSON.stringify([{ m: 'j_knee', on: '2026-12-16' }]), '8. Ease Back In clears the knee and eases its lifts back', q);
    await ev(Q, () => { const L = window.__ironlog; L.ui.todayDay = 3; L.render(); });
    await Q.page.click('#view .hero [data-act="startSession"]'); await wait(200);
    const b = await ev(Q, () => { const D = window.__ironlog.state.draft; const x = D && D.ex.find(q => q.exId === 'backSquat'); return x ? { light: !!x.light, sets: x.sets.length } : null; });
    ok(b && b.light && b.sets === 2, "8. the knee's lift, the squat, comes back lighter: half its sets at about 90%", b);
    await Q.ctx.close();
    // Pick Up Where I Left Off: no ease, the targets as before.
    const R = await lifter({ clock: '2026-12-16', sessions: fullWeeks('2026-11-16', 3), injuries: [{ id: 'j1', m: 'j_knee', note: '', date: WED, ask: '2026-12-16' }] });
    await R.page.click('#view .kban [data-act="injClear"]'); await wait(150);
    await R.page.click('#modal [data-how="pick"]'); await wait(150);
    ok(await ev(R, () => window.__ironlog.state.injuries.length === 0 && window.__ironlog.state.settings.ease === undefined), '8. Pick Up Where I Left Off clears it with nothing eased');
    await R.ctx.close();
  }

  if (run(9)) {
    // Seven weeks done in full, and this week's Monday and Tuesday, so nothing is carried over to ask first.
    const done = [...fullWeeks('2026-10-19', 7), [MON, 0, 140, 8], ['2026-12-08', 1, 140, 8]];
    const P = await lifter({ sessions: done });
    const ban = await ev(P, () => (document.querySelector('#view .hero .kban.k-deload') || {}).innerText || '');
    ok(/Deload due/.test(ban) && /7 straight weeks of training/.test(ban), '9. after seven straight weeks of training the card asks about a deload', ban);
    await P.page.click('#view .kban [data-act="brkOpen"]'); await wait(150);
    ok(await ev(P, () => { const m = window.__ironlog.ui.modal; return !!m && m.kind === 'brk' && m.k === 'deload'; }), '9. Plan opens Take a Break on a deload');
    await ev(P, () => window.__ironlog.ACT.mClose());
    await P.page.click('#view .kban [data-act="deloadAskNo"]'); await wait(150);
    ok(await ev(P, () => !document.querySelector('#view .kban')), '9. Not Now puts it off');
    await ev(P, () => { const L = window.__ironlog; L.render(); });
    ok(await ev(P, () => !document.querySelector('#view .kban')), '9. and it stays off for this run of weeks');
    await P.ctx.close();
    const Q = await lifter({ sessions: done, settings: { breaks: [{ k: 'deload', from: '2026-12-14', to: '2026-12-20' }] } });
    ok(await ev(Q, () => !document.querySelector('#view .kban') && window.__ironlog.deloadDue() === null), '9. none with a deload planned');
    await Q.ctx.close();
    const R = await lifter({ sessions: done, settings: { breaks: [{ k: 'rest', from: '2026-11-16', to: '2026-11-22' }] } });
    ok(await ev(R, () => window.__ironlog.deloadDue() === null), '9. none two weeks after a rest week');
    await R.ctx.close();
  }

  if (run(10)) {
    const sessions = [['2026-10-26', 0, 200, 8], ['2026-11-02', 0, 200, 8], ['2026-11-09', 0, 205, 8], ['2026-11-16', 0, 205, 8], ['2026-11-23', 0, 170, 8], ['2026-11-30', 0, 210, 8]];
    const P = await lifter({ sessions, settings: { breaks: [{ k: 'deload', from: '2026-11-23', to: '2026-11-29' }] } });
    await ev(P, () => { const L = window.__ironlog; L.ui.tab = 'dash'; L.ui.dashEx = 'bench'; L.ui.folds['dash:lifts'] = true; L.render(); });
    await wait(300);
    await P.page.locator('summary', { hasText: /^Lifts/ }).first().click().catch(() => {});
    await wait(600);
    const c = await ev(P, () => { const ch = window.Chart && window.Chart.getChart('chEx'); return ch ? ch.data.datasets.map(d => ({ label: d.label, n: d.data.length, line: d.showLine !== false })) : null; });
    ok(c && c[0].n === 5 && c[1] && c[1].label === 'Deload' && c[1].n === 1 && c[1].line === false, "10. the lift chart's line joins the five sessions around the deload, which is a point of its own", c);
    await ev(P, () => { const L = window.__ironlog; L.ui.volMode = 'trend'; L.ui.dashMuscle = 'chest'; L.render(); });
    await P.page.locator('summary', { hasText: /^Volume/ }).first().click().catch(() => {});
    await wait(600);
    const v = await ev(P, () => { const ch = window.Chart && window.Chart.getChart('chMuscle'); if (!ch) return null; const i = ch.data.labels.findIndex(l => Array.isArray(l) && l.includes('Deload')); return { i, pat: i >= 0 && typeof ch.data.datasets[0].backgroundColor[i] === 'object', plain: typeof ch.data.datasets[0].backgroundColor[i - 1] === 'string' }; });
    ok(v && v.i >= 0 && v.pat && v.plain, "10. the weekly sets chart stripes the deload week and names it under its date", v);
    ok(!P.errors.length, '10. no page error', P.errors);
    await P.ctx.close();
  }

  if (run(11)) {
    const P = await lifter();
    const r = await ev(P, () => { const L = window.__ironlog; const S = JSON.parse(JSON.stringify(L.state));
      S.settings.breaks = [{ k: 'rest', from: '2026-12-10', to: '2026-12-08' }, { to: '2026-12-13', k: 'deload', from: '2026-12-07', x: 1 }, { day: 'd2', k: 'skip', part: 2, r: 'R1', on: '2026-12-08', t: 1765220000000 }, { k: 'skip', on: '2026-12-09', r: 'R1', day: 'd3' }, { k: 'nope' }];
      S.settings.ease = [{ m: 'j_knee', on: '2026-12-01' }, { m: 'nope', on: '2026-12-01' }];
      S.injuries = [{ id: 'a', m: 'j_hip', note: '', date: '2026-12-01', ask: '2026-12-08' }, { id: 'b', m: 'j_knee', note: '', date: '2026-12-01', ask: 'soon' }];
      const n = L.normalize(S); const e = L.normalize(JSON.parse(JSON.stringify(L.state)));
      return { b: JSON.stringify(n.settings.breaks), ease: JSON.stringify(n.settings.ease), inj: n.injuries.map(x => x.ask || null), none: 'breaks' in e.settings || 'ease' in e.settings };
    });
    ok(r.b === JSON.stringify([{ k: 'deload', from: '2026-12-07', to: '2026-12-13' }, { k: 'skip', on: '2026-12-08', r: 'R1', day: 'd2', part: 2, t: 1765220000000 }]), '11. breaks kept checked, sorted and in one key order; a span ending before it starts, a skip without the moment it was made (every skip the app makes has it) and an unknown kind dropped', r.b);
    ok(r.ease === JSON.stringify([{ m: 'j_knee', on: '2026-12-01' }]), '11. ease kept for a muscle or a joint only', r.ease);
    ok(JSON.stringify(r.inj) === JSON.stringify(['2026-12-08', null]) && r.none === false, "11. an injury's ask kept as a date, else absent; a log with no breaks has neither setting", r);
    await P.ctx.close();
  }

  if (run(12)) {
    for (const w of [390, 375, 320]) {
      const P = await lifter({ w, h: 760, sessions: fullWeeks('2026-11-16', 3) });
      const r = await ev(P, () => { const h = document.querySelector('#view .hero'); const row = h.querySelector('[data-act="brkOpen"]').parentElement; const rs = [...row.children].map(c => c.getBoundingClientRect()); const cg = parseFloat(getComputedStyle(row).columnGap) || 0; const gap = row.getBoundingClientRect().width - rs.reduce((a, x) => a + x.width, 0) - cg * (rs.length - 1); return {
        more: !!document.querySelector('[data-act="heroMore"]') || /More Options/.test(h.innerText), dd: [...row.querySelectorAll('.dd')].map(b => b.innerText.trim() + (b.querySelector('svg.ddt') ? '▾' : '')),
        // On one line: every button's height overlaps every other's; and room to spare at the row's end for a browser
        // that draws the words a little wider (WebKit, another build of Chromium).
        oneLine: Math.max(...rs.map(x => x.top)) < Math.min(...rs.map(x => x.bottom)), spare: Math.round(gap), wide: document.documentElement.scrollWidth > window.innerWidth }; });
      ok(!r.more && JSON.stringify(r.dd) === JSON.stringify(['Change▾', 'Take a Break▾']), `12. ${w} px: no More Options; Change and Take a Break, each with its triangle`, r);
      ok(r.oneLine && !r.wide && r.spare >= 12, `12. ${w} px: the card's buttons on one line, nothing sideways, 12 px to spare`, r);
      ok(!P.errors.length, `12. ${w} px: no page error`, P.errors);
      await P.ctx.close();
    }
  }

  /* 13. The independent review of 2.82 and 2.83 (REV44), each finding it confirmed and the fix holds; each check fails
     on a422d6a. */
  if (run(13)) {
    const finish = P => ev(P, () => { const L = window.__ironlog; const d = L.state.draft; d.ex.forEach(b => b.sets.forEach(x => { x.r = 8; x.done = true; if (x.w == null) x.w = b.sw || 40; })); d._rampAsked = true; d._leftAsked = true; L.ACT.finishNow(); if (L.ui.modal) L.ACT.mClose(); });
    const card = P => ev(P, () => { const h = document.querySelector('#view .hero'); return { h2: ((h.querySelector('h2') || {}).textContent || '').trim(), note: ((h.querySelector('.hero-note') || {}).textContent || '').replace(/\s+/g, ' ').trim(), ban: ((h.querySelector('.kban') || {}).textContent || '').trim(), sub: ((h.querySelector('h2 + p') || {}).textContent || '').replace(/\s+/g, ' ').trim() }; });
    // REV44-6: a cycle, Day A next; Skip It, then Day B done the same day: Day C is next, Day A said as skipped.
    let P = await lifter({ routine: CYCLE, sessions: [[addD(WED, -2), 3, 100, 8]] });
    await P.page.click('#view .hero [data-act="startAltOpen"]'); await wait(120);
    await P.page.click('#modal [data-act="altGo"][data-go="skipIt"]'); await wait(150);
    const c0 = await card(P);
    await P.page.click('#view .hero [data-act="startSession"]'); await wait(200); await finish(P); await wait(200);
    const c1 = await card(P);
    const strip = await ev(P, () => [...document.querySelectorAll('#view .cyc .c')].map(e => e.getAttribute('data-tip')));
    ok(c0.h2 === 'Day B' && /Day 1 skipped today\./.test(c0.note) && c1.h2 === 'Day C' && /Day A, skipped this round/.test(strip.join('|')), '13. REV44-6: on a cycle, Skip It then the next workout done that day: Day C is next, and Day A reads skipped, not done', { c0, c1, strip });
    await P.ctx.close();
    // REV44-7: Wed Dec 16 opened ahead; Skip It skips that day, not this week's Wednesday.
    P = await lifter({ sessions: [[MON, 0, 100, 8], ['2026-12-08', 1, 100, 8]] });
    await ev(P, () => { const L = window.__ironlog; L.ui.todayDay = 2; L.ui.todayAt = { d: '2026-12-16', di: 2 }; L.render(); }); await wait(100);
    await P.page.click('#view .hero [data-act="startAltOpen"]'); await wait(120);
    await P.page.click('#modal [data-act="altGo"][data-go="skipIt"]'); await wait(150);
    let r = await ev(P, () => { const L = window.__ironlog; return { skips: (L.state.settings.breaks || []).filter(b => b.k === 'skip').map(b => b.on), now: L.weekNeed('2026-12-07'), next: L.weekNeed('2026-12-14') }; });
    const t7 = await toastText(P);
    ok(JSON.stringify(r.skips) === '["2026-12-16"]' && r.now === 5 && r.next === 4 && /^Shoulders on Dec 16 skipped\./.test(t7), '13. REV44-7: Skip It on a day opened ahead skips that day: this week still asks 5, the week of Dec 14 asks 4', { r, t7 });
    await P.ctx.close();
    // REV44-14: Wednesday, Mon and Tue done; today's Shoulders skipped: the card moves on to Legs.
    P = await lifter({ sessions: [[MON, 0, 100, 8], ['2026-12-08', 1, 100, 8]] });
    await P.page.click('#view .hero [data-act="startAltOpen"]'); await wait(120);
    await P.page.click('#modal [data-act="altGo"][data-go="skipIt"]'); await wait(150);
    const c14 = await card(P);
    ok(c14.h2 === 'Legs' && /^Shoulders skipped\. Next up: Legs, planned Thu\./.test(c14.note), "13. REV44-14: today's own workout skipped: the card moves on to Legs and says Shoulders was skipped", c14);
    await P.ctx.close();
    // REV44-11: Freestyle, Mon and Tue of the routine not done: nothing is carried over on the Blank Session card.
    P = await lifter({ settings: { todayStart: 'free' } });
    const c11 = await card(P);
    ok(c11.h2 === 'Blank Session' && !/Carried over/.test(c11.ban), '13. REV44-11: Freestyle follows no routine, so its card carries nothing over', c11);
    await P.ctx.close();
    // REV44-17: a knee flagged since Nov 20 with a note, flagged again for a week: its first day and note kept.
    const flagKnee = async P => { await ev(P, () => window.__ironlog.ACT.brkOpen({ dataset: { k: 'injury' } })); await wait(120);
      await P.page.click('#modal .brk-j.j-knl'); await P.page.click('#modal [data-act="brkInjLen"][data-n="7"]'); await P.page.click('#modal [data-act="brkGo"]'); await wait(150); };
    const knee = P => ev(P, () => { const L = window.__ironlog; const x = L.state.injuries[0]; return { n: L.state.injuries.length, inj: x && { m: x.m, note: x.note, date: x.date, ask: x.ask }, ease: L.state.settings.ease || null }; });
    P = await lifter({ sessions: fullWeeks('2026-11-16', 3), injuries: [{ id: 'k1', m: 'j_knee', note: 'left, squats only', date: '2026-11-20' }] });
    await flagKnee(P);
    r = await knee(P);
    ok(r.n === 1 && r.inj.note === 'left, squats only' && r.inj.date === '2026-11-20' && r.inj.ask === '2026-12-16', '13. REV44-17: an area flagged again keeps its first day and its note, with the new ask', r);
    // REV44-8: cleared with Ease Back In, hurt again before any squat (flagged: the easing back owed ends), then cleared
    // with Pick Up Where I Left Off: the squat at its targets.
    await ev(P, () => { const L = window.__ironlog; L.ACT.injClear({ dataset: { id: L.state.injuries[0].id } }); }); await wait(120);
    await P.page.click('#modal [data-how="ease"]'); await wait(150);
    const eased = (await knee(P)).ease;
    await flagKnee(P);
    r = await knee(P);
    ok(JSON.stringify(eased) === JSON.stringify([{ m: 'j_knee', on: WED }]) && r.n === 1 && r.ease === null, '13. REV44-8: the knee flagged again after Ease Back In ends the easing back owed', { eased, r });
    await ev(P, () => { const L = window.__ironlog; L.ACT.injClear({ dataset: { id: L.state.injuries[0].id } }); }); await wait(120);
    await P.page.click('#modal [data-how="pick"]'); await wait(150);
    r = await ev(P, () => { const L = window.__ironlog; return { ease: L.state.settings.ease || null, easing: L.easing(L.EX('backSquat'), L.today()) }; });
    ok(r.ease === null && r.easing === null, '13. REV44-8: Pick Up Where I Left Off: the squat comes back at its targets, nothing eased', r);
    await P.ctx.close();
    // REV44-12 and REV44-9: the knee cleared with Ease Back In on Thursday, Legs: the card, its preview and the session say
    // 2 sets of the squat, its line Ease Back In; a lift added while easing back goes into the routine at its full 3 sets.
    P = await lifter({ clock: '2026-12-10', sessions: [...fullWeeks('2026-11-16', 3), [MON, 0, 115, 8], ['2026-12-08', 1, 115, 8], [WED, 2, 115, 8]], settings: { hidden: [] }, injuries: [] });
    await ev(P, () => { const L = window.__ironlog; L.act(() => { L.state.settings.ease = [{ m: 'j_knee', on: L.today() }]; }); L.render(); }); await wait(120);
    const c12 = await card(P);
    const pv = await ev(P, async () => { const sm = document.querySelector('#view [data-mkey="session"] > summary'); if (sm && !sm.parentElement.open) sm.click(); await new Promise(q => setTimeout(q, 120)); const p = document.querySelector('#view [data-mkey="session"] .pvi'); return p ? p.innerText.replace(/\s+/g, ' ') : ''; });
    await P.page.click('#view .hero [data-act="startSession"]'); await wait(200);
    r = await ev(P, () => { const L = window.__ironlog; const b = L.state.draft.ex[0]; const nb = L.newBlock('legExt', { sets: 3, repMin: 8, repMax: 12, rir: 2, rest: 90, inc: null, ss: null }, { before: L.today() });
      const d = { ...L.state.draft, ex: [...L.state.draft.ex, { ...nb, sets: nb.sets.map(x => ({ ...x, w: 40, r: 10, done: true })) }] };
      const u = L.routineUpdates(d); return { sets: b.sets.length, light: !!b.light, hint: b.hint || '', nb: { light: !!nb.light, full: nb.full, rows: nb.sets.length }, add: u && u.add.map(a => [a.exId, a.plan.sets]) }; });
    ok(/^1 exercises · 2 sets/.test(c12.sub) && /2 × /.test(pv) && r.sets === 2 && r.light && /Ease Back In/.test(r.hint), "13. REV44-12: easing back, the card, its preview and the session each hold the squat's 2 sets, its line saying Ease Back In", { card: c12.sub, pv, r });
    ok(r.nb.light && r.nb.full === 3 && r.nb.rows === 2 && JSON.stringify(r.add) === '[["legExt",3]]', '13. REV44-9: a lift added while easing back goes into the routine with its full 3 sets', r);
    await P.ctx.close();
    // REV44-2 and REV44-18: Friday, a rest week an older build marked this week, the lifter's own deload Dec 8 and 9 inside
    // it: End keeps the deload days and rests Dec 7 and 10; last week's older rest week is on the Ended list, Remove.
    P = await lifter({ clock: '2026-12-11', settings: { restWeeks: ['2026-11-30', MON], breaks: [{ k: 'deload', from: '2026-12-08', to: '2026-12-09' }] } });
    await ev(P, () => window.__ironlog.ACT.brkOpen({ dataset: {} })); await wait(150);
    const lists = await ev(P, () => [...document.querySelectorAll('#modal .brk-lab')].map(x => x.textContent.trim()));
    await P.page.click(`#modal [data-act="brkEnd"][data-was="rw"][data-from="${MON}"]`); await wait(150);
    r = await ev(P, () => { const L = window.__ironlog; return { breaks: (L.state.settings.breaks || []).map(b => `${b.k} ${b.from} ${b.to}`), rw: L.state.settings.restWeeks || null }; });
    ok(JSON.stringify(r.breaks) === JSON.stringify(['rest 2026-12-07 2026-12-07', 'deload 2026-12-08 2026-12-09', 'rest 2026-12-10 2026-12-10']) && JSON.stringify(r.rw) === '["2026-11-30"]', "13. REV44-2: End on an older build's rest week keeps the lifter's own deload days inside it", r);
    await ev(P, () => { const L = window.__ironlog; if (!L.ui.modal) L.ACT.brkOpen({ dataset: {} }); }); await wait(150);
    const endedRow = await ev(P, () => !!document.querySelector('#modal [data-act="brkEnd"][data-was="rw"][data-from="2026-11-30"]'));
    if (endedRow) { await P.page.click('#modal [data-act="brkEnd"][data-was="rw"][data-from="2026-11-30"]'); await wait(150); }
    const rw2 = await ev(P, () => window.__ironlog.state.settings.restWeeks || null);
    ok(lists.includes('Ended') && endedRow && rw2 === null, "13. REV44-18: last week's rest week is on the Ended list, and Remove takes it off", { lists, endedRow, rw2 });
    await P.ctx.close();
    // REV44-10: Thursday a rest day, Friday a 4-set day: the week plans 3 + 3 + 3 + 4 = 13 hard sets, a whole number; with
    // Wednesday a one-day deload instead, 3 + 3 + 2 + 3 + 4 = 15 on Wednesday and Thursday alike.
    const W4 = JSON.parse(JSON.stringify(WEEKLY)); W4.days[4].items[0].sets = 4;
    P = await lifter({ routine: W4, settings: { breaks: [{ k: 'rest', from: '2026-12-10', to: '2026-12-10' }] } });
    const a10 = await ev(P, () => window.__ironlog.weekStats().tgt);
    await P.ctx.close();
    P = await lifter({ routine: W4, settings: { breaks: [{ k: 'deload', from: WED, to: WED }] } });
    const b10 = await ev(P, () => window.__ironlog.weekStats().tgt);
    await P.ctx.close();
    P = await lifter({ routine: W4, clock: '2026-12-10', settings: { breaks: [{ k: 'deload', from: WED, to: WED }] } });
    const c10 = await ev(P, () => window.__ironlog.weekStats().tgt);
    ok(a10 === 13 && b10 === 15 && c10 === 15, "13. REV44-10: a week's planned sets count its days: 13 with Thursday rested, 15 with a one-day deload, on and after it", { a10, b10, c10 });
    await P.ctx.close();
    // REV44-13: the routine cut to three days on Wednesday after Mon to Wed: the ring and the streak both count the week met.
    P = await lifter({ sessions: [...fullWeeks('2026-11-16', 3).map(x => [...x, { pw: 5 }]), [MON, 0, 125, 8, { pw: 5 }], ['2026-12-08', 1, 125, 8, { pw: 5 }], [WED, 2, 125, 8, { pw: 5 }]] });
    r = await ev(P, () => { const L = window.__ironlog; L.act(() => { const R = L.state.routines[0]; for (const i of [3, 4]) { R.days[i].rest = true; R.days[i].items = []; } }); const w = L.weekStats(); const k = L.weekStreak(); return { ring: [w.doneDays, w.planDays], done: k.done, weeks: k.weeks }; });
    ok(r.ring.join('/') === '3/3' && r.done && r.weeks === 4, '13. REV44-13: a routine cut to three days midweek: ring and streak both count this week met', r);
    await P.ctx.close();
    // REV44-13 (a): a past week with two rest days and its three workouts done says 3 of 3, as the streak counts it.
    P = await lifter({ sessions: fullWeeks('2026-11-23', 2, d => d === '2026-11-23' || d === '2026-11-24').map(x => [...x, { pw: 5 }]), settings: { breaks: [{ k: 'rest', from: '2026-11-23', to: '2026-11-24' }] } });
    const sub13 = await ev(P, async () => { const L = window.__ironlog; for (let i = 0; i < 2; i++) { L.ACT.wkStep({ dataset: { v: '-1' } }); await new Promise(q => setTimeout(q, 60)); } return (document.querySelector('[data-mkey="week"] .sec-s') || {}).textContent || ''; });
    ok(/^3 of 3 sessions/.test(sub13.trim()), "13. REV44-13: a past week with two rest days says its sessions against what it asked: 3 of 3", sub13);
    await P.ctx.close();
    // REV44-15: last week trained in full with its weekend (nothing planned) marked rest stays in the weekly averages.
    P = await lifter({ sessions: fullWeeks('2026-11-09', 4), settings: { breaks: [{ k: 'rest', from: '2026-12-05', to: '2026-12-06' }] } });
    r = await ev(P, () => { const a = window.__ironlog.actualAvg4(); return { brk: a ? a._brk : null }; });
    ok(!r.brk, '13. REV44-15: rest on days with nothing planned asks no less, so the week stays in the averages', r);
    await P.ctx.close();
    // REV44-16: a blank session on a deload day is named as every deload is, "(deload)", and History says it once.
    P = await lifter({ settings: { breaks: [{ k: 'deload', from: WED, to: WED }] } });
    await ev(P, () => window.__ironlog.ACT.startFree({ dataset: {} })); await wait(150);
    const n16 = await ev(P, () => window.__ironlog.state.draft.dayName);
    ok(n16 === 'Freestyle (deload)', '13. REV44-16: a blank session on a deload day is Freestyle (deload)', n16);
    ok(!P.errors.length, '13. no page errors', P.errors);
    await P.ctx.close();
    // The recheck of those fixes (REV45), each failing on e288e90.
    // REV45-1: a cycle, Wednesday, a deload from today for a week (the sheet's default): the week plans fewer sets, though
    // fewer than a deload all week.
    const cyc = async breaks => { const Q = await lifter({ routine: CYCLE, settings: breaks ? { breaks } : {} }); const v = await ev(Q, () => window.__ironlog.weekStats().tgt); await Q.ctx.close(); return v; };
    const r1 = { none: await cyc(null), all: await cyc([{ k: 'deload', from: MON, to: addD(MON, 6) }]), week: await cyc([{ k: 'deload', from: WED, to: addD(WED, 6) }]) };
    ok(r1.all < r1.week && r1.week < r1.none, "13. REV45-1: a cycle's deload from Wednesday lowers the week's planned sets, by less than a deload all week", r1);
    // REV45-3: the lifter's rest Mon to Wed, Take a Break opened Wednesday 23:50 and End tapped at 00:05: the rest kept.
    P = await lifter({ clock: WED, settings: { breaks: [{ k: 'rest', from: MON, to: WED }] } });
    await ev(P, () => window.__ironlog.ACT.brkOpen({ dataset: {} })); await wait(120);
    await ev(P, () => { const R = Date; const off = new R('2026-12-10T00:05:00').getTime() - R.now(); class D extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } } window.Date = D; });
    await P.page.click(`#modal [data-act="brkEnd"][data-from="${MON}"]`); await wait(150);
    r = await ev(P, () => (window.__ironlog.state.settings.breaks || []).map(b => `${b.k} ${b.from} ${b.to}`));
    ok(JSON.stringify(r) === JSON.stringify([`rest ${MON} ${WED}`]), '13. REV45-3: End on a row drawn before midnight, tapped after it, keeps the days the rest had', r);
    await P.ctx.close();
    // REV45-4: Wednesday, Shoulders skipped, then done anyway: said as done today.
    P = await lifter({ sessions: [[MON, 0, 100, 8], ['2026-12-08', 1, 100, 8]] });
    await P.page.click('#view .hero [data-act="startAltOpen"]'); await wait(120);
    await P.page.click('#modal [data-act="altGo"][data-go="skipIt"]'); await wait(150);
    await ev(P, () => window.__ironlog.ACT.dayPick({ dataset: { i: '2' } })); await wait(120);
    await P.page.click('#view .hero [data-act="startSession"]'); await wait(200); await finish(P); await wait(200);
    const c4 = await card(P);
    ok(c4.h2 === 'Legs' && /^Shoulders done today\. Next up: Legs, planned Thu\./.test(c4.note), '13. REV45-4: a workout skipped and then done anyway is said as done today', c4);
    await P.ctx.close();
    // REV46-1: a skip with no time is not kept (section 11), so a cycle never has to guess its place among the day's
    // sessions.
    P = await lifter({ routine: CYCLE, sessions: [[addD(WED, -2), 3, 100, 8]], settings: { breaks: [{ k: 'skip', on: WED, r: 'R2', day: 'c1' }] } });
    const c5 = await ev(P, () => ({ breaks: window.__ironlog.state.settings.breaks || null, h2: document.querySelector('#view .hero h2').innerText }));
    ok(c5.breaks === null, '13. REV46-1: a skip with no time is not kept', c5);
    await P.ctx.close();
    // REV46-2: a rest week an older build marked (Dec 7 to 13), Take a Break opened Saturday and End tapped the next
    // Wednesday: its own days stay rest, as the lifter's, and Monday and Tuesday after it do not become rest.
    P = await lifter({ clock: '2026-12-12', settings: { restWeeks: [MON] } });
    await ev(P, () => window.__ironlog.ACT.brkOpen({ dataset: {} })); await wait(120);
    await ev(P, () => { const R = Date; const off = new R('2026-12-16T09:00:00').getTime() - R.now(); class D extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } } window.Date = D; });
    await P.page.click(`#modal [data-act="brkEnd"][data-was="rw"][data-from="${MON}"]`); await wait(150);
    r = await ev(P, () => { const L = window.__ironlog; return { breaks: (L.state.settings.breaks || []).map(b => `${b.k} ${b.from} ${b.to}`), rw: L.state.settings.restWeeks || null, need: L.weekNeed('2026-12-14'), past: L.weekNeed('2026-12-07') }; });
    ok(JSON.stringify(r.breaks) === JSON.stringify([`rest ${MON} 2026-12-13`]) && r.rw === null && r.need === 5 && r.past === 0, "13. REV46-2: End on an older build's rest week, tapped days after it ended, keeps its own days and no others", r);
    ok(!P.errors.length, '13. no page errors (the rechecks)', P.errors);
    await P.ctx.close();
  }

  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
