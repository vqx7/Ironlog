// What kind of week it was (NEW-396; V, 2026-12-22: "propose one fix for each, used everywhere, with a test lifter that
// shows every case"). A feature suite (CLAUDE.md, Tests): new checks of a week's kind, and of what reads it, go here.
// One made-up lifter, Upper A, Lower A, Upper B and Lower B on Mon, Tue, Thu and Fri, holds every kind of week in one
// log, and every screen that names a week is read. Sections 1 to 6 each fail on the build before (`node
// tests/week-kinds.js baselines/r151.html`, 2.95.7).
//   1  The whole log: the word under each week on the charts, the weekly averages, This Block vs Last, the streak,
//      adherence, Consistency's last lighter week and the deload ask call each week the same.
//   2  A deload begun on the Friday (NEW-400): the next Monday nothing asks for another, and Consistency names it; one
//      lighter day, and a deload done at full, still leave their week a week of training.
//   3  One lift that stays light two weeks (NEW-398) leaves the lighter week as it was; most of its lifts staying light
//      make it an ordinary week, the lifter having moved down.
//   4  A workout left open (NEW-397): its week waits until the end of the week after, said with a tap to it; then, or
//      with a second workout missing, it counts as it stands; done, it counts.
//   5  A streak of 0 says why (NEW-416), with the way to say it was a rest day, which gives the streak back.
//   6  This Block vs Last names the weeks it left out (NEW-399), and averages the lighter weeks when it has no other.
//   7  One place reads the lighter weeks: no screen keeps a test of its own (read from the source).
// WEEKKINDS_ONLY=1,4 runs some sections.
const fs = require('fs');
const path = require('path');
const { open } = require('./h');
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 1500) : ''); } else console.log('ok  ', m); return !!c; };
const FILE = process.argv[2] || 'index.html';
const ONLY = process.env.WEEKKINDS_ONLY ? process.env.WEEKKINDS_ONLY.split(',') : null;
const run = n => !ONLY || ONLY.includes(String(n));
const wait = ms => new Promise(r => setTimeout(r, ms));
const addD = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10);

const LIFTS = { 0: ['bench', 'bbRow', 'ohp', 'bbCurl'], 1: ['backSquat', 'rdl', 'legPress', 'legExt'], 3: ['incBench', 'latPulldown', 'dbLateral', 'pressdown'], 4: ['deadlift', 'hackSquat', 'bss', 'adductor'] };
const NAMES = { 0: 'Upper A', 1: 'Lower A', 3: 'Upper B', 4: 'Lower B' };
const item = (exId, i) => ({ uid: exId + i, exId, sets: 3, repMin: 6, repMax: 10, rir: 2, rest: 120, ss: null });
const FOUR = { id: 'R1', name: 'Four Days', schedule: 'weekly', days: [0, 1, 2, 3, 4, 5, 6].map(i => LIFTS[i] ? { id: 'd' + i, name: NAMES[i], items: LIFTS[i].map(item) } : { id: 'd' + i, name: 'Rest', rest: true, items: [] }) };
// A turn of three workouts and a rest day.
const CYCLE = { id: 'R2', name: 'Turn', schedule: 'cycle', days: [0, 1, 3].map(i => ({ id: 'c' + i, name: NAMES[i], items: LIFTS[i].map(item) })).concat([{ id: 'c9', name: 'Rest', rest: true, items: [] }]) };

/* A workout: its date, its day of the routine, the share of the usual 100 kg and the sets of each lift. `by` gives one
   lift a share of its own. */
const wo = (date, di, share = 1, sets = 3, by = {}, more = {}) => ({ date, di, share, sets, by, more });
const DAYS4 = [0, 1, 3, 4];
/** `n` full weeks from the Monday `from`. */
const full = (from, n) => Array.from({ length: n }, (_, k) => DAYS4.map(di => wo(addD(from, 7 * k + di), di))).flat();
const week = (mon, share = 1, sets = 3, by = {}) => DAYS4.map(di => wo(addD(mon, di), di, share, sets, by));

