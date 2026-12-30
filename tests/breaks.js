// Take a Break (NEW-283; V, 2026-12-06 and 12-07: "one clear button that comprehensively takes care of the rest", a
// break never "counted against me", "easily optionality to carry over or skip a day in a plan", charts that draw a
// deload or an injury apart, and a lifter's asks: a deload every 4 to 6 weeks asked about, a choice on coming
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
//   9  The lighter week offered after 6 straight full weeks with little to show for them (2.97); Not Now; none while most
//      main lifts go up, with a break planned or after a lighter week lately.
//  10  Charts: a deload session drawn apart from the line; a deload week striped and named.
//  11  Stored as normalize keeps it: checked, sorted, in one key order, absent when none.
//  12  The card and Change: no More Options, the two dropdowns, Change's choices; one line at 320 px.
//  13  The independent review's findings (REV44): each one it confirmed, held.
//  14  On every device (V, 2026-12-08: "just one account regardless of how many devices"), in Node, phones made of
//      the app's own modules (tests/sim.js): breaks, eased areas and injuries are each a record of the log's own, so two
//      tabs each adding a break, a first sign-in of a phone that set some, and two phones on the account's rows keep
//      every one, and a phone still on 2.82 is stopped and asked to update before it can write the account. Its checkout
//      is BREAKS_SRC (this repo by default): run on the build before's source, it fails there.
//  15  Which lifts a sore joint holds back (2.97, NEW-469): every library lift against what each joint is part of, one the
//      lifter renamed, and one of their own; an elbow flagged leaves a glute kickback's target alone.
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
// A span as the log keeps it, named by its first day (breaks.ts spanOf).
const sp = (k, from, to) => ({ id: from, k, from, to });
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
   breaks, eased areas, injuries and deload week given. */
async function lifter({ clock = WED, routine = WEEKLY, sessions = [], settings = {}, breaks = null, ease = null, injuries = [], deloadWeek = null, w = 390, h = 844 } = {}) {
  const P = await open(FILE, { w, h, clock: clock + 'T10:00:00', rir: 'on' });
  await P.page.evaluate(([routine, sessions, settings, breaks, ease, injuries, deloadWeek, LIFT]) => {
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
    if (breaks) S.breaks = breaks;
    if (ease) S.ease = ease;
    S.deloadWeek = deloadWeek;
    L.state = L.normalize(S);
    localStorage.setItem(L.KEY + '.installLater', '1'); localStorage.setItem(L.KEY + '.tipWake', '1');
    L.invalidate(); L.saveNow(); L.ui.tab = 'today'; L.render();
  }, [routine, sessions, settings, breaks, ease, injuries, deloadWeek, LIFT]);
  await wait(120);
  return P;
}
// Weeks of the routine done in full, Mondays from `from`, `step` lb more each week: [date, dayIdx, lb, reps].
const fullWeeks = (from, n, skip = () => false, step = 5) => {
  const out = [];
  for (let k = 0; k < n; k++) for (let di = 0; di < 5; di++) { const d = addD(from, 7 * k + di); if (!skip(d)) out.push([d, di, 100 + step * k, 8]); }
  return out;
};
const ev = (P, f, a) => P.page.evaluate(f, a);
const toastText = P => ev(P, () => { const t = document.getElementById('toast'); return t && !t.hidden ? t.innerText.replace(/\s+/g, ' ').trim() : ''; });
// Take a Break's length (3.0): the "For" field's 1, 7 or 14 days, or 0 for "Pick the Days", which shows the two-week calendar.
const forDays = async (P, n) => { await P.page.selectOption('#modal select[data-bind="brkFor"]', String(n)); await wait(100); };
const barLabel = (P, d) => ev(P, d => { const b = document.querySelector(`.wkbar .w[data-date="${d}"]`); return b ? { label: b.getAttribute('aria-label'), cls: b.className } : null; }, d);