async function lifter({ clock, sessions, breaks = [], open: left = null, routine = FOUR, settings = {} }) {
  const P = await open(FILE, { w: 390, h: 844, clock: clock + 'T10:00:00', rir: 'on' });
  await P.page.evaluate(([routine, sessions, breaks, left, settings, LIFTS]) => {
    const L = window.__ironlog; const S = L.state;
    Object.assign(S.settings, { onboarded: true, unit: 'kg', autoDone: false }, settings);
    // At a Glance, with the streak, is hidden until a lifter shows it.
    S.settings.hidden = (S.settings.hidden || []).filter(k => k !== 'today:tiles');
    S.routines = [routine]; S.activeRoutineId = routine.id;
    const ex = (w, done) => w.lifts.map(exId => ({ exId, rr: [6, 10], sets: Array.from({ length: w.sets }, () => ({ w: 100 * (w.by[exId] || w.share), r: 8, rir: 2, ...(done ? { done: true } : {}) })) }));
    const day = w => routine.days[w.di];
    S.sessions = sessions.map((w, i) => ({ id: 's' + i, date: w.date, t: Date.parse(w.date + 'T09:00:00Z'), dayIdx: w.di, dayId: day(w).id, dayName: day(w).name, routineId: routine.id, notes: '', ex: ex({ ...w, lifts: day(w).items.map(x => x.exId) }), ...w.more }));
    S.breaks = breaks;
    if (left) S.draft = { id: 'open1', date: left.date, startedAt: Date.parse(left.date + 'T17:00:00Z'), dayIdx: left.di, dayId: day(left).id, dayName: day(left).name, routineId: routine.id, notes: '', cardio: [], editingId: null, ex: day(left).items.map(x => L.newBlock(x.exId, { ...x }, {})) };
    L.state = L.normalize(S);
    if (left) { L.ui.away = 'open1'; for (const b of L.state.draft.ex) for (const s of b.sets) { s.w = 100; s.r = 8; s.done = true; } }
    localStorage.setItem(L.KEY + '.installLater', '1'); localStorage.setItem(L.KEY + '.tipWake', '1');
    L.invalidate(); L.saveNow(); L.ui.tab = 'today'; L.ui.folds['today:tiles'] = true; L.render();
  }, [routine, sessions, breaks, left, settings, LIFTS]);
  await wait(120);
  return P;
}
const ev = (P, f, a) => P.page.evaluate(f, a);
/** Everything the screens say about the weeks, each read off its own screen where it is a word on one. */
async function said(P) {
  await ev(P, () => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); });
  await wait(60);
  // The deload offered on Today is the card's notice in 3.0 ("#notice", of the deload kind; a banner before).
  const today = await ev(P, () => ({ ask: (document.querySelector('#view #notice.k-deload') || { innerText: '' }).innerText.replace(/\s+/g, ' '), tile: (document.querySelector('.tile[data-sec="consistency"]') || { innerText: '' }).innerText.replace(/\s+/g, ' ') }));
  await ev(P, () => { const L = window.__ironlog; L.ui.tab = 'dash'; Object.assign(L.ui.folds, { 'dash:consistency': true, 'dash:sub:block': true, 'dash:volume': true }); L.ui.volMode = 'trend'; L.ui.dashMuscle = 'chest'; L.render(); });
  await wait(350);
  const stats = await ev(P, () => {
    const L = window.__ironlog; const t = s => { const e = document.querySelector(s); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; };
    const con = document.getElementById('sec-consistency');
    /* Consistency's lines are rows of a name and its figure in 3.0, read here as "name: figure" (the "i" beside a name
       left out): "Planned workouts, 2 weeks: 8 of 8", "Streak: 8 weeks, your best", "Last deload or rest week: 2 weeks ago". */
    const rows = con ? [...con.querySelectorAll('p.kv')].map(p => { const n = p.querySelector('span').cloneNode(true); n.querySelectorAll('button').forEach(b => b.remove()); return `${n.textContent.replace(/\s+/g, ' ').trim()}: ${(p.querySelector('b') || { textContent: '' }).textContent.replace(/\s+/g, ' ').trim()}`; }) : [];
    const row = re => rows.find(x => re.test(x)) || '';
    // This Block vs Last: its heading, its table and the line under it, up to the next heading.
    const blockText = () => { const out = []; for (let e = document.getElementById('sub-block'); e && (out.length === 0 || e.tagName !== 'H4'); e = e.nextElementSibling) out.push(e.innerText.replace(/\s+/g, ' ').trim()); return out.join(' '); };
    const a8 = L.avgWeeks(8), a4 = L.avgWeeks(4), sk = L.weekStreak();
    const pick = a => a && { weeks: a._weeks, light: a._light, rest: a._rest, brk: a._brk, missed: a._missed };
    return { streak: sk.weeks, best: sk.best, sstreak: (/^Streak: (\d+) weeks?\b/.exec(row(/^Streak: /)) || ['', ''])[1], why: t('#skWhy'), whyAct: (document.querySelector('#skWhy button') || { dataset: {} }).dataset.act || '', adh: row(/^Planned workouts, /),
      lighter: row(/^Last deload or rest week: /), block: blockText(), a8: pick(a8), a4: pick(a4), a4txt: a4 ? L.avgWeeksTxt(a4) : '', a8txt: a8 ? L.avgWeeksTxt(a8) : '',
      due: L.lighterOffer(), recent: L.recentLighter(28) };
  });
  // The word under each week of the weekly chart, by the week's label.
  const words = await ev(P, () => { const ch = window.Chart && ['chMuscle', 'chVol', 'chLoad'].map(id => window.Chart.getChart(id)).find(Boolean); if (!ch) return null; return ch.data.labels.map(l => Array.isArray(l) ? l[1] : ''); });
  return { ...today, ...stats, words };
}