(async () => {
  if (run(1)) {
    // Mon Dec 7 done; Tue Dec 8 a rest day; the weeks before done in full, but Nov 23 with Mon and Tue rest and three done.
    const sessions = [...fullWeeks('2026-11-09', 4, d => d === '2026-11-23' || d === '2026-11-24'), [MON, 0, 125, 8]];
    const P = await lifter({ sessions, breaks: [{ k: 'rest', from: '2026-11-23', to: '2026-11-24' }, { k: 'rest', from: '2026-12-08', to: '2026-12-08' }] });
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
    ok(tue && /^Tue Dec 8: Rested\./.test(tue.label) && !/\b(miss|mv)\b/.test(tue.cls) && /\brest\b/.test(tue.cls), "1. the week bar's Tuesday reads rest, not missed", tue);
    // A whole week of rest is a rest week: the streak passes over it, This week says so.
    await ev(P, () => { const L = window.__ironlog; L.state.breaks = [{ id: '2026-12-07', k: 'rest', from: '2026-12-07', to: '2026-12-13' }]; L.invalidate(); L.render(); });
    const rw = await ev(P, () => { const L = window.__ironlog; return { rest: L.isRestWeek('2026-12-07'), need: L.weekNeed('2026-12-07'), wk: L.weekStats().rest, coach: L.coach().text }; });
    ok(rw.rest && rw.need === 0 && rw.wk && /^Rest week/.test(rw.coach), '1. seven rest days are a rest week: nothing asked, This week and the coach say so', rw);
    /* A date with its weekday has no comma (V, item 169): Today said "Until Sunday, December 20" and "Next, Monday,
       December 21" (NEW-581). */
    await ev(P, () => { const L = window.__ironlog; L.state.breaks = [{ id: '2026-12-07', k: 'rest', from: '2026-12-07', to: '2026-12-20' }]; L.invalidate(); L.render(); });
    const far = await ev(P, () => { const t = q => (document.querySelector(q)?.textContent || '').replace(/\s+/g, ' ').trim(); return { card: t('#view .hero'), next: t('#view .nxt i') }; });
    ok(/Until Sun Dec 20(?!\d)/.test(far.card) && far.next === 'Next, Mon Dec 21', '1. a rest over a week long says its last day and the next workout without a comma after the weekday', far);
    ok(!P.errors.length, '1. no page error', P.errors);
    await P.ctx.close();
  }

  if (run(2)) {
    // Bench on Mondays at 200 x 8; the Monday of Nov 23 at 170, marked a deload after it was saved.
    const sessions = [['2026-11-02', 0, 200, 8], ['2026-11-09', 0, 200, 8], ['2026-11-16', 0, 200, 8], ['2026-11-23', 0, 170, 8], ['2026-11-30', 0, 205, 8]];
    const P = await lifter({ sessions, breaks: [{ k: 'deload', from: '2026-11-23', to: '2026-11-29' }, { k: 'deload', from: MON, to: '2026-12-13' }] });
    const r = await ev(P, () => { const L = window.__ironlog; const x = (L.IDX().byEx.bench || []).find(q => q.date === '2026-11-23'); return { deload: x ? x.deload : null, today: L.deloadToday() }; });
    ok(r.deload === true, '2. a session on a day marked a deload afterwards is read as a deload: out of its trend and its target', r);
    ok(r.today === true, '2. today is a deload day', r);
    /* 3.0's card on a deload day: "Deload Day 3 of 7" after the date, the workout at its deload sets, "Start Workout", and Take a
       Break marked as on (2.98: a pill "Deload · Day 3/7" and "Start Deload Session"). */
    const card = await ev(P, () => { const h = document.querySelector('#view .hero'), t = q => ((h.querySelector(q) || {}).innerText || '').replace(/\s+/g, ' ').trim(), b = h.querySelector('[data-act="brkOpen"]');
      return { eyebrow: t('.eyebrow'), sub: t('.hero-t p.small'), start: t('[data-act="startSession"]'), primary: !!h.querySelector('[data-act="startSession"].primary'), brk: !!b && b.classList.contains('on') && b.classList.contains('k-deload') }; });
    ok(/^Wed Dec 9 · Deload Day 3 of 7$/i.test(card.eyebrow) && /^1 exercise · 2 sets · /.test(card.sub) && /^Start Workout$/i.test(card.start) && card.primary && card.brk, "2. Today's card: the deload and the day of it after the date, the workout at its deload sets, and Start Workout", card);
    await P.page.click('#view .hero [data-act="startSession"]'); await wait(200);
    const d = await ev(P, () => { const D = window.__ironlog.state.draft; return D ? { deload: D.deload, sets: D.ex.map(b => b.sets.length) } : null; });
    ok(d && d.deload === true && d.sets.every(n => n === 2), "2. it starts a deload session: half the sets, rounded up", d);
    ok(!P.errors.length, '2. no page error', P.errors);
    await P.ctx.close();
  }

  if (run(3)) {
    const P = await lifter({ sessions: fullWeeks('2026-11-16', 3), breaks: [{ k: 'rest', from: WED, to: WED }] });
    /* 3.0's card on a rest day: "Resting" after the date, "Rest" as its title with how long, the rest's own buttons, and
       the next workout under it with a small "Start Now" (2.98: a pill "Rest · Today", the workout greyed, "Train Anyway"). */
    const card = await ev(P, () => { const h = document.querySelector('#view .hero'), t = q => ((h.querySelector(q) || {}).innerText || '').replace(/\s+/g, ' ').trim(); const b = h && h.querySelector('[data-act="startSession"]');
      return { eyebrow: t('.eyebrow'), title: t('h2'), sub: t('.hero-t p.small'), acts: [...h.querySelectorAll('.row [data-act]')].map(x => x.innerText.trim()), next: t('.nxt .a'), start: b ? b.innerText.trim() : '', primary: !!(b && (b.classList.contains('primary') || b.classList.contains('big'))), inNext: !!(b && b.closest('.nxt')), coach: window.__ironlog.coach().text }; });
    ok(/^Wed Dec 9 · Resting$/i.test(card.eyebrow) && /^Rest$/i.test(card.title) && card.sub === 'Today only' && card.acts.join('|') === 'End It Early|Change Dates' && /^Next, tomorrow Chest /i.test(card.next), '3. a rest day: Resting after the date, Rest as the card\'s title, the next workout under it', card);
    ok(/^Start Now$/i.test(card.start) && card.inNext && !card.primary, '3. its start is Start Now beside the next workout, not the big orange one', card);
    ok(/^Resting through Dec 9\. No targets until then\.$/.test(card.coach), '3. the coach says the rest and its last day', card);
    await P.ctx.close();
  }

  if (run(4)) {
    const P = await lifter({ sessions: fullWeeks('2026-11-16', 3) });
    await P.page.click('#view [data-act="brkOpen"]'); await wait(150);
    /* 3.0's sheet: the three kinds side by side, what the kind does in a line, the day it starts and how long as two
       fields, and the two-week calendar once "Pick the Days" is chosen (2.98: three tiles, the calendar always there, and
       "Doesn't count against your stats" under it; each kind's own line says what it costs now). */
    const s0 = await ev(P, () => { const m = document.querySelector('#modal .sheet.brk'); if (!m) return null; const f = m.querySelector('select[data-bind="brkFor"]');
      return { tiles: [...m.querySelectorAll('[data-act="brkKind"]')].map(t => t.innerText.trim() + ':' + t.getAttribute('aria-pressed')), go: m.querySelector('[data-act="brkGo"]').innerText.trim(), from: m.querySelector('input[data-bind="brkFrom"]').value, len: f.options[f.selectedIndex].textContent.trim(), cal: m.querySelectorAll('.brk-d').length, what: m.querySelector('p.small').innerText.trim() }; });
    await forDays(P, 0);
    if (s0) s0.days = await ev(P, () => document.querySelectorAll('#modal .brk-d').length);
    await forDays(P, 7);
    ok(s0 && s0.tiles.join('|') === 'Deload:true|Rest:false|Injury:false' && s0.go === 'Start 7-Day Deload' && s0.from === WED && s0.len === '1 Week' && s0.cal === 0 && s0.days === 14 && s0.what === 'Half the sets, about 10% less weight. Ends by itself.', '4. Take a Break opens on Deload, today for a week, with a two-week calendar to pick the days on', s0);
    const go = () => ev(P, () => document.querySelector('#modal [data-act="brkGo"]').innerText.trim());
    await P.page.click('#modal [data-act="brkKind"][data-k="rest"]');
    const restSays = await ev(P, () => document.querySelector('#modal .sheet.brk p.small').innerText.trim());
    ok((await go()) === 'Rest 7 Days' && restSays === 'No training. Nothing counts as missed, and your streak waits.', '4. Rest: Rest 7 Days, and nothing counts as missed', [await go(), restSays]);
    await forDays(P, 0);
    await P.page.click('#modal [data-act="brkDay"][data-d="2026-12-14"]');
    ok((await go()) === 'Plan 7 Days of Rest', '4. a day ahead tapped starts it there, its length kept: Plan 7 Days of Rest', await go());
    await P.page.click('#modal [data-act="brkDay"][data-d="2026-12-16"]');
    ok((await go()) === 'Plan 3 Days of Rest', '4. the next day tapped ends it there: Plan 3 Days of Rest', await go());
    await forDays(P, 14);
    ok((await go()) === 'Plan 14 Days of Rest', '4. 2 Weeks: Plan 14 Days of Rest', await go());
    await P.page.click('#modal [data-act="brkGo"]'); await wait(200);
    const set = await ev(P, () => JSON.stringify(window.__ironlog.state.breaks));
    const tt = await toastText(P);
    ok(set === JSON.stringify([sp('rest', '2026-12-14', '2026-12-27')]) && /^Rest, Dec 14 to Dec 27 ?Undo$/.test(tt), '4. set: the rest from Dec 14 to Dec 27, said in a toast with Undo', { set, tt });
    await P.page.click('#toast [data-act="undo"]'); await wait(200);
    ok(await ev(P, () => window.__ironlog.state.breaks === undefined), '4. Undo takes it back off');
    // Past days, after the fact: the calendar goes back four weeks and no further.
    await P.page.click('#view [data-act="brkOpen"]'); await wait(150);
    await forDays(P, 0);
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
    const P = await lifter({ breaks: [{ k: 'deload', from: MON, to: '2026-12-13' }] });
    await P.page.click('#view [data-act="brkOpen"]'); await wait(150);
    await P.page.click('#modal [data-act="brkKind"][data-k="rest"]');
    await forDays(P, 0);
    await P.page.click('#modal [data-act="brkDay"][data-d="2026-12-10"]');
    await P.page.click('#modal [data-act="brkDay"][data-d="2026-12-11"]');
    await P.page.click('#modal [data-act="brkGo"]'); await wait(150);
    const b1 = await ev(P, () => JSON.stringify(window.__ironlog.state.breaks));
    ok(b1 === JSON.stringify([sp('deload', MON, '2026-12-09'), sp('rest', '2026-12-10', '2026-12-11'), sp('deload', '2026-12-12', '2026-12-13')]), '5. a rest set over a deload takes its days: the deload split around it', b1);
    await ev(P, () => { const L = window.__ironlog; L.state.breaks = [{ id: '2026-12-07', k: 'deload', from: '2026-12-07', to: '2026-12-13' }, { id: '2026-12-21', k: 'rest', from: '2026-12-21', to: '2026-12-27' }]; L.invalidate(); L.render(); });
    await P.page.click('#view [data-act="brkOpen"]'); await wait(150);
    const rows = await ev(P, () => [...document.querySelectorAll('#modal .brk-rows li')].map(li => li.innerText.replace(/\s+/g, ' ').trim()));
    ok(rows.length === 2 && /^Deload Dec 7 to Dec 13 · day 3 of 7 End$/.test(rows[0]) && /^Rest Dec 21 to Dec 27 Remove$/.test(rows[1]), '5. On and Planned lists each with End or Remove', rows);
    await P.page.click('#modal .brk-rows li:first-child [data-act="brkEnd"]'); await wait(150);
    ok(await ev(P, () => JSON.stringify(window.__ironlog.state.breaks)) === JSON.stringify([sp('deload', MON, '2026-12-08'), sp('rest', '2026-12-21', '2026-12-27')]), '5. End keeps the days before today and lets today go');
    await P.page.click('#modal .brk-rows [data-act="brkEnd"][data-k="rest"]'); await wait(150);
    ok(await ev(P, () => JSON.stringify(window.__ironlog.state.breaks)) === JSON.stringify([sp('deload', MON, '2026-12-08')]), '5. Remove takes a break not begun');
    await P.ctx.close();
    // An older build's rest weeks and deload week, kept in its settings and beside them, are read into the log's own
    // breaks as the records they are, kept nowhere else, and ended as any other.
    const Q = await lifter({ settings: { restWeeks: ['2026-11-30', '2026-12-07'] }, deloadWeek: null });
    const q = await ev(Q, () => { const L = window.__ironlog; return { rest: L.restDay('2026-12-09'), need: L.weekNeed('2026-12-07'), b: L.state.breaks, rw: L.state.settings.restWeeks || null }; });
    ok(q.rest === true && q.need === 0 && JSON.stringify(q.b) === JSON.stringify([sp('rest', '2026-11-30', '2026-12-06'), sp('rest', MON, '2026-12-13')]) && q.rw === null, "5. an older build's rest weeks are the log's own breaks, seven rest days each, and no longer in its settings", q);
    await Q.page.click('#view [data-act="brkOpen"]'); await wait(150);
    await Q.page.click('#modal .brk-rows [data-act="brkEnd"]'); await wait(150);
    const q2 = await ev(Q, () => window.__ironlog.state.breaks);
    ok(JSON.stringify(q2) === JSON.stringify([sp('rest', '2026-11-30', '2026-12-06'), sp('rest', MON, '2026-12-08')]), "5. End ends this week's as any break: its days before today kept", q2);
    await Q.ctx.close();
    const R = await lifter({ deloadWeek: MON, breaks: [{ k: 'rest', from: '2026-12-10', to: '2026-12-10' }] });
    const r = await ev(R, () => { const L = window.__ironlog; return { today: L.deloadToday(), b: L.state.breaks, dw: L.state.deloadWeek }; });
    ok(r.today && r.dw === null && JSON.stringify(r.b) === JSON.stringify([sp('deload', MON, '2026-12-09'), sp('rest', '2026-12-10', '2026-12-10'), sp('deload', '2026-12-11', '2026-12-13')]), "5. an older build's deload week is this week's deload, on the days no break of the lifter's own holds", r);
    await R.ctx.close();
  }

  if (run(6)) {
    // Monday's Chest done, Tuesday's Back not: Wednesday's card carries Back over.
    const P = await lifter({ sessions: [...fullWeeks('2026-11-16', 3), [MON, 0, 120, 8]] });
    // 3.0 says it in the card's one notice: "Moved from Tuesday", with Skip It and Do Shoulders (2.98: "Carried over from Tue", "Do Shoulders Instead").
    const c0 = await ev(P, () => { const h = document.querySelector('#view .hero'); return { h2: h.querySelector('h2').innerText, ban: ((h.querySelector('#notice') || {}).innerText || '').replace(/\s+/g, ' ').trim(), skip: !!h.querySelector('#notice [data-act="skipIt"]'), own: (h.querySelector('#notice [data-act="todayOwn"]') || {}).innerText || '' }; });
    ok(/^back$/i.test(c0.h2) && /^Left over from Tuesday Shoulders is up after this one\./.test(c0.ban) && c0.skip && /^Do Shoulders$/.test(c0.own.trim()), "6. Tuesday's Back moved to Wednesday, with Skip It and Do Shoulders", c0);
    await P.page.click('#view #notice [data-act="skipIt"]'); await wait(200);
    // The skip as stored, with when it was skipped (a time) set aside.
    const c1 = await ev(P, () => { const L = window.__ironlog; const t = (L.state.breaks || []).map(b => b.t); return { b: JSON.stringify((L.state.breaks || []).map(({ t: _t, ...b }) => b)), t: t.every(x => Number.isInteger(x) && x > 0), need: L.weekNeed('2026-12-07'), h2: document.querySelector('#view .hero h2').innerText }; });
    const tt = await toastText(P);
    ok(c1.b === JSON.stringify([{ id: '2026-12-08:R1:d2:1', k: 'skip', on: '2026-12-08', r: 'R1', day: 'd2' }]) && c1.t && c1.need === 4 && /^shoulders$/i.test(c1.h2) && /^Back skipped\./.test(tt), "6. Skip It: Back is not owed this week, the week asks four, and the card moves on to today's Shoulders", { c1, tt });
    const tue = await barLabel(P, '2026-12-08');
    // 3.0 has no mark for a missed day: a workout not done on its day moves on, and its own day is marked "mv" and says where it went.
    ok(tue && /Back, skipped/.test(tue.label) && !/\b(miss|mv)\b/.test(tue.cls) && !/Moved|still to do/.test(tue.label), "6. the week bar's Tuesday says skipped, not missed", tue);
    await P.page.click('#toast [data-act="undo"]'); await wait(200);
    ok(await ev(P, () => window.__ironlog.state.breaks === undefined && /back/i.test(document.querySelector('#view .hero h2').innerText)), '6. Undo carries Back over again');
    // Change's Skip It, on the workout the card shows.
    await P.page.click('#view [data-act="startAltOpen"]'); await wait(150);
    // 3.0's Change Today: the ways to train today, the routine's other days, and the skip last, naming the workout.
    const opts = await ev(P, () => [...document.querySelectorAll('#modal [data-act="altGo"] b')].map(b => b.innerText));
    const skipSays = await ev(P, () => { const b = document.querySelector('#modal [data-act="altGo"][data-go="skipIt"] .a > span'); return b ? b.innerText : ''; });
    ok(JSON.stringify(opts) === JSON.stringify(['Short on Time', 'Limited Equipment', 'Pick for Me', 'Freestyle', 'Log Cardio', 'Skip Back']) && skipSays === "It won't count as missed", "6. Change's choices: no Lighter Day (it is Take a Break's 1-day deload); Limited Equipment, Log Cardio and Skip Back here", { opts, skipSays });
    await P.page.click('#modal [data-act="altGo"][data-go="skipIt"]'); await wait(200);
    ok(await ev(P, () => window.__ironlog.weekNeed('2026-12-07') === 4), "6. Change's Skip It lets the card's workout go the same way");
    await P.ctx.close();
    /* A day just missed, not skipped, is still owed once it is past (a guard: carry over is the default). 3.0 says where
       it went, "Moved to Thursday", on every screen with days (tests/days.js); 2.98's bar said "Back, missed". */
    const Q = await lifter({ clock: '2026-12-10', sessions: [...fullWeeks('2026-11-16', 3), [MON, 0, 120, 8], ['2026-12-09', 2, 95, 8]] });
    const tue2 = await barLabel(Q, '2026-12-08');
    if (tue2) Object.assign(tue2, await ev(Q, () => ({ need: window.__ironlog.weekNeed('2026-12-07'), h2: document.querySelector('#view .hero h2').innerText, ban: ((document.querySelector('#view #notice') || {}).innerText || '').replace(/\s+/g, ' ').trim() })));
    ok(tue2 && /\bmv\b/.test(tue2.cls) && !/\brest\b/.test(tue2.cls) && /^Tue Dec 8: Moved to Thursday\./.test(tue2.label) && tue2.need === 5 && /^back$/i.test(tue2.h2) && /^Left over from Tuesday /.test(tue2.ban), '6. a day missed and not skipped is still owed: moved to today, not let go (a guard)', tue2);
    await Q.ctx.close();
  }

  if (run(7)) {
    const P = await lifter({ routine: CYCLE, sessions: [[MON, 0, 100, 8]] });
    const n0 = await ev(P, () => window.__ironlog.cycleState(window.__ironlog.activeRoutine()).next);
    await P.page.click('#view [data-act="startAltOpen"]'); await wait(150);
    // 3.0's Change Today names the workout skipped and the one that takes its place: "Skip Day B", "Day C is ready instead" (2.98: "Skip It", "On to Day C").
    const sub = await ev(P, () => { const r = document.querySelector('#modal [data-act="altGo"][data-go="skipIt"]'); return r ? [r.querySelector('b').innerText, r.querySelector('.a > span').innerText].join(': ') : ''; });
    ok(n0 === 1 && /^Skip Day B: Day C is up instead$/.test(sub), "7. a cycle on Day B: Change's Skip It says the next one, Day C", { n0, sub });
    await P.page.click('#modal [data-act="altGo"][data-go="skipIt"]'); await wait(200);
    const c = await ev(P, () => { const L = window.__ironlog; return { next: L.cycleState(L.activeRoutine()).next, h2: document.querySelector('#view .hero h2').innerText }; });
    ok(c.next === 3 && /^day c$/i.test(c.h2), '7. skipped, the cycle moves on now: Day C is ready today', c);
    await ev(P, () => { const L = window.__ironlog; L.ACT.undo(); L.state.breaks = [{ id: '2026-12-10', k: 'rest', from: '2026-12-10', to: '2026-12-11' }]; L.invalidate(); L.render(); });
    const pa = await ev(P, () => { const L = window.__ironlog; const p = L.planAhead('2026-12-14'); return Object.fromEntries(Object.entries(p).map(([d, v]) => [d, v.day.name])); });
    ok(!pa['2026-12-10'] && !pa['2026-12-11'] && pa['2026-12-12'] && pa['2026-12-12'] === 'Rest', '7. rest days hold a cycle: nothing on them, and it goes on after them where it stood', pa);
    ok(!P.errors.length, '7. no page error', P.errors);
    await P.ctx.close();
  }

  if (run(8)) {
    const P = await lifter({ sessions: fullWeeks('2026-11-16', 3) });
    await P.page.click('#view [data-act="brkOpen"]'); await wait(150);
    await P.page.click('#modal [data-act="brkKind"][data-k="injury"]');
    /* 3.0's sheet: the five joints in a row, the body under "A Muscle Instead", the lifts the area holds in a line, and
       how long as a field, "1 Week, Then Ask" (2.98: the body always there, the area's name over it, lengths as buttons
       and "Asks how you are on Dec 16."; the day it asks is in what is stored, below). */
    const injFor = async n => { await P.page.selectOption('#modal select[data-bind="brkInjFor"]', String(n)); await wait(60); };
    await P.page.click('#modal [data-act="brkBody"]');
    await P.page.click('#modal .brk-j.j-knl');
    await injFor(7);
    const s = await ev(P, () => { const m = document.querySelector('#modal .sheet.brk'), f = m.querySelector('select[data-bind="brkInjFor"]'); return { who: [...m.querySelectorAll('.seg.five [data-act="brkArea"][aria-pressed="true"]')].map(b => b.innerText.trim()).join('|'), knee: m.querySelector('.brk-j.j-knl').getAttribute('aria-pressed'), note: [...m.querySelectorAll('p.small')].map(p => p.innerText).join(' | '), len: f.options[f.selectedIndex].textContent.trim(), go: m.querySelector('[data-act="brkGo"]').innerText.trim() }; });
    ok(s.who === 'Knee' && s.knee === 'true' && /^Barbell Back Squat won't go up until it's better\.$/.test(s.note) && s.len === '1 Week, Then Ask' && s.go === 'Go Easy on My Knee', '8. the knee tapped on the body, for a week: Go Easy on My Knee, its lift named, asked about after a week', s);
    // A note typed, then a length picked and the knee tapped again (the sheet drawn again keeps it), as the injury sheet before 2.83 took one (NEW-287).
    await injFor(14); await P.page.fill('#injNote', 'left knee, squats only');
    await injFor(7); await P.page.click('#modal .brk-j.j-knl'); await wait(60);
    const kept = await ev(P, () => (document.getElementById('injNote') || {}).value);
    await P.page.click('#modal [data-act="brkGo"]'); await wait(150);
    const inj = await ev(P, () => window.__ironlog.state.injuries.map(x => ({ m: x.m, note: x.note, date: x.date, ask: x.ask })));
    ok(kept === 'left knee, squats only' && JSON.stringify(inj) === JSON.stringify([{ m: 'j_knee', note: 'left knee, squats only', date: WED, ask: '2026-12-16' }]), '8. flagged from today with its note, asked about a week on', { kept, inj });
    await P.page.click('#view [data-act="brkOpen"]'); await wait(150);
    const listed = await ev(P, () => ([...document.querySelectorAll('#modal .brk-rows li.k-inj small')].map(x => x.innerText)));
    ok(listed.length === 1 && /left knee, squats only/.test(listed[0]), "8. On and Planned shows the knee with its note", listed);
    await ev(P, () => window.__ironlog.ACT.mClose());
    await P.ctx.close();
    // In between it is one line on Today (3.1; 3.0 kept it open every day): the area and since when. A tap opens what it holds back, and "It's Better".
    const box = p => ev(p, () => { const d = document.querySelector('#view [data-mkey="injuries"]'); return d && { open: d.open, high: Math.round(d.getBoundingClientRect().height), line: d.querySelector('summary').innerText.replace(/\s+/g, ' ').trim(), better: !!d.querySelector('[data-act="injClear"]')?.checkVisibility() }; });
    const M = await lifter({ clock: '2026-12-11', sessions: fullWeeks('2026-11-16', 3), injuries: [{ id: 'j1', m: 'j_knee', note: 'left knee', date: WED, ask: '2026-12-16' }] });
    const shut = await box(M); ok(shut && !shut.open && shut.high < 80 && shut.line === 'Injuries Knee, since Dec 9' && !shut.better, '8. two days in, the knee is one line on Today: "Knee, since Dec 9"', shut);
    await M.page.click('#view [data-mkey="injuries"] > summary'); await wait(400); const opened = await box(M), says = await ev(M, () => document.querySelector('#view [data-mkey="injuries"]').innerText.replace(/\s+/g, ' '));
    ok(opened.open && opened.better && /left knee/.test(says) && /Barbell Back Squat/.test(says), '8. a tap opens its note, the lift it holds back and "It\'s Better"', { opened, says }); await M.ctx.close();
    const D = await lifter({ clock: WED, sessions: fullWeeks('2026-11-16', 3), injuries: [{ id: 'j1', m: 'j_knee', note: '', date: WED, ask: '2026-12-16' }] }); ok((await box(D)).open, '8. on the day it starts it is open'); await D.ctx.close();
    // A week on: Today asks; Clear It; Ease Back In.
    const Q = await lifter({ clock: '2026-12-16', sessions: fullWeeks('2026-11-16', 3), injuries: [{ id: 'j1', m: 'j_knee', note: '', date: WED, ask: '2026-12-16' }] });
    // 3.0 asks in a section of Today's own, "Injuries", under the card: "Knee, feeling better?" with "It's Better" (2.98: a banner on the card, "Ready to come back?" with "Clear It").
    const ban = await ev(Q, () => { const b = document.querySelector('#view [data-act="injClear"]'), s = b && b.closest('section, details, .card'); return s ? s.innerText.replace(/\s+/g, ' ').trim() : ''; });
    ok(/^Injuries Knee, feeling better\? /.test(ban) && /It's Better/.test(ban), '8. a week on, Today asks about the knee', ban);
    await Q.page.click('#view [data-act="injClear"]'); await wait(150);
    const sh = await ev(Q, () => [...document.querySelectorAll('#modal [data-act="injBackGo"] b')].map(b => b.innerText));
    ok(JSON.stringify(sh) === JSON.stringify(['Ease Back In', 'Pick Up Where I Left Off']), '8. the one ask: Ease Back In or Pick Up Where I Left Off', sh);
    await Q.page.click('#modal [data-how="ease"]'); await wait(150);
    /* 3.0 keeps a cleared injury in the log with the day it ended (to), so the weeks it covered stay known; the ones
       still looked after are those with no such day (2.98 took a cleared one out of the list). */
    const q = await ev(Q, () => { const L = window.__ironlog; return { inj: L.state.injuries.filter(x => x.to === undefined).length, kept: JSON.stringify(L.state.injuries.map(x => ({ m: x.m, date: x.date, to: x.to }))), asks: !!document.querySelector('#view [data-act="injClear"]'), ease: L.state.ease }; });
    ok(q.inj === 0 && q.kept === JSON.stringify([{ m: 'j_knee', date: WED, to: '2026-12-16' }]) && !q.asks && JSON.stringify(q.ease) === JSON.stringify([{ id: 'j_knee', on: '2026-12-16' }]), '8. Ease Back In clears the knee and eases its lifts back', q);
    await ev(Q, () => { const L = window.__ironlog; L.ui.todayDay = 3; L.render(); });
    await Q.page.click('#view .hero [data-act="startSession"]'); await wait(200);
    const b = await ev(Q, () => { const D = window.__ironlog.state.draft; const x = D && D.ex.find(q => q.exId === 'backSquat'); return x ? { light: !!x.light, sets: x.sets.length } : null; });
    ok(b && b.light && b.sets === 2, "8. the knee's lift, the squat, comes back lighter: half its sets at about 90%", b);
    await Q.ctx.close();
    // Pick Up Where I Left Off: no ease, the targets as before.
    const R = await lifter({ clock: '2026-12-16', sessions: fullWeeks('2026-11-16', 3), injuries: [{ id: 'j1', m: 'j_knee', note: '', date: WED, ask: '2026-12-16' }] });
    await R.page.click('#view [data-act="injClear"]'); await wait(150);
    await R.page.click('#modal [data-how="pick"]'); await wait(150);
    ok(await ev(R, () => window.__ironlog.state.injuries.filter(x => x.to === undefined).length === 0 && !document.querySelector('#view [data-act="injClear"]') && window.__ironlog.state.ease === undefined), '8. Pick Up Where I Left Off clears it with nothing eased');
    await R.ctx.close();
  }

  if (run(9)) {
    // Seven weeks done in full, every lift where it was, and this week's Monday and Tuesday, so nothing is carried over
    // to ask first.
    const still = () => fullWeeks('2026-10-19', 7, () => false, 0), done = [...still(), [MON, 0, 100, 8], ['2026-12-08', 1, 100, 8]];
    const P = await lifter({ sessions: done });
    // 3.0's card holds one message at a time, in one place (#notice), in its kind's colour: the offer is "A deload?" with "Plan" and a ✕ named "Not Now" (2.98: a banner, "A lighter week?").
    const ban = await ev(P, () => ((document.querySelector('#view .hero #notice.k-deload') || {}).innerText || '').replace(/\s+/g, ' ').trim());
    ok(/^Time for a deload\? 7 full weeks without one\. Take one if you feel run down\. Plan$/.test(ban) && !/due/i.test(ban), '9. after seven straight full weeks with no lift up the card offers a lighter week, never due', ban);
    await P.page.click('#view #notice [data-act="brkOpen"]'); await wait(150);
    ok(await ev(P, () => { const m = window.__ironlog.ui.modal; return !!m && m.kind === 'brk' && m.k === 'deload'; }), '9. Plan opens Take a Break on a deload');
    await ev(P, () => window.__ironlog.ACT.mClose());
    await P.page.click('#view #notice [data-act="deloadAskNo"][aria-label="Not Now"]'); await wait(150);
    ok(await ev(P, () => !document.querySelector('#view #notice.k-deload') && !/deload\?/i.test(document.querySelector('#view .hero').innerText)), '9. Not Now puts it off');
    await ev(P, () => { const L = window.__ironlog; L.render(); });
    ok(await ev(P, () => !document.querySelector('#view #notice.k-deload') && !/deload\?/i.test(document.querySelector('#view .hero').innerText)), '9. and it stays off for this run of weeks');
    await P.ctx.close();
    const Q = await lifter({ sessions: done, breaks: [{ k: 'deload', from: '2026-12-14', to: '2026-12-20' }] });
    ok(await ev(Q, () => !document.querySelector('#view #notice.k-deload') && !/deload\?/i.test(document.querySelector('#view .hero').innerText) && window.__ironlog.lighterOffer() === null), '9. none with a deload planned');
    await Q.ctx.close();
    const R = await lifter({ sessions: done, breaks: [{ k: 'rest', from: '2026-11-16', to: '2026-11-22' }] });
    ok(await ev(R, () => window.__ironlog.lighterOffer() === null), '9. none two weeks after a rest week');
    await R.ctx.close();
    // The same seven weeks with every lift 5 lb up a week: nothing to take a break from.
    const U = await lifter({ sessions: [...fullWeeks('2026-10-19', 7), [MON, 0, 135, 8], ['2026-12-08', 1, 135, 8]] });
    ok(await ev(U, () => !document.querySelector('#view #notice.k-deload') && !/deload\?/i.test(document.querySelector('#view .hero').innerText) && window.__ironlog.lighterOffer() === null), '9. none while the lifts go up');
    await U.ctx.close();
  }

  if (run(10)) {
    const sessions = [['2026-10-26', 0, 200, 8], ['2026-11-02', 0, 200, 8], ['2026-11-09', 0, 205, 8], ['2026-11-16', 0, 205, 8], ['2026-11-23', 0, 170, 8], ['2026-11-30', 0, 210, 8]];
    const P = await lifter({ sessions, breaks: [{ k: 'deload', from: '2026-11-23', to: '2026-11-29' }] });
    // A lift's chart is on its own page in 3.0, and a muscle's weekly sets on the muscle's (2.98: both in Stats' folds).
    await ev(P, () => { const L = window.__ironlog; L.ui.tab = 'dash'; L.render(); L.ACT.liftOpen({ dataset: { ex: 'bench' } }); });
    await P.page.waitForFunction(() => window.Chart && !!window.Chart.getChart('chEx'), null, { timeout: 15000 }).catch(() => {});
    await wait(300);
    // 3.0's chart has no legend: a point off the line says what it is when touched, "Deload: not in the trend" (2.98 named its points "Deload" in the legend).
    const c = await ev(P, () => { const ch = window.Chart && window.Chart.getChart('chEx'); if (!ch) return null; const t = ch.options.plugins.tooltip.callbacks;
      return ch.data.datasets.map((d, i) => ({ said: d.data.length && i < 2 ? d.data.map((p, j) => t.afterLabel({ datasetIndex: i, dataIndex: j, parsed: { x: p.x } })).filter(Boolean).join('|') : '', n: d.data.length, line: d.showLine !== false })); });
    ok(c && c[0].n === 5 && !/Deload/.test(c[0].said) && c[1] && c[1].said === 'Deload: not in the trend' && c[1].n === 1 && c[1].line === false, "10. the lift chart's line joins the five sessions around the deload, which is a point of its own", c);
    await ev(P, () => { const L = window.__ironlog; L.ACT.pageUp(); L.ACT.muscleOpen({ dataset: { m: 'chest' } }); });
    await P.page.waitForFunction(() => window.Chart && !!window.Chart.getChart('chMuscle'), null, { timeout: 15000 }).catch(() => {});
    await wait(300);
    const v = await ev(P, () => { const ch = window.Chart && window.Chart.getChart('chMuscle'); if (!ch) return null; const i = ch.data.labels.findIndex(l => Array.isArray(l) && l.includes('Deload')); return { i, pat: i >= 0 && typeof ch.data.datasets[0].backgroundColor[i] === 'object', plain: typeof ch.data.datasets[0].backgroundColor[i - 1] === 'string' }; });
    ok(v && v.i >= 0 && v.pat && v.plain, "10. the weekly sets chart stripes the deload week and names it under its date", v);
    ok(!P.errors.length, '10. no page error', P.errors);
    await P.ctx.close();
  }

  if (run(11)) {
    const P = await lifter();
    const r = await ev(P, () => { const L = window.__ironlog; const S = JSON.parse(JSON.stringify(L.state));
      S.breaks = [{ k: 'rest', from: '2026-12-10', to: '2026-12-08' }, { id: 'zz', to: '2026-12-13', k: 'deload', from: '2026-12-07', x: 1 }, { day: 'd2', k: 'skip', part: 2, r: 'R1', on: '2026-12-08', t: 1765220000000 }, { k: 'skip', on: '2026-12-09', r: 'R1', day: 'd3' }, { k: 'rest', from: '2026-12-07', to: '2026-12-07' }, { k: 'nope' }];
      S.ease = [{ id: 'j_knee', on: '2026-12-01' }, { id: 'nope', on: '2026-12-01' }, { id: 'j_knee', on: '2026-11-01' }];
      S.weekPlans = [{ id: '2026-12-07', r: 'R1', n: 3 }, { id: '2026-12-08', r: 'R1', n: 3 }, { id: '2026-11-30', r: '', n: 2 }, { id: '2026-11-23', r: '', n: 1 }, { id: '2026-11-16', r: 'R1', n: 15 }, { id: '2026-11-09', n: 3 }];
      S.injuries = [{ id: 'a', m: 'j_hip', note: '', date: '2026-12-01', ask: '2026-12-08' }, { id: 'b', m: 'j_knee', note: '', date: '2026-12-01', ask: 'soon' }];
      const n = L.normalize(S); const e = L.normalize(JSON.parse(JSON.stringify(L.state)));
      return { b: JSON.stringify(n.breaks), ease: JSON.stringify(n.ease), plans: JSON.stringify(n.weekPlans), inj: n.injuries.map(x => x.ask || null), none: ['breaks', 'ease', 'weekPlans'].some(k => k in e || k in e.settings) };
    });
    ok(r.b === JSON.stringify([{ id: '2026-12-07', k: 'deload', from: '2026-12-07', to: '2026-12-13' }, { id: '2026-12-08:R1:d2:2', k: 'skip', on: '2026-12-08', r: 'R1', day: 'd2', part: 2, t: 1765220000000 }]), "11. breaks kept checked, sorted, in one key order and each named by its own fields (a span by its first day, so of two starting one day the first kept); a span ending before it starts, a skip without the moment it was made (every skip the app makes has it) and an unknown kind dropped", r.b);
    ok(r.ease === JSON.stringify([{ id: 'j_knee', on: '2026-11-01' }]), '11. ease kept for a muscle or a joint only, one record an area', r.ease);
    ok(r.plans === JSON.stringify([{ id: '2026-11-23', r: '', n: 1 }, { id: '2026-12-07', r: 'R1', n: 3 }, { id: '2026-12-08', r: 'R1', n: 3 }]), "11. a week's plan kept on the day its week began (any weekday since 2.84) with a routine and 1 to 14 workouts, or Freestyle's one; in date order", r.plans);
    ok(JSON.stringify(r.inj) === JSON.stringify(['2026-12-08', null]) && r.none === false, "11. an injury's ask kept as a date, else absent; a log with no breaks has none of the lists, in its settings or beside them", r);
    await P.ctx.close();
  }

  if (run(12)) {
    for (const w of [390, 375, 320]) {
      const P = await lifter({ w, h: 760, sessions: fullWeeks('2026-11-16', 3) });
      const r = await ev(P, () => { const h = document.querySelector('#view .hero'); const row = h.querySelector('[data-act="brkOpen"]').parentElement; const rs = [...row.children].map(c => c.getBoundingClientRect()); const cg = parseFloat(getComputedStyle(row).columnGap) || 0; const gap = row.getBoundingClientRect().width - rs.reduce((a, x) => a + x.width, 0) - cg * (rs.length - 1); return {
        more: !!document.querySelector('[data-act="heroMore"]') || /More Options/.test(h.innerText), // The triangle (3.0): drawn by the button's own style after its words, 9 by 6 px, a shape cut to point down (2.98: a drawing inside the button).
        dd: [...row.querySelectorAll('.dd')].map(b => { const a = getComputedStyle(b, '::after'); return b.innerText.trim() + (a.content !== 'none' && a.display !== 'none' && parseFloat(a.width) >= 8 && parseFloat(a.height) >= 5 && /polygon/.test(a.clipPath) && parseFloat(a.opacity) > 0.3 ? '▾' : ''); }),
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
    /* Today's card. 3.0 says what became of today's workout after the date (eye: "Wed Dec 9 · Skipped", "· Done"), its
       one message in #notice (ban), and the next workout in a line at its foot with a small "Start Now" (next); 2.98 said
       them in a note under the title (.hero-note) and a banner (.kban). */
    const card = P => ev(P, () => { const h = document.querySelector('#view .hero'), t = q => { const e = h.querySelector(q), out = []; if (e) for (let w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), n; (n = w.nextNode());) { const x = n.textContent.replace(/\s+/g, ' ').trim(); if (x) out.push(x); } return out.join(' '); }; return { h2: ((h.querySelector('h2') || {}).textContent || '').trim(), note: ((h.querySelector('.hero-note') || {}).textContent || '').replace(/\s+/g, ' ').trim(), ban: t('#notice'), sub: ((h.querySelector('h2 + p') || {}).textContent || '').replace(/\s+/g, ' ').trim(), eye: t('.eyebrow'), next: t('.nxt .a'), start: [...h.querySelectorAll('[data-act="startSession"]')].map(b => b.innerText.trim() + (b.closest('.nxt') ? ' (next)' : '')).join('|') }; });
    // REV44-6: a cycle, Day A next; Skip It, then Day B done the same day: Day C is next, Day A said as skipped.
    let P = await lifter({ routine: CYCLE, sessions: [[addD(WED, -2), 3, 100, 8]] });
    await P.page.click('#view .hero [data-act="startAltOpen"]'); await wait(120);
    await P.page.click('#modal [data-act="altGo"][data-go="skipIt"]'); await wait(150);
    const c0 = await card(P);
    await P.page.click('#view .hero [data-act="startSession"]'); await wait(200); await finish(P); await wait(200);
    const c1 = await card(P);
    const strip = await ev(P, () => [...document.querySelectorAll('#view .cyc .c')].map(e => e.getAttribute('data-tip')));
    ok(c0.h2 === 'Day B' && c0.start === 'START WORKOUT' && c1.h2 === 'Day B' && /· Done$/.test(c1.eye) && /^Next, Friday Day C /.test(c1.next) && /Day A, skipped this round/.test(strip.join('|')) && /Day B, done this round/.test(strip.join('|')), '13. REV44-6: on a cycle, Skip It then the next workout done that day: Day C is next, and Day A reads skipped, not done', { c0, c1, strip });
    await P.ctx.close();
    // REV44-7: Wed Dec 16 opened ahead; Skip It skips that day, not this week's Wednesday.
    P = await lifter({ sessions: [[MON, 0, 100, 8], ['2026-12-08', 1, 100, 8]] });
    // 3.0 opens a day ahead as a sheet of its own (a tap on it in This Week or the calendar), with its own Skip It (2.98 put the day on Today's card, and Change skipped it).
    await ev(P, () => window.__ironlog.ACT.dayOpen({ dataset: { date: '2026-12-16' } })); await wait(150);
    await P.page.click('#modal [data-act="skipIt"][data-date="2026-12-16"]'); await wait(150);
    let r = await ev(P, () => { const L = window.__ironlog; return { skips: (L.state.breaks || []).filter(b => b.k === 'skip').map(b => b.on), now: L.weekNeed('2026-12-07'), next: L.weekNeed('2026-12-14') }; });
    const t7 = await toastText(P);
    ok(JSON.stringify(r.skips) === '["2026-12-16"]' && r.now === 5 && r.next === 4 && /^Shoulders on Dec 16 skipped\./.test(t7), '13. REV44-7: Skip It on a day opened ahead skips that day: this week still asks 5, the week of Dec 14 asks 4', { r, t7 });
    await P.ctx.close();
    // REV44-14: Wednesday, Mon and Tue done; today's Shoulders skipped: the card moves on to Legs.
    P = await lifter({ sessions: [[MON, 0, 100, 8], ['2026-12-08', 1, 100, 8]] });
    await P.page.click('#view .hero [data-act="startAltOpen"]'); await wait(120);
    await P.page.click('#modal [data-act="altGo"][data-go="skipIt"]'); await wait(150);
    const c14 = await card(P);
    ok(c14.eye === 'Wed Dec 9 · Skipped' && c14.h2 === 'Shoulders' && c14.sub === "It won't count as missed" && /^Next, tomorrow Legs 1 exercise · 3 sets · /.test(c14.next) && c14.start === 'Start Now (next)', "13. REV44-14: today's own workout skipped: the card says Shoulders was skipped and that Legs is next, tomorrow", c14);
    await P.ctx.close();
    // REV44-11: Freestyle, Mon and Tue of the routine not done: nothing is carried over on the Blank Session card.
    P = await lifter({ settings: { todayStart: 'free' } });
    const c11 = await card(P);
    ok(c11.h2 === 'Freestyle' && c11.eye === 'Wed Dec 9' && !/Carried over|Left over from/.test(c11.ban) && !/Carried over|Left over from/.test(await ev(P, () => document.querySelector('#view .hero').innerText)), '13. REV44-11: Freestyle follows no routine, so its card carries nothing over', c11);
    await P.ctx.close();
    // REV44-17: a knee flagged since Nov 20 with a note, flagged again for a week: its first day and note kept.
    const flagKnee = async P => { await ev(P, () => window.__ironlog.ACT.brkOpen({ dataset: { k: 'injury' } })); await wait(120);
      await P.page.click('#modal [data-act="brkBody"]'); await P.page.click('#modal .brk-j.j-knl'); await P.page.selectOption('#modal select[data-bind="brkInjFor"]', '7'); await P.page.click('#modal [data-act="brkGo"]'); await wait(150); };
    // The injuries still looked after: 3.0 keeps a cleared one in the log, last, with the day it ended (to), so n counts those with none.
    const knee = P => ev(P, () => { const L = window.__ironlog; const open = L.state.injuries.filter(q => q.to === undefined), x = open[0]; return { n: open.length, all: L.state.injuries.length, inj: x && { m: x.m, note: x.note, date: x.date, ask: x.ask }, ease: L.state.ease || null }; });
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
    ok(JSON.stringify(eased) === JSON.stringify([{ id: 'j_knee', on: WED }]) && r.n === 1 && r.ease === null, '13. REV44-8: the knee flagged again after Ease Back In ends the easing back owed', { eased, r });
    await ev(P, () => { const L = window.__ironlog; L.ACT.injClear({ dataset: { id: L.state.injuries[0].id } }); }); await wait(120);
    await P.page.click('#modal [data-how="pick"]'); await wait(150);
    r = await ev(P, () => { const L = window.__ironlog; return { ease: L.state.ease || null, easing: L.easing(L.EX('backSquat'), L.today()) }; });
    ok(r.ease === null && r.easing === null, '13. REV44-8: Pick Up Where I Left Off: the squat comes back at its targets, nothing eased', r);
    await P.ctx.close();
    // REV44-12 and REV44-9: the knee cleared with Ease Back In on Thursday, Legs: the card, its preview and the session say
    // 2 sets of the squat, its line Ease Back In; a lift added while easing back goes into the routine at its full 3 sets.
    P = await lifter({ clock: '2026-12-10', sessions: [...fullWeeks('2026-11-16', 3), [MON, 0, 115, 8], ['2026-12-08', 1, 115, 8], [WED, 2, 115, 8]], settings: { hidden: [] }, injuries: [] });
    await ev(P, () => { const L = window.__ironlog; L.act(() => { L.state.ease = [{ id: 'j_knee', on: L.today() }]; }); L.render(); }); await wait(120);
    const c12 = await card(P);
    // 3.0's Workout Preview is open under the card, a line a lift (2.98: a fold to open).
    const pv = await ev(P, () => { const p = document.querySelector('#view .pvw [data-act="liftOpen"][data-ex="backSquat"]'); return p ? p.innerText.replace(/\s+/g, ' ') : ''; });
    await P.page.click('#view .hero [data-act="startSession"]'); await wait(200);
    r = await ev(P, () => { const L = window.__ironlog; const b = L.state.draft.ex[0]; const nb = L.newBlock('legExt', { sets: 3, repMin: 8, repMax: 12, rir: 2, rest: 90, inc: null, ss: null }, { before: L.today() });
      const d = { ...L.state.draft, ex: [...L.state.draft.ex, { ...nb, sets: nb.sets.map(x => ({ ...x, w: 40, r: 10, done: true })) }] };
      const u = L.routineUpdates(d); return { sets: b.sets.length, light: !!b.light, hint: b.hint || '', nb: { light: !!nb.light, full: nb.full, rows: nb.sets.length }, add: u && u.add.map(a => [a.exId, a.plan.sets]) }; });
    ok(/^1 exercise · 2 sets/.test(c12.sub) && /2 × /.test(pv) && r.sets === 2 && r.light && /Ease Back In/.test(r.hint), "13. REV44-12: easing back, the card, its preview and the session each hold the squat's 2 sets, its line saying Ease Back In", { card: c12.sub, pv, r });
    ok(r.nb.light && r.nb.full === 3 && r.nb.rows === 2 && JSON.stringify(r.add) === '[["legExt",3]]', '13. REV44-9: a lift added while easing back goes into the routine with its full 3 sets', r);
    await P.ctx.close();
    // REV44-2 and REV44-18: Friday, a rest week an older build marked this week, the lifter's own deload Dec 8 and 9 inside
    // it: read in on the days the deload leaves, the rest under way is ended as any (Dec 10 kept, the deload's days
    // untouched); last week's is on the Ended list, and Remove takes it off.
    P = await lifter({ clock: '2026-12-11', settings: { restWeeks: ['2026-11-30', MON] }, breaks: [{ k: 'deload', from: '2026-12-08', to: '2026-12-09' }] });
    await ev(P, () => window.__ironlog.ACT.brkOpen({ dataset: {} })); await wait(150);
    const lists = await ev(P, () => [...document.querySelectorAll('#modal .brk-lab')].map(x => x.textContent.trim()));
    await P.page.click('#modal [data-act="brkEnd"][data-from="2026-12-10"]'); await wait(150);
    r = await ev(P, () => { const L = window.__ironlog; return { breaks: (L.state.breaks || []).map(b => `${b.k} ${b.from} ${b.to}`), rw: L.state.settings.restWeeks || null }; });
    ok(JSON.stringify(r.breaks) === JSON.stringify(['rest 2026-11-30 2026-12-06', 'rest 2026-12-07 2026-12-07', 'deload 2026-12-08 2026-12-09', 'rest 2026-12-10 2026-12-10']) && r.rw === null, "13. REV44-2: an older build's rest week keeps the lifter's own deload days inside it, and End on it keeps them", r);
    await ev(P, () => { const L = window.__ironlog; if (!L.ui.modal) L.ACT.brkOpen({ dataset: {} }); }); await wait(150);
    const endedRow = await ev(P, () => !!document.querySelector('#modal [data-act="brkEnd"][data-go="remove"][data-from="2026-11-30"]'));
    if (endedRow) { await P.page.click('#modal [data-act="brkEnd"][data-go="remove"][data-from="2026-11-30"]'); await wait(150); }
    const left = await ev(P, () => (window.__ironlog.state.breaks || []).map(b => b.from));
    ok(lists.includes('Ended') && endedRow && !left.includes('2026-11-30'), "13. REV44-18: last week's rest week is on the Ended list, and Remove takes it off", { lists, endedRow, left });
    await P.ctx.close();
    // REV44-10: Thursday a rest day, Friday a 4-set day: the week plans 3 + 3 + 3 + 4 = 13 hard sets, a whole number; with
    // Wednesday a one-day deload instead, 3 + 3 + 2 + 3 + 4 = 15 on Wednesday and Thursday alike.
    const W4 = JSON.parse(JSON.stringify(WEEKLY)); W4.days[4].items[0].sets = 4;
    P = await lifter({ routine: W4, breaks: [{ k: 'rest', from: '2026-12-10', to: '2026-12-10' }] });
    const a10 = await ev(P, () => window.__ironlog.weekStats().tgt);
    await P.ctx.close();
    P = await lifter({ routine: W4, breaks: [{ k: 'deload', from: WED, to: WED }] });
    const b10 = await ev(P, () => window.__ironlog.weekStats().tgt);
    await P.ctx.close();
    P = await lifter({ routine: W4, clock: '2026-12-10', breaks: [{ k: 'deload', from: WED, to: WED }] });
    const c10 = await ev(P, () => window.__ironlog.weekStats().tgt);
    ok(a10 === 13 && b10 === 15 && c10 === 15, "13. REV44-10: a week's planned sets count its days: 13 with Thursday rested, 15 with a one-day deload, on and after it", { a10, b10, c10 });
    await P.ctx.close();
    // REV44-13: the routine cut to three days on Wednesday after Mon to Wed: the ring and the streak both count the week met.
    P = await lifter({ sessions: [...fullWeeks('2026-11-16', 3).map(x => [...x, { pw: 5 }]), [MON, 0, 125, 8, { pw: 5 }], ['2026-12-08', 1, 125, 8, { pw: 5 }], [WED, 2, 125, 8, { pw: 5 }]] });
    r = await ev(P, () => { const L = window.__ironlog; L.act(() => { const R = L.state.routines[0]; for (const i of [3, 4]) { R.days[i].rest = true; R.days[i].items = []; } }); const w = L.weekStats(); const k = L.weekStreak(); return { ring: [w.doneDays, w.planDays], done: k.done, weeks: k.weeks }; });
    ok(r.ring.join('/') === '3/3' && r.done && r.weeks === 4, '13. REV44-13: a routine cut to three days midweek: ring and streak both count this week met', r);
    await P.ctx.close();
    // REV44-13 (a): a past week with two rest days and its three workouts done says 3 of 3, as the streak counts it.
    P = await lifter({ sessions: fullWeeks('2026-11-23', 2, d => d === '2026-11-23' || d === '2026-11-24').map(x => [...x, { pw: 5 }]), breaks: [{ k: 'rest', from: '2026-11-23', to: '2026-11-24' }] });
    const sub13 = await ev(P, async () => { const L = window.__ironlog; for (let i = 0; i < 2; i++) { L.ACT.wkStep({ dataset: { v: '-1' } }); await new Promise(q => setTimeout(q, 60)); } return (document.querySelector('[data-mkey="week"] .sec-s') || {}).textContent || ''; });
    ok(/^3 of 3 workouts$/.test(sub13.trim()), "13. REV44-13: a past week with two rest days says its sessions against what it asked: 3 of 3", sub13);
    await P.ctx.close();
    // REV44-15: last week trained in full with its weekend (nothing planned) marked rest stays in the weekly averages.
    P = await lifter({ sessions: fullWeeks('2026-11-09', 4), breaks: [{ k: 'rest', from: '2026-12-05', to: '2026-12-06' }] });
    r = await ev(P, () => { const a = window.__ironlog.actualAvg4(); return { brk: a ? a._brk : null }; });
    ok(!r.brk, '13. REV44-15: rest on days with nothing planned asks no less, so the week stays in the averages', r);
    await P.ctx.close();
    // REV44-16: a blank session on a deload day is named as every deload is, "(deload)", and History says it once.
    P = await lifter({ breaks: [{ k: 'deload', from: WED, to: WED }] });
    await ev(P, () => window.__ironlog.ACT.startFree({ dataset: {} })); await wait(150);
    // 3.0 keeps "(deload)" out of a workout's name: the workout is marked a deload and its title carries the tag "Deload".
    const n16 = await ev(P, () => { const d = window.__ironlog.state.draft, h = [...document.querySelectorAll('#view h1, #view h2')].find(e => /Freestyle/i.test(e.textContent)); return { name: d.dayName, deload: d.deload, title: h ? h.innerText.replace(/\s+/g, ' ').trim() : '' }; });
    ok(n16.name === 'Freestyle' && n16.deload === true && /^Freestyle Deload$/i.test(n16.title), '13. REV44-16: a blank session on a deload day is Freestyle, tagged Deload', n16);
    ok(!P.errors.length, '13. no page errors', P.errors);
    await P.ctx.close();
    // The recheck of those fixes (REV45), each failing on e288e90.
    // REV45-1: a cycle, Wednesday, a deload from today for a week (the sheet's default): the week plans fewer sets, though
    // fewer than a deload all week.
    const cyc = async breaks => { const Q = await lifter({ routine: CYCLE, breaks }); const v = await ev(Q, () => window.__ironlog.weekStats().tgt); await Q.ctx.close(); return v; };
    const r1 = { none: await cyc(null), all: await cyc([{ k: 'deload', from: MON, to: addD(MON, 6) }]), week: await cyc([{ k: 'deload', from: WED, to: addD(WED, 6) }]) };
    ok(r1.all < r1.week && r1.week < r1.none, "13. REV45-1: a cycle's deload from Wednesday lowers the week's planned sets, by less than a deload all week", r1);
    // REV45-3: the lifter's rest Mon to Wed, Take a Break opened Wednesday 23:50 and End tapped at 00:05: the rest kept.
    P = await lifter({ clock: WED, breaks: [{ k: 'rest', from: MON, to: WED }] });
    await ev(P, () => window.__ironlog.ACT.brkOpen({ dataset: {} })); await wait(120);
    await ev(P, () => { const R = Date; const off = new R('2026-12-10T00:05:00').getTime() - R.now(); class D extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } } window.Date = D; });
    await P.page.click(`#modal [data-act="brkEnd"][data-from="${MON}"]`); await wait(150);
    r = await ev(P, () => (window.__ironlog.state.breaks || []).map(b => `${b.k} ${b.from} ${b.to}`));
    ok(JSON.stringify(r) === JSON.stringify([`rest ${MON} ${WED}`]), '13. REV45-3: End on a row drawn before midnight, tapped after it, keeps the days the rest had', r);
    await P.ctx.close();
    // REV45-4: Wednesday, Shoulders skipped, then done anyway: said as done today.
    P = await lifter({ sessions: [[MON, 0, 100, 8], ['2026-12-08', 1, 100, 8]] });
    await P.page.click('#view .hero [data-act="startAltOpen"]'); await wait(120);
    await P.page.click('#modal [data-act="altGo"][data-go="skipIt"]'); await wait(150);
    await ev(P, () => window.__ironlog.ACT.dayPick({ dataset: { i: '2' } })); await wait(120);
    await P.page.click('#view .hero [data-act="startSession"]'); await wait(200); await finish(P); await wait(200);
    const c4 = await card(P);
    ok(c4.eye === 'Wed Dec 9 · Done' && c4.h2 === 'Shoulders' && c4.sub === '3 sets' && !/skipped/i.test(c4.eye + c4.sub + c4.ban) && /^Next, tomorrow Legs 1 exercise · 3 sets · /.test(c4.next), '13. REV45-4: a workout skipped and then done anyway is said as done today', c4);
    await P.ctx.close();
    // REV46-1: a skip with no time is not kept (section 11), so a cycle never has to guess its place among the day's
    // sessions.
    P = await lifter({ routine: CYCLE, sessions: [[addD(WED, -2), 3, 100, 8]], breaks: [{ k: 'skip', on: WED, r: 'R2', day: 'c1' }] });
    const c5 = await ev(P, () => ({ breaks: window.__ironlog.state.breaks || null, h2: document.querySelector('#view .hero h2').innerText }));
    ok(c5.breaks === null, '13. REV46-1: a skip with no time is not kept', c5);
    await P.ctx.close();
    // REV46-2: a rest week an older build marked (Dec 7 to 13), Take a Break opened Saturday and End tapped the next
    // Wednesday: its own days stay rest, as the lifter's, and Monday and Tuesday after it do not become rest.
    P = await lifter({ clock: '2026-12-12', settings: { restWeeks: [MON] } });
    await ev(P, () => window.__ironlog.ACT.brkOpen({ dataset: {} })); await wait(120);
    await ev(P, () => { const R = Date; const off = new R('2026-12-16T09:00:00').getTime() - R.now(); class D extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } } window.Date = D; });
    await P.page.click(`#modal [data-act="brkEnd"][data-from="${MON}"]`); await wait(150);
    r = await ev(P, () => { const L = window.__ironlog; return { breaks: (L.state.breaks || []).map(b => `${b.k} ${b.from} ${b.to}`), rw: L.state.settings.restWeeks || null, need: L.weekNeed('2026-12-14'), past: L.weekNeed('2026-12-07') }; });
    ok(JSON.stringify(r.breaks) === JSON.stringify([`rest ${MON} 2026-12-13`]) && r.rw === null && r.need === 5 && r.past === 0, "13. REV46-2: End on an older build's rest week, tapped days after it ended, keeps its own days and no others", r);
    ok(!P.errors.length, '13. no page errors (the rechecks)', P.errors);
    await P.ctx.close();
  }

  if (run(14)) {
    const path = require('path');
    const { phoneOf, accountOf, tabGroup, sourceAt } = require('./sim');
    const { rowsDb } = require('./rowsdb');
    const SRC = process.env.BREAKS_SRC || path.join(__dirname, '..');
    // Each build in its own place: the log's own list of records here, its settings in a build that kept them there.
    const own = E => { const n = E.normalize({ breaks: [{ k: 'rest', from: '2026-01-05', to: '2026-01-05' }] }); return !!(n.breaks && n.breaks[0] && n.breaks[0].id); };
    const spans = E => ((own(E) ? E.state.breaks : E.state.settings.breaks) || []).filter(b => b.k !== 'skip').map(b => `${b.k} ${b.from} ${b.to}`).sort();
    const addSpan = (P, k, from, to) => P.E.act(() => { const S = P.E.state; if (own(P.E)) S.breaks = [...(S.breaks || []), { id: from, k, from, to }].sort((a, b) => (a.from < b.from ? -1 : 1)); else S.settings.breaks = [...(S.settings.breaks || []), { k, from, to }].sort((a, b) => (a.from < b.from ? -1 : 1)); }, { undo: true });
    const mk = (id, date) => ({ id, date, dayIdx: 0, dayName: 'Day 1', notes: '', ex: [{ exId: 'bench', sets: [{ w: 60, r: 8, rir: 2 }] }] });
    const turn = () => new Promise(r => setImmediate(r));
    const T0 = Date.UTC(2026, 11, 7, 10);
    // Two tabs of one phone, each adding a break in the same moment, before either hears the other.
    {
      const G = tabGroup(); const clock = { t: T0 };
      const A = await phoneOf(SRC, { name: 'tabA', clock, seed: 1, group: G }).start(S => { S.sessions.push(mk('s1', '2026-11-30')); S.settings.onboarded = true; });
      const B = await phoneOf(SRC, { name: 'tabB', clock, seed: 2, group: G }).start();
      await turn(); await turn(); clock.t += 5000;
      addSpan(A, 'rest', '2026-12-21', '2026-12-27'); clock.t += 1000; addSpan(B, 'deload', '2027-01-04', '2027-01-10');
      for (let i = 0; i < 6; i++) { await turn(); clock.t += 1000; await A.tick(); await B.tick(); }
      const want = ['deload 2027-01-04 2027-01-10', 'rest 2026-12-21 2026-12-27'];
      ok(JSON.stringify(spans(A.E)) === JSON.stringify(want) && JSON.stringify(spans(B.E)) === JSON.stringify(want), '14. two tabs each adding a break in the same moment keep both, in each tab', { A: spans(A.E), B: spans(B.E) });
    }
    // REV48-3: two tabs, each setting a break over days of the other's in the same moment. A day is in one break at
    // most: the later start takes its days, as setting it in one tab would have, in both tabs alike; removing it then
    // leaves the rest's own days.
    {
      const G = tabGroup(); const clock = { t: T0 };
      const A = await phoneOf(SRC, { name: 'tabA', clock, seed: 11, group: G }).start(S => { S.sessions.push(mk('s1', '2026-11-30')); S.settings.onboarded = true; });
      const B = await phoneOf(SRC, { name: 'tabB', clock, seed: 12, group: G }).start();
      await turn(); await turn(); clock.t += 5000;
      addSpan(A, 'rest', '2026-12-21', '2026-12-27'); clock.t += 1000; addSpan(B, 'deload', '2026-12-23', '2026-12-24');
      for (let i = 0; i < 6; i++) { await turn(); clock.t += 1000; await A.tick(); await B.tick(); }
      const want = ['deload 2026-12-23 2026-12-24', 'rest 2026-12-21 2026-12-22', 'rest 2026-12-25 2026-12-27'];
      ok(JSON.stringify(spans(A.E)) === JSON.stringify(want) && JSON.stringify(spans(B.E)) === JSON.stringify(want), '14. REV48-3: two tabs setting breaks that cross in the same moment keep each day in one break, the later start taking its days, in each tab', { A: spans(A.E), B: spans(B.E) });
      const norm = A.E.normalize({ breaks: [{ id: '2026-12-21', k: 'rest', from: '2026-12-21', to: '2026-12-27' }, { id: '2026-12-23', k: 'deload', from: '2026-12-23', to: '2026-12-24' }] }).breaks;
      ok(JSON.stringify((norm || []).map(b => `${b.k} ${b.from} ${b.to}`).sort()) === JSON.stringify(want), '14. REV48-3: a log holding two breaks that cross reads as the same three, each day in one', norm);
    }
    // REV48-5: the same area flagged on the phone and in the account before a first sign-in is one injury: the first
    // day and note of the one flagged first, the other's note where it has none, the ask of the one flagged later.
    {
      const R = await rowsDb(); const C = accountOf({ rows: { R, name: 'acct-one-knee' } }); const clock = { t: T0 };
      const A = await phoneOf(SRC, { name: 'A', clock, seed: 111 }).start(S => { S.sessions.push(mk('s1', '2026-11-30'), mk('s2', '2026-11-23')); S.settings.onboarded = true; S.injuries = [{ id: 'ia', m: 'j_knee', note: '', date: '2026-11-20' }]; });
      clock.t += 2000; await A.tick(); A.signIn(C); await A.sync();
      const B = await phoneOf(SRC, { name: 'B', clock, seed: 112 }).start(S => { S.sessions.push(mk('b1', '2026-12-01')); S.settings.onboarded = true; S.injuries = [{ id: 'ib', m: 'j_knee', note: 'left, squats only', date: '2026-11-25', ask: '2026-12-16' }]; });
      clock.t += 2000; await B.tick(); B.signIn(C); await B.sync();
      for (let i = 0; i < 3; i++) { clock.t += 61000; for (const P of [A, B]) { await P.tick(); await P.sync(); } }
      const inj = P => P.E.state.injuries.map(i => `${i.m} ${i.date} ${i.note} ${i.ask || '-'}`);
      const want = ['j_knee 2026-11-20 left, squats only 2026-12-16'];
      ok(JSON.stringify(inj(A)) === JSON.stringify(want) && JSON.stringify(inj(B)) === JSON.stringify(want), '14. REV48-5: the knee flagged on the phone and in the account is one injury after a first sign-in, on both phones', { A: inj(A), B: inj(B) });
    }
    // A first sign-in: a phone with a log of its own, a rest planned, an area eased back in and an injury flagged,
    // signing in to an account that holds more sessions.
    {
      const R = await rowsDb(); const C = accountOf({ rows: { R, name: 'acct-first-join' } }); const clock = { t: T0 };
      const A = await phoneOf(SRC, { name: 'A', clock, seed: 101 }).start(S => { S.sessions.push(mk('s1', '2026-11-30'), mk('s2', '2026-11-23'), mk('s3', '2026-11-16'), mk('s4', '2026-11-09')); S.settings.onboarded = true; });
      clock.t += 2000; await A.tick(); A.signIn(C); await A.sync();
      const B = await phoneOf(SRC, { name: 'B', clock, seed: 102 }).start(S => {
        S.sessions.push(mk('b1', '2026-12-01'), mk('b2', '2026-12-02')); S.settings.onboarded = true;
        S.injuries = [{ id: 'ib', m: 'j_shoulder', note: 'left', date: '2026-12-02', ask: '2026-12-09' }];
        if (own(A.E)) { S.breaks = [{ id: '2026-12-21', k: 'rest', from: '2026-12-21', to: '2026-12-27' }]; S.ease = [{ id: 'j_knee', on: '2026-12-03' }]; }
        else { S.settings.breaks = [{ k: 'rest', from: '2026-12-21', to: '2026-12-27' }]; S.settings.ease = [{ m: 'j_knee', on: '2026-12-03' }]; }
      });
      clock.t += 2000; await B.tick(); B.signIn(C); await B.sync();
      for (let i = 0; i < 3; i++) { clock.t += 61000; for (const P of [A, B]) { await P.tick(); await P.sync(); } }
      const held = P => ({ spans: spans(P.E), ease: ((own(P.E) ? P.E.state.ease : P.E.state.settings.ease) || []).length, inj: P.E.state.injuries.map(i => i.m), sessions: P.E.state.sessions.length });
      const a = held(A), b = held(B);
      ok(JSON.stringify(b.spans) === '["rest 2026-12-21 2026-12-27"]' && b.ease === 1 && JSON.stringify(b.inj) === '["j_shoulder"]' && b.sessions === 6, "14. a first sign-in keeps the phone's break, eased area and injury beside the account's sessions", b);
      ok(JSON.stringify(a) === JSON.stringify(b), '14. and the account\'s other phone holds them too', { a, b });
    }
    // Two phones on an account the rows decide, each adding a break before hearing the other.
    {
      const R = await rowsDb(); const C = accountOf({ rows: { R, name: 'acct-breaks' } }); const clock = { t: T0 };
      const A = await phoneOf(SRC, { name: 'A', clock, seed: 201 }).start(S => { S.sessions.push(mk('s1', '2026-11-30'), mk('s2', '2026-11-23')); S.settings.onboarded = true; });
      clock.t += 2000; await A.tick(); A.signIn(C); await A.sync(); await A.settle();
      const sw = A.E.switchNow ? await A.E.switchNow() : false; await A.sync();
      const B = await phoneOf(SRC, { name: 'B', clock, seed: 202 }).start(); B.signIn(C); await B.sync();
      for (let i = 0; i < 2; i++) { clock.t += 61000; for (const P of [A, B]) { await P.tick(); await P.sync(); } }
      addSpan(A, 'rest', '2026-12-21', '2026-12-27'); addSpan(B, 'deload', '2027-01-04', '2027-01-10');
      for (let i = 0; i < 4; i++) { clock.t += 61000; for (const P of [A, B]) { await P.tick(); await P.sync(); } }
      const want = ['deload 2027-01-04 2027-01-10', 'rest 2026-12-21 2026-12-27'];
      ok(!!sw && JSON.stringify(spans(A.E)) === JSON.stringify(want) && JSON.stringify(spans(B.E)) === JSON.stringify(want), '14. two phones on the account\'s rows, each adding a break before hearing the other, both keep both', { switched: !!sw, A: spans(A.E), B: spans(B.E) });
      ok(![...A.errors(), ...B.errors()].length, '14. no errors logged on either phone', [...A.errors(), ...B.errors()]);
    }
    // A phone still on 2.82 beside this build, on an account its documents decide (2.82 writes the account's core without
    // the lists it does not know): this build asks the account for its own level before it writes, so the 2.82 phone
    // stops, says to update and writes nothing; the break set here stands; updated, that phone syncs again with its log,
    // the change it made while stopped included.
    {
      const OLD = sourceAt('49e6708c6dcc120a8dde94f1b86f20f888e00984');
      const R = await rowsDb(); const C = accountOf({ rows: { R, name: 'acct-old-phone' } }); const clock = { t: T0 };
      const B = await phoneOf(OLD, { name: 'B', clock, seed: 301 }).start(S => { S.sessions.push(mk('s1', '2026-11-30')); S.settings.onboarded = true; });
      clock.t += 2000; await B.tick(); B.signIn(C); await B.sync(); await B.settle();
      for (let i = 0; i < 2; i++) { clock.t += 61000; await B.tick(); await B.sync(); }
      const A = await phoneOf(SRC, { name: 'A', clock, seed: 302 }).start(); A.signIn(C); await A.sync(); await A.settle();
      addSpan(A, 'rest', '2026-12-21', '2026-12-27');
      for (let i = 0; i < 3; i++) { clock.t += 61000; for (const P of [A, B]) { await P.tick(); await P.sync(); } }
      B.E.act(() => { B.E.state.routines[0].name = 'Renamed While Stopped'; });
      for (let i = 0; i < 3; i++) { clock.t += 61000; for (const P of [B, A]) { await P.tick(); await P.sync(); } }
      const stopped = { status: B.E.cloud.status, err: B.E.cloud.err };
      ok(stopped.status === 'offline' && /^Update the app/.test(stopped.err || '') && JSON.stringify(spans(A.E)) === '["rest 2026-12-21 2026-12-27"]' && A.E.state.routines[0].name !== 'Renamed While Stopped', '14. a phone on 2.82 beside this build stops and says to update, writing nothing, and the break set here stands', { stopped, A: spans(A.E), name: A.E.state.routines[0].name });
      const B2 = await phoneOf(SRC, { name: 'B', clock, storage: B.ls, seed: 303 }).start(); B2.signIn(C);
      for (let i = 0; i < 3; i++) { clock.t += 61000; for (const P of [B2, A]) { await P.tick(); await P.sync(); } }
      ok(JSON.stringify(spans(B2.E)) === '["rest 2026-12-21 2026-12-27"]' && A.E.state.routines[0].name === 'Renamed While Stopped' && B2.E.cloud.status === 'synced', '14. updated, that phone syncs again: it holds the break, and the change it made while stopped reaches the other phone', { B: spans(B2.E), name: A.E.state.routines[0].name, status: B2.E.cloud.status });
      ok(![...A.errors(), ...B2.errors()].length, '14. no errors logged on this build', [...A.errors(), ...B2.errors()]);
    }
  }

  if (run(15)) {
    const { page, browser } = await lifter({});
    const r = await page.evaluate(() => {
      const L = window.__ironlog,
        LEG = ['quads', 'hamstrings', 'glutes', 'adductors', 'abductors', 'calves', 'tibialis'],
        ARM = ['biceps', 'triceps', 'forearms'],
        TOP = ['chest', 'lats', 'upperBack', 'traps', 'frontDelts', 'sideDelts', 'rearDelts', 'rotatorCuff', 'serratus', ...ARM];
      const lib = L.libExercises(),
        has = (e, j) => L.exJoints(e).includes('j_' + j),
        names = f => lib.filter(f).map(e => e.name);
      return {
        n: lib.length,
        // Held for a joint that has no part in it.
        wrong: {
          elbow: names(e => has(e, 'elbow') && !TOP.includes(e.primary)),
          shoulder: names(e => has(e, 'shoulder') && [...LEG, 'neck'].includes(e.primary)),
          hip: names(e => has(e, 'hip') && ([...TOP, 'neck', 'calves', 'tibialis'].includes(e.primary) && !/rack pull/i.test(e.name))),
          knee: names(e => has(e, 'knee') && !LEG.includes(e.primary)),
          neck: names(e => e.primary === 'neck' && L.exJoints(e).length)
        },
        // Not held for a joint it plainly loads.
        missed: {
          knee: names(e => (e.primary === 'quads' || /leg curl|nordic|glute-ham|squat|lunge|power clean/i.test(e.name)) && !has(e, 'knee')),
          hip: names(e => /deadlift|\brdl\b|squat|lunge|thrust|kickback|abduct|adduct|leg raise|knee raise/i.test(e.name) && !/sissy|triceps/i.test(e.name) && !has(e, 'hip')),
          shoulder: names(e => /bench press|shoulder press|pull-up|chin-up|\bdips?\b|lateral raise|\bhang(ing)?\b|push-up|\bfly\b/i.test(e.name) && !has(e, 'shoulder')),
          elbow: names(e => ARM.includes(e.primary) && !has(e, 'elbow')),
          wrist: names(e => /curl/i.test(e.name) && ['biceps', 'forearms'].includes(e.primary) && !has(e, 'wrist'))
        },
        compound: names(e => L.isCompound(e) && /kickback|straight-arm|neck|\braise\b|curl|\bextension/i.test(e.name))
      };
    });
    ok(r.n > 150 && Object.values(r.wrong).every(x => !x.length), '15. no lift is held back for a joint that has no part in it, over the whole library', r.wrong);
    ok(Object.values(r.missed).every(x => !x.length), '15. and each is held for the joints it plainly loads', r.missed);
    ok(!r.compound.length, '15. no lift that moves one joint counts as a compound', r.compound);
    const own = await page.evaluate(() => {
      const L = window.__ironlog,
        S = L.state,
        by = id => S.exercises.find(e => e.id === id),
        j = e => L.exJoints(e).join(' ');
      const was = { bench: j(by('bench')), squat: L.isCompound(by('backSquat')) };
      by('bench').name = 'Flat';
      by('backSquat').name = 'Leg Day Main';
      const base = by('kickback');
      return {
        same: was.bench === j(by('bench')) && was.squat === L.isCompound(by('backSquat')),
        made: j({ ...base, id: 'v1', name: 'Slow Ones', from: 'kickback' }),
        mine: j({ ...base, id: 'x1', name: 'Band Kickback' }),
        neck: j({ ...base, id: 'x2', name: 'Band Neck Extension', primary: 'neck' }),
        shin: j({ ...base, id: 'x3', name: 'Band Shin Raise', primary: 'tibialis' }),
        curl: j({ ...base, id: 'x4', name: 'Band Curl', primary: 'biceps', equip: 'other' })
      };
    });
    ok(own.same, '15. a library lift the lifter renamed loads what it did', own);
    ok(own.made === 'j_hip' && own.mine === 'j_hip' && own.neck === '' && own.shin === '' && own.curl === 'j_elbow j_wrist', "15. a variation reads as the lift it was made from, and a lifter's own by its muscle and name", own);
    // By the workout: an elbow flagged, a glute kickback and a curl both due more.
    const held = await page.evaluate(() => {
      const L = window.__ironlog,
        S = L.state;
      S.injuries = [{ id: 'e1', m: 'j_elbow', note: '', date: '2026-12-08', ask: '2026-12-15' }];
      L.invalidate();
      const of = id => L.exInjury(S.exercises.find(e => e.id === id));
      return [of('kickback'), of('neckExt'), of('dbCurl')];
    });
    ok(held[0] === null && held[1] === null && held[2] === 'j_elbow', '15. an elbow flagged holds a curl, not a glute kickback or a neck extension', held);
    await browser.close();
  }

  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