// ---- the log with every kind of week (the table in NEW-396's row), read on Monday Dec 21.
const LIGHT = 0.85;
const ALL = [
  ...full('2026-10-12', 4),
  ...week('2026-11-09').filter(w => w.di !== 3),                     // Upper B let go with Skip It
  ...week('2026-11-16').filter(w => w.di !== 4), wo('2026-11-20', 4, 0.6, 2, {}, { deload: true }), // a deload from the Friday
  ...full('2026-11-30', 1),                                          // a rest day on a day with nothing planned
  ...week('2026-12-07', LIGHT - 0.05),                               // a lighter week nobody marked
  ...week('2026-12-14').filter(w => w.di !== 4)                      // Lower B left open
];
const BREAKS = [
  { k: 'skip', on: '2026-11-12', r: 'R1', day: 'd3', t: 1 },
  { k: 'deload', from: '2026-11-20', to: '2026-11-22' },
  { k: 'rest', from: '2026-11-23', to: '2026-11-29' },
  { k: 'rest', from: '2026-12-02', to: '2026-12-02' }
];

(async () => {
  if (run(1)) {
    const P = await lifter({ clock: '2026-12-21', sessions: ALL, breaks: BREAKS, open: wo('2026-12-18', 4) });
    const r = await said(P);
    ok(r.words && r.words.length >= 8, '1. the weekly chart shows its weeks', r.words);
    const by = {}; { const wk = await ev(P, () => { const L = window.__ironlog; return typeof L.weekKind === 'function' ? ['2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14'].map(x => [x, L.weekKind(x)]) : null; }); if (wk) for (const [a, b] of wk) by[a] = b; }
    ok(by['2026-11-09'] === 'eased' && by['2026-11-16'] === 'lighter' && by['2026-11-23'] === 'rest' && by['2026-11-30'] === 'ordinary' && by['2026-12-07'] === 'lighter' && by['2026-12-14'] === 'ordinary', '1. each week is one kind: eased, lighter (a deload), rest, ordinary, lighter, ordinary', by);
    const seq = (r.words || []).slice(-7, -1);
    ok(JSON.stringify(seq) === JSON.stringify(['Skipped', 'Deload', 'Rest', '', 'Lighter', '']), '1. the charts say Skipped, Deload, Rest, nothing, Lighter, nothing under those weeks', r.words);
    ok(r.a8 && r.a8.light === 2 && r.a8.rest === 1 && r.a8.brk === 1 && r.a8.missed === 0, '1. the averages leave out the two lighter weeks, the rest week and the skipped one', r.a8);
    ok(/^Last deload or rest week: 2 weeks ago$/.test(r.lighter), '1. Consistency names the lighter week of Dec 7', r.lighter);
    ok(r.streak === 8 && r.sstreak === '8', '1. the streak is 8 weeks: the open workout neither adds its week nor breaks it', { streak: r.streak, best: r.best });
    ok(/Lower B from Fri is still open/.test(r.why) && r.whyAct === 'wkResume', '1. and the open workout is named under it, a tap away', { why: r.why, act: r.whyAct });
    ok(/2 weeks: 8 of 8/.test(r.adh), '1. adherence leaves the rest week and the waiting week out', r.adh);
    ok(!r.due && !r.ask, '1. no lighter week is offered', { due: r.due, ask: r.ask });
    ok(/This block: 2 deload weeks and a rest week left out\. Last: a week with a break left out\./.test(r.block), '1. This Block vs Last says what it left out', r.block);
    ok(!P.errors.length, '1. no page error', P.errors);
    await P.ctx.close();
  }

  if (run(2)) {
    const late = (share, sets, k = 'deload', from = '2026-12-04', to = '2026-12-06') => ({ clock: '2026-12-07', sessions: [...full('2026-10-05', 8), ...week('2026-11-30').filter(w => w.di !== 4), wo('2026-12-04', 4, share, sets, {}, { deload: true })], breaks: [{ k, from, to }] });
    const P = await lifter(late(0.6, 2)); const r = await said(P);
    ok(!r.ask && r.due === null, '2. the Monday after a deload from the Friday, Today asks for no deload', { ask: r.ask, due: r.due });
    ok(r.recent === '2026-12-04', '2. and the coach holds one back for four weeks from it', r.recent);
    ok(/^Last deload or rest week: 1 week ago$/.test(r.lighter), '2. Consistency says it was last week', r.lighter);
    ok(/a deload week left out/.test(r.a4txt), '2. the averages leave it out, as a lighter week', r.a4txt);
    await P.ctx.close();
    // One Lighter Day by itself (a deload of one day) leaves its week a week of training: the ask comes, as it did.
    const Q = await lifter(late(0.6, 2, 'deload', '2026-12-04', '2026-12-04')); const q = await said(Q);
    ok(q.due && q.due.n === 9 && q.recent === null && /9 full weeks without one\./.test(q.ask), '2. one Lighter Day by itself leaves the week as it is: nine weeks without a lighter one', { due: q.due, recent: q.recent, ask: q.ask });
    ok((q.words || ['none']).every(x => x === ''), '2. and no word stands under it on the charts', q.words);
    await Q.ctx.close();
    // A deload set and trained at full is no deload.
    const R = await lifter(late(1, 3)); const f = await said(R);
    ok(f.due && f.due.n === 9 && f.recent === null, '2. a deload done at the usual loads and sets is a week of training', { due: f.due, recent: f.recent });
    await R.ctx.close();
    // Ended on the Wednesday of this week: no ask on the Thursday.
    const S = await lifter({ clock: '2026-12-10', sessions: [...full('2026-10-05', 9), wo('2026-12-07', 0, 0.6, 2, {}, { deload: true }), wo('2026-12-08', 1)], breaks: [{ k: 'deload', from: '2026-12-07', to: '2026-12-08' }] }); const s = await said(S);
    ok(s.due === null && !s.ask, '2. nor two days after one that ended this week', { due: s.due, ask: s.ask });
    await S.ctx.close();
  }

  if (run(3)) {
    // Three of the week's four workouts lighter, the Tuesday by half its lifts, the leg press one of them.
    const lt = xs => Object.fromEntries(xs.map(x => [x, LIGHT]));
    const base = [...full('2026-10-05', 6), wo('2026-11-16', 0, LIGHT), wo('2026-11-17', 1, 1, 3, lt(['legPress', 'legExt'])), wo('2026-11-19', 3, LIGHT), wo('2026-11-20', 4)];
    const after = by => [...base, ...week('2026-11-23', 1, 3, by), ...week('2026-11-30', 1, 3, by)];
    const every = lt([...LIFTS[0], 'legPress', 'legExt', ...LIFTS[3]]);
    const P = await lifter({ clock: '2026-12-07', sessions: after(lt(['legPress'])) }); const r = await said(P);
    ok(/^Last deload or rest week: 3 weeks ago$/.test(r.lighter) && r.a8.light === 1, '3. one lift that stayed light two weeks leaves the lighter week as it was', { lighter: r.lighter, a8: r.a8 });
    ok(await ev(P, () => { const x = window.__ironlog.IDX().byEx.legPress; return x.slice(-3).every(q => !q.auto); }), '3. and that lift reads at its new level, as before');
    await P.ctx.close();
    /* Half the week's lifts light, and the hack squat 5% down with them, so read as lighter too. The leg press then stays
       light: the day before it has done so for two weeks and that day, the hack squat reads the same, and so does its trend. */
    const half = lt([...LIFTS[0], 'legPress', 'legExt', 'incBench', 'latPulldown']);
    const mild = [...full('2026-10-05', 6), ...week('2026-11-16', 1, 3, { ...half, hackSquat: 0.95 }), ...week('2026-11-23', 1, 3, lt(['legPress'])), ...week('2026-11-30', 1, 3, lt(['legPress']))];
    const hack = async (upTo, clock) => { const H = await lifter({ clock, sessions: mild.filter(w => w.date <= upTo) }); const x = await ev(H, () => { const x = window.__ironlog.IDX().byEx.hackSquat.find(q => q.date === '2026-11-20'); return { lighter: !!x.auto, press: window.__ironlog.IDX().byEx.legPress.find(q => q.date === '2026-11-17').keep === true }; }); await H.ctx.close(); return x; };
    const before = await hack('2026-11-30', '2026-11-30'), then = await hack('2026-12-01', '2026-12-01');
    ok(before.lighter && !before.press && then.press && then.lighter, '3. a lift done a little lighter in that week stays out of its trend when the other settles, as it was the day before', { before, then });
    const Q = await lifter({ clock: '2026-12-07', sessions: after(every) }); const q = await said(Q);
    ok(q.a8.light === 0 && !/weeks ago|No full/.test(q.lighter), '3. every one of them staying light makes it an ordinary week: the lifter moved down', { lighter: q.lighter, a8: q.a8 });
    await Q.ctx.close();
  }

  if (run(4)) {
    const eight = [...full('2026-10-19', 8), ...week('2026-12-14').filter(w => w.di !== 4)];
    const P = await lifter({ clock: '2026-12-21', sessions: eight, open: wo('2026-12-18', 4) }); const r = await said(P);
    ok(r.streak === 8 && /Lower B from Fri is still open/.test(r.why), '4. the Monday after, the week with Lower B open waits: 8, with the workout named', { streak: r.streak, why: r.why });
    ok(/Lower B/.test(r.tile), "4. Today's streak names it too", r.tile);
    await ev(P, () => { const b = document.querySelector('#skWhy button'); if (b) b.click(); }); await wait(200);
    ok(await ev(P, () => !!document.querySelector('#view section.block')), '4. the tap opens the workout');
    await P.ctx.close();
    const Q = await lifter({ clock: '2026-12-28', sessions: [...eight, ...week('2026-12-21')], open: wo('2026-12-18', 4) }); const q = await said(Q);
    ok(q.streak === 1 && !/still open/.test(q.why), '4. a week later it counts as it stands: a week short, so the streak is the week since', { streak: q.streak, why: q.why });
    await Q.ctx.close();
    const R = await lifter({ clock: '2026-12-21', sessions: eight.filter(w => w.date !== '2026-12-17'), open: wo('2026-12-18', 4) }); const s = await said(R);
    ok(s.streak === 0 && /missed last week/.test(s.why) && !/still open/.test(s.why), '4. with Upper B missed as well, finishing Lower B would not make the week, so nothing waits', { streak: s.streak, why: s.why });
    await R.ctx.close();
    const D = await lifter({ clock: '2026-12-21', sessions: [...eight, wo('2026-12-18', 4)] }); const d = await said(D);
    ok(d.streak === 9 && d.why === '', '4. finished, it makes nine, with nothing left to say', { streak: d.streak, why: d.why });
    await D.ctx.close();
  }

  if (run(5)) {
    const missed = [...full('2026-10-19', 8), ...week('2026-12-14').filter(w => w.di !== 4)];
    const P = await lifter({ clock: '2026-12-21', sessions: missed }); const r = await said(P);
    ok(r.streak === 0 && /^Lower B was missed last week\./.test(r.why) && r.whyAct === 'brkOpen', '5. a streak of 0 says Lower B was missed last week', { streak: r.streak, why: r.why, act: r.whyAct });
    ok(/Lower B was missed last week/.test(r.tile), "5. and so does Today's streak", r.tile);
    ok(/9 full weeks without one\./.test(r.ask), '5. the lighter week offered beside it says what it counts', r.ask);
    await ev(P, () => { const b = document.querySelector('#skWhy button'); if (b) b.click(); }); await wait(200);
    const m = await ev(P, () => { const m = window.__ironlog.ui.modal; return m && { kind: m.kind, k: m.k, from: m.from, to: m.to }; });
    ok(m && m.kind === 'brk' && m.k === 'rest' && m.from === '2026-12-18' && m.to === '2026-12-18', '5. its tap opens Take a Break on that Friday alone, as rest', m);
    await ev(P, () => { const b = document.querySelector('#modal [data-act="brkGo"]'); if (b) b.click(); }); await wait(250);
    const b = await said(P);
    ok(b.streak === 9 && b.why === '', '5. one more tap and the streak is 9 again', { streak: b.streak, why: b.why });
    await P.ctx.close();
    const Q = await lifter({ clock: '2026-12-21', sessions: missed.filter(w => w.date !== '2026-12-15') }); const q = await said(Q);
    ok(q.streak === 0 && /^2 workouts were missed last week\./.test(q.why), '5. two of them are counted', { why: q.why });
    await Q.ctx.close();
    // On a turn no day can be named, so the count is said, with no tap that would not give the streak back.
    const turn = []; for (let d = '2026-10-19', i = 0; d <= '2026-12-20'; d = addD(d, 1), i++) if (i % 4 < 3 && !(d >= '2026-12-14' && d > '2026-12-15')) turn.push(wo(d, i % 4));
    const C = await lifter({ clock: '2026-12-21', sessions: turn, routine: CYCLE }); const c = await said(C);
    ok(c.streak === 0 && /^\d of 5 workouts done last week\.$/.test(c.why) && c.whyAct === '', '5. on a turn, how many were done', { streak: c.streak, why: c.why, act: c.whyAct });
    await C.ctx.close();
    const N = await lifter({ clock: '2026-12-21', sessions: full('2026-10-19', 9) }); const n = await said(N);
    ok(n.streak === 9 && n.why === '', '5. a streak that stands says nothing', { streak: n.streak, why: n.why });
    await N.ctx.close();
  }

  if (run(6)) {
    // Six weeks in the block: one skipped workout, a rest week, a deload, the rest in full.
    const ss = [...full('2026-10-05', 5), ...week('2026-11-16').filter(w => w.di !== 3), ...full('2026-11-30', 1), ...week('2026-12-07', 0.6, 2).map(w => ({ ...w, more: { deload: true } })), ...full('2026-12-14', 1)];
    const br = [{ k: 'skip', on: '2026-11-19', r: 'R1', day: 'd3', t: 1 }, { k: 'rest', from: '2026-11-23', to: '2026-11-29' }, { k: 'deload', from: '2026-12-07', to: '2026-12-13' }];
    const P = await lifter({ clock: '2026-12-21', sessions: ss, breaks: br }); const r = await said(P);
    const b = await ev(P, () => window.__ironlog.blocks().now);
    ok(b.sess === 4 && b.counted === 2, '6. the block averages its two ordinary weeks: 4 workouts a week', b);
    ok(/This block: a deload week, a rest week,? and a week with a break left out\./.test(r.block), '6. and names the three it left out', r.block);
    await P.ctx.close();
    // Back three weeks ago, both full weeks since a deload: the lighter weeks are what there is, so they are averaged and not said to be left out.
    const only = [...full('2026-09-07', 2), ...week('2026-12-01'.slice(0, 8) + '07', 0.6, 2).map(w => ({ ...w, more: { deload: true } })), ...week('2026-12-14', 0.6, 2).map(w => ({ ...w, more: { deload: true } }))];
    const Q = await lifter({ clock: '2026-12-21', sessions: only, breaks: [{ k: 'deload', from: '2026-12-07', to: '2026-12-20' }] }); const q = await said(Q);
    const c = await ev(Q, () => window.__ironlog.blocks().now);
    ok(c.sess === 4 && c.counted === 1 && !/left out/.test(q.block), '6. a block whose only full week is a lighter one averages it, and says nothing is left out', { c, block: q.block });
    await Q.ctx.close();
  }

  if (run(7) && FILE === 'index.html') {
    const dir = path.join(__dirname, '..', 'src/app');
    const at = fs.readdirSync(dir).filter(f => f.endsWith('.ts') && /\blightWk\b/.test(fs.readFileSync(path.join(dir, f), 'utf8'))).sort();
    ok(JSON.stringify(at) === JSON.stringify(['logindex.ts', 'model.ts', 'weeks.ts']), '7. the lighter weeks are read in one place, and no screen tests for one itself', at);
    const n = (fs.readFileSync(path.join(dir, 'weeks.ts'), 'utf8').match(/\.lightWk\b/g) || []).length;
    ok(n === 1, '7. once, where a week is given its kind', n);
  }

  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})();
