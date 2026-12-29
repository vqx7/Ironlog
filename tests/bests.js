// PRs and All-time bests, checked against their written rules (CA-1; the spec "PRs and All-time bests", B-1 to B-20,
// in the project's claude/ironlog-spec-prs-bests.md, built from the code: prs.ts, bests.ts, formulas.ts, worksets.ts
// (livePR, rowPR, prBeat), workfinish.ts's recap, display.ts, stats.ts, today.ts and history.ts, V's rulings deciding,
// and where neither does, what a lifter expects). A feature suite: each section is one rule, a lifter's log seeded, the
// workout started from Today's card and driven by taps and typing as a lifter drives it, and what the toast, the rows,
// the recap and Stats then say compared with what the rule gives, the numbers worked out here from the rule (Brzycki
// to 10 reps, Epley at 11 and 12, whatever a set was rated; docs/EVIDENCE.md), never read from the app. A failure names its rule.
// Each rule was changed in a copy of the page to show its check fails there (PENDING, CA-1). The one count on every
// screen is tests/coherence.js's too; targets are tests/progression.js's. BESTS_ONLY=B-1,B-4 runs some rules.
//
// Moved in whole: this suite's own checks from r47 (the questions a lifter asks while training: "Is it easy to see
// what your PR was during a today session?", "Is that what you mean by target, a target or a PR?", "Can someone who
// just started still input a PR they hit before the app?") under B-17 to B-19, and tests/r32b.js's part 1, bodyweight
// PRs, under B-13 (its part 2, a close variation's first session, is tests/progression.js's P-13), every check kept.
const { open, placeOf } = require('./h');
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 1200) : ''); } else console.log('ok  ', m); return !!c; };
// The build under test; another (`node tests/bests.js baselines/r99.html`) shows a new check fails there.
const FILE = process.argv[2] || 'index.html';
const ONLY = process.env.BESTS_ONLY ? process.env.BESTS_ONLY.split(',') : null;
const run = id => !ONLY || ONLY.includes(id);
const wait = ms => new Promise(r => setTimeout(r, ms));
const DAY = '2026-11-11';
const LB = 0.45359237;

// The estimate a PR is judged by (B-2), in the unit typed: the load and the reps done, never the RIR (V, 2026-12-26).
const e1 = (load, reps) => (reps <= 10 ? (load * 36) / (37 - reps) : load * (1 + reps / 30));
const lbE = v => String(Math.round(v)); // an estimate as the screens show it in lb: whole pounds (fmtE)

// What the screen holds, read as a lifter reads it.
const TOAST_LOG = () => {
  window.__toasts = [];
  const hook = () => {
    const el = document.getElementById('toast');
    if (!el) { setTimeout(hook, 20); return; }
    new MutationObserver(() => {
      if (el.hidden) return;
      const t = el.innerText.replace(/\s+/g, ' ').replace(/ Undo$/, '').trim(), last = window.__toasts[window.__toasts.length - 1];
      if (t && t !== last) window.__toasts.push(t);
    }).observe(el, { childList: true, subtree: true, attributes: true, characterData: true });
  };
  hook();
};

/* A lifter in lb on one day of a routine ("Push": bench 3 x 6 to 10, lateral raise 2 x 10 to 15; o.items replaces
   them, as [exId, sets, repMin, repMax]), with last week's session (bench 185 x 8, 8, 7 and raises 20 x 12, 12, all at
   2 in reserve) unless o.log gives the log: sessions as [date, [[exId, [[load, reps, rir, mark], ...]], ...]], loads in
   lb (kg with o.kg), mark 'w' a warm-up, 'd' a drop set, or fields of the set ({ cal: { at, pred } }, an RIR check).
   o.bw adds weigh-ins as [date, kg]; o.settings sets settings. */
async function lifter(o = {}) {
  const items = o.items || [['bench', 3, 6, 10], ['dbLateral', 2, 10, 15]];
  const log = o.log || [['2026-11-07', [['bench', [[185, 8, 2], [185, 8, 2], [185, 7, 2]]], ['dbLateral', [[20, 12, 2], [20, 12, 2]]]]]];
  const P = await open(FILE, { browser: o.browser, w: 390, h: 844, clock: (o.day || DAY) + 'T10:00:00', setup: async ctx => { await ctx.addInitScript(TOAST_LOG); } });
  P.ev = (f, a) => P.page.evaluate(f, a);
  await P.ev(([items, log, o, LB]) => {
    const L = window.__ironlog; const S = L.state;
    S.settings.onboarded = true; S.settings.unit = 'lb'; S.settings.lastExport = '2026-11-11';
    Object.assign(S.settings, o.settings || {});
    S.routines = [{ id: 'R1', name: 'Mine', schedule: 'cycle', days: [{ id: 'A', name: 'Push', rest: false, items: items.map(([exId, sets, repMin, repMax], k) => ({ uid: 'i' + k, exId, sets, repMin, repMax, rir: 2, rest: 90, ss: null })) }] }];
    S.activeRoutineId = 'R1';
    const rrOf = id => { const it = items.find(x => x[0] === id); return it ? [it[2], it[3]] : [6, 10]; };
    S.sessions = log.map(([date, ex], k) => ({ id: 's' + k, date, dayIdx: 0, dayId: 'A', dayName: 'Push', routineId: 'R1', notes: '',
      ex: ex.map(([exId, sets]) => ({ exId, rr: rrOf(exId), sets: sets.map(([w, r, rir, m]) => ({ w: o.kg ? w : w * LB, r, rir, done: true, ...(m === 'w' ? { warm: true } : m === 'd' ? { drop: true } : m && typeof m === 'object' ? m : {}) })) })) }));
    S.bodyweights = (o.bw || []).map(([date, kg], k) => ({ id: 'bw' + k, date, kg }));
    L.state = L.normalize(S);
    localStorage.setItem(L.KEY + '.installLater', '1'); localStorage.setItem(L.KEY + '.tipWake', '1');
    L.invalidate(); L.saveNow(); L.ui.tab = 'today'; L.render();
  }, [items, log, { settings: o.settings, kg: !!o.kg, bw: o.bw }, LB]);
  await wait(100);
  hands(P);
  P.toasts = () => P.ev(() => window.__toasts.slice());
  P.clearToasts = () => P.ev(() => { window.__toasts.length = 0; });
  // The PR toasts since the last clear: a toast naming a PR as the app words them (B-4).
  P.prToasts = async () => (await P.toasts()).filter(t => /^(Weight PR|New best estimate|Rep PR|Time PR|PR):/.test(t));
  // Whether exercise b's row s is marked a PR (the gold row, ST-4).
  P.gold = (b, s) => P.ev(([b, s]) => { const t = document.querySelector(`#view [data-act="sDone"][data-b="${b}"][data-s="${s}"]`); const row = t && t.closest('.sg'); return row ? row.classList.contains('pr') : null; }, [b, s]);
  P.close = () => P.browser.close();
  return P;
}
// A page's hands, for the readers below: a tap, and the sheet that is open.
function hands(P) {
  P.ev = (f, a) => P.page.evaluate(f, a);
  P.tap = async (sel, ms = 200) => { await P.page.click(sel); await wait(ms); };
  P.modal = () => P.ev(() => { const m = window.__ironlog.ui.modal; const el = document.querySelector('#modal .sheet'); return m ? { kind: m.kind, text: el ? el.innerText.replace(/\s+/g, ' ') : '', buttons: el ? [...el.querySelectorAll('button')].map(b => b.innerText.trim()) : [] } : null; });
  return P;
}
// The day started from Today's card, as a lifter starts it.
async function start(P) { await P.page.click('#tabs [data-tab="today"]'); await wait(120); await P.tap('#view .hero [data-act="startSession"]:not([data-light])', 300); }
// A lift further down the workout shows its next set alone until its name is tapped: opened as a lifter opens it.
async function openLift(P, b) { if (await P.page.$(`#view [data-act="bOpen"][data-b="${b}"]`)) await P.tap(`#view [data-act="bOpen"][data-b="${b}"]`, 150); }
// What Today's workout preview says is a lift's best set.
const previewBest = (P, id) => P.page.evaluate(id => { const e = document.querySelector(`#view .pvw [data-act="liftOpen"][data-ex="${id}"] .pvbest`); return e && e.textContent.trim(); }, id);
// The strip over lift b's sets: its Heaviest cell as read, "Heaviest, <its day>" then the set; '' with none.
const heavyCell = (page, b) => page.evaluate(b => { const c = [...document.querySelectorAll(`#strip-${b} .sp2 > div`)].find(e => /^Heaviest/.test(e.querySelector('.l').innerText)); return c ? `${c.querySelector('.l').innerText.trim()} ${c.querySelector('.v').innerText.trim()}` : ''; }, b);
const tickSel = (b, s) => `#view [data-act="sDone"][data-b="${b}"][data-s="${s}"]`;
const field = (f, b, s) => `#view input[data-f="${f}"][data-b="${b}"][data-s="${s}"]`;
/* A set as a lifter logs it: the load and reps typed (a load of null leaves the field as it is), the effort rated on
   the strip when given, then the tick. */
async function logSet(P, b, s, w, r, rir) {
  await openLift(P, b);
  if (w != null) await P.page.fill(field('w', b, s), String(w));
  if (r != null) await P.page.fill(field('r', b, s), String(r));
  if (rir != null) { await P.tap(`#view [data-act="rirOpen"][data-b="${b}"][data-s="${s}"]`, 120); await P.tap(`#view [data-act="rirPick"][data-b="${b}"][data-s="${s}"][data-v="${rir}"]`, 120); }
  await P.tap(tickSel(b, s), 250);
}
// Finish, through the sheets it may ask on the way (sets left, a question), to the recap; its text.
async function finish(P) {
  await P.tap('#view [data-act="finish"]', 300);
  for (let k = 0; k < 4; k++) {
    const m = await P.modal();
    if (!m || m.kind === 'recap') break;
    // The sheet of sets left: what is done is saved ("Save Only What's Done" where a set is filled in and not ticked).
    if (m.kind === 'finish') await P.tap((await P.page.$('#modal [data-act="finDone"]')) ? '#modal [data-act="finDone"]' : '#modal [data-act="finSave"]', 300);
    else await P.tap('#modal [data-act="mOk"]', 300);
  }
  const m = await P.modal();
  /* The recap's PRs as its cards say them (the lift, what it beat, the PR, and the lines under it: a best estimate or the
     set one is from, then the lift's sets), kept on P.rc beside the text. */
  P.rc = m && m.kind === 'recap' ? await P.ev(() => { const t = e => (e ? e.innerText.replace(/\s+/g, ' ').trim() : ''); return [...document.querySelectorAll('#modal #recapPR .p')].map(p => ({ name: t(p.querySelector('.l b')), was: t(p.querySelector('.l .was')), what: t(p.querySelector('.n')), more: [...p.querySelectorAll(':scope > .was')].map(t) })); }) : [];
  return m && m.kind === 'recap' ? m.text : null;
}
// The recap's one card of a lift, or null where it has none or more than one.
const cardOf = (P, name) => { const c = (P.rc || []).filter(x => x.name === name); return c.length === 1 ? c[0] : null; };
/* The Records of the lift's page that is open, the section opened by its title as a lifter opens it: the best estimate
   and the set it is from, the heading over the most reps at each weight and those rows (the weight, the reps, the day
   first done), and all the section says. */
function records(P) {
  return P.ev(async () => {
    const txt = el => (el ? el.innerText.replace(/\s+/g, ' ').trim() : null), sec = document.querySelector('#lift-records');
    if (sec && !sec.open) { sec.querySelector('summary').click(); await new Promise(r => setTimeout(r, 60)); }
    const row = r => [txt(r.querySelector('.a > b')), txt(r.querySelector('.v')), txt(r.querySelector('.a > span'))];
    const groups = sec ? [...sec.querySelectorAll('.sec-b > .gp')].map(g => ({ head: g.previousElementSibling && g.previousElementSibling.matches('h4.gl') ? g.previousElementSibling.textContent.replace(/\s+/g, ' ').trim() : '', rows: [...g.querySelectorAll('.nav')].map(row) })) : [];
    const most = groups.find(g => /^Most Reps at Each Weight$/.test(g.head)), est = (groups[0] ? groups[0].rows : []).find(r => r[0] === 'Best Estimate');
    return { est: est ? `${est[0]} ${est[1]}, ${est[2]}` : null, head: most ? most.head : null, table: most ? most.rows.map(r => [r[0], r[1].replace(/ reps?$/, ''), r[2]]) : [], page: txt(sec && sec.querySelector('.sec-b')) };
  });
}
// Stats, Records, as a lifter opens it (3.0): the section opened by its title, each PR row read as shown (one lift, its
// latest PR in the last 4 weeks, NEW-317: the lift, its tag, the set and its date); then All-Time Bests, the sheet its
// button opens (a row a lift: what the line under its name says, a line each, and its heaviest set at the right); then
// each of those lifts' own page, Records, for the rows the sheet sends a lifter to (the best estimate and the set it is
// from, and the most reps at each weight: the weight, the reps, the day first done).
async function stats(P) {
  const m = await P.modal();
  if (m && m.kind === 'recap') await P.tap('#modal button:has-text("Done")', 200);
  await P.ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose({ dataset: {} }); L.ui.pages = []; });
  await P.tap('#tabs [data-tab="dash"]', 300);
  if (await P.ev(() => { const d = document.querySelector('#sec-records'); return !!d && !d.open; })) await P.tap('#sec-records > summary', 200);
  const top = await P.ev(() => {
    const txt = el => (el ? el.innerText.replace(/\s+/g, ' ').trim() : null);
    const body = document.querySelector('#sec-records .sec-b');
    const rows = body ? [...body.querySelectorAll(':scope > .nav[data-act="liftOpen"]')].map(r => { const [tag, date] = txt(r.querySelector('.a > span')).split(' · '); return [txt(r.querySelector('.a > b')), tag, txt(r.querySelector('.v')), date].join(' '); }) : [];
    const k = [...document.querySelectorAll('#view .prog .nav')].find(n => /^PRs on /.test(n.innerText));
    return { prs: rows, prsText: txt(body), prsSub: txt(body && body.querySelector(':scope > p.small')), kpi: k ? txt(k) : null, sheet: !!(body && body.querySelector('[data-act="bestsOpen"]')) };
  });
  let board = [], bestsText = null;
  if (top.sheet) {
    await P.tap('#sec-records [data-act="bestsOpen"]', 250);
    ({ board, bestsText } = await P.ev(() => {
      const one = t => t.replace(/\s+/g, ' ').trim(), sheet = document.querySelector('#modal .sheet');
      return { bestsText: sheet.innerText.replace(/\s+/g, ' ').trim(), board: [...sheet.querySelectorAll('.nav[data-act="liftOpen"]')].map(r => ({ ex: r.dataset.ex, lines: r.querySelector('.a > span').innerText.split('\n').map(one).filter(Boolean), top: one(r.querySelector('.v') ? r.querySelector('.v').innerText : '') })) };
    }));
    await P.ev(() => window.__ironlog.ACT.mClose({ dataset: {} })); await wait(120);
    for (const b of board) {
      await P.ev(id => window.__ironlog.ACT.liftOpen({ dataset: { ex: id } }), b.ex); await wait(60);
      Object.assign(b, await records(P));
      await P.ev(() => window.__ironlog.ACT.pageUp({ dataset: {} }));
    }
  }
  return { ...top, board, bestsText };
}

(async () => {
  /* ---------- B-1: a lift's first session makes no PR ---------- */
  if (run('B-1')) {
    // A first session ever: nothing to beat, so nothing is a PR, and the recap says these are the starting numbers.
    let P = await lifter({ log: [] });
    await start(P);
    await logSet(P, 0, 0, 135, 8); await logSet(P, 0, 1, 135, 8); await logSet(P, 1, 0, 15, 12);
    ok((await P.prToasts()).length === 0 && !(await P.gold(0, 0)) && !(await P.gold(1, 0)), 'B-1: a first session ever: no PR toast and no gold row', await P.toasts());
    let rc = await finish(P);
    ok(/^First Workout Saved /.test(rc || '') && /Barbell Bench Press First time 135×8, 135×8 DB Lateral Raise First time 15×12 /.test(rc || '') && !/NEW PR|PR,/i.test(rc || ''), 'B-1: the recap says "First Workout Saved", names each lift "First time" with its sets, and names no PR', rc);
    let st = await stats(P);
    ok(/No PRs yet\. Your first workout of a lift sets the mark to beat\./.test(st.prsText || ''), 'B-1: Records: "No PRs yet. Your first workout of a lift sets the mark to beat."', st.prsText);
    await P.close();
    // A lift new to a log with history: its first session makes no PR either, and the recap says there were none.
    P = await lifter({ items: [['bench', 3, 6, 10], ['dbLateral', 2, 10, 15], ['cableCurl', 2, 10, 15]] });
    await start(P);
    await logSet(P, 2, 0, 40, 12);
    const cc = await placeOf(P.page, 'cableCurl');
    ok(cc === 0, 'B-1: the cable curl, started ahead of the untouched bench and raise, moves up to the top', cc);
    await logSet(P, cc, 1, 50, 10);
    ok((await P.prToasts()).length === 0 && !(await P.gold(cc, 0)) && !(await P.gold(cc, 1)), 'B-1: a cable curl never done before: 40 x 12 then the heavier 50 x 10 make no PR', await P.toasts());
    rc = await finish(P);
    ok(/Cable Curl First time 40×12, 50×10 /.test(rc || '') && !/NEW PR|PR,/i.test(rc || '') && !/Heaviest yet/.test(rc || ''), 'B-1: the recap says "First time" of the lift, no PR and no Heaviest yet: a first session has nothing to beat', rc);
    await P.close();
  }

  /* ---------- B-21: the first ratings on a lift logged without any (REV15-4) ---------- */
  if (run('B-21')) {
    // Five weeks of the bench with no rating, then a day that does the same sets and rates them for the first time. Read
    // by their ratings, the sets ticked were announced as a best estimate that the recap and Records then didn't count.
    const weeks = ['2026-10-07', '2026-10-14', '2026-10-21', '2026-10-28', '2026-11-04'];
    const P = await lifter({ log: weeks.map(d => [d, [['bench', [[185, 8, null], [185, 8, null], [185, 8, null]]]]]) });
    await start(P);
    for (const [s, rir] of [[0, 4], [1, 3], [2, 2]]) await logSet(P, 0, s, 185, 8, rir);
    const said = await P.prToasts(), gold = [await P.gold(0, 0), await P.gold(0, 1), await P.gold(0, 2)];
    const rc = await finish(P), st = await stats(P);
    ok(said.length === 0 && !gold.some(Boolean) && /Workout Saved/.test(rc || '') && !/New PR|(Rep|Weight|Time|Added) PR,/i.test(rc) && !st.prs.length, 'B-21: the same 185 x 8, rated for the first time: no PR as it is ticked, in the recap or in Records (REV15-4)', { said, gold, rc, prs: st.prs });
    await P.close();
  }

  /* ---------- B-2 and B-3: only a set stronger than every earlier one is a PR ---------- */
  if (run('B-2') || run('B-3')) {
    const P = await lifter({ items: [['bench', 4, 6, 10], ['dbLateral', 2, 10, 15]] });
    await start(P);
    // Last week's strongest bench set: 185 x 8, whatever its sets were rated.
    const best = e1(185, 8), more = e1(175, 9), nine = e1(185, 9);
    ok(more < best && nine > best, 'B-2: worked out from the rule: 175 x 9 scores under 185 x 8, 185 x 9 over it', { best, more, nine });
    await logSet(P, 0, 0, 175, 9);
    ok((await P.prToasts()).length === 0 && !(await P.gold(0, 0)), 'B-3: 175 x 9, more reps than ever at 175 but weaker than 185 x 8: no PR, no gold', await P.toasts());
    // Under 10 reps the score is Brzycki's: 210 x 4 scores 229.1, under 185 x 8's 229.7, where Epley's formula would
    // read it 238.
    ok(e1(210, 4) < best && 210 * (1 + 4 / 30) > 185 * (1 + 8 / 30), 'B-2: worked out from the rule: 210 x 4 scores under 185 x 8 by Brzycki, over it by Epley', [e1(210, 4), best]);
    await logSet(P, 0, 1, 210, 4);
    ok((await P.prToasts()).length === 0 && !(await P.gold(0, 1)), 'B-2: 210 x 4, heavier but weaker by Brzycki\'s formula under 10 reps: no PR', await P.toasts());
    // And at 7, nearer where the formulas meet: 190 x 7 rated 4 in reserve scores 228, as it would rated 0.
    ok(e1(190, 7) < best && e1(190, 11) > best, 'B-2: worked out from the rule: 190 x 7 scores under 185 x 8, and with 4 in reserve added would score over it', [e1(190, 7), best]);
    await logSet(P, 0, 2, 190, 7, 4);
    ok((await P.prToasts()).length === 0 && !(await P.gold(0, 2)), 'B-2: 190 x 7 rated 4 in reserve, heavier but weaker: no PR, whatever the rating', await P.toasts());
    await logSet(P, 0, 3, 185, 9);
    ok((await P.prToasts()).length === 1 && (await P.gold(0, 3)), 'B-3: 185 x 9, stronger than every earlier set: a PR, with a toast and a gold row', await P.toasts());
    // Raises at 20 x 13 are past the 12 where a set beside a shorter one stops counting (B-2): one more rep than 20 x 12
    // at the same load scores the same, and with more reps than any set at 20 or heavier is stronger (R72-4).
    await P.clearToasts();
    await logSet(P, 1, 0, 20, 13, 2);
    ok((await P.prToasts()).length === 1 && (await P.gold(1, 0)), 'B-2: raises 20 x 13 at 2 in reserve after 20 x 12: the same score past 12 reps, more reps, so stronger: a PR', await P.toasts());
    await P.close();
  }
  if (run('B-3')) {
    /* A lift with no estimate counts every kind. Leg raises (a lift about one joint) at a weigh-in of 80 kg move 35% of
       it, 28 kg: bodyweight x 12 scores 28 x 1.4, and +10 lb x 5 scores 32.5 x 36 / 32, under it. On a lift with an estimate that would be Heaviest yet (B-6); here it is a Weight PR. */
    const KG = 80 * 0.35, plus = KG + 10 * LB;
    ok(e1(plus, 5) < e1(KG, 12), 'B-3: worked out from the rule: +10 lb x 5 on leg raises scores under bodyweight x 12', [e1(plus, 5), e1(KG, 12)]);
    let P = await lifter({ items: [['hangingLegRaise', 2, 10, 15]], bw: [['2026-11-01', 80]],
      log: [['2026-11-07', [['hangingLegRaise', [[0, 12, 2], [0, 12, 2]]]]]] });
    await start(P);
    await logSet(P, 0, 0, 10, 5, 2);
    let t = await P.prToasts();
    ok(t.length === 1 && /^Weight PR: Hanging Leg Raise/.test(t[0]) && (await P.gold(0, 0)), 'B-3: leg raises +10 x 5 after bodyweight x 12, weaker by the score, on a lift with no estimate: a counted Weight PR', t);
    await P.close();
    // Pull-ups before any weigh-in: no load is known, so a rep more is a counted Rep PR.
    P = await lifter({ items: [['pullup', 2, 6, 10]], bw: [], log: [['2026-11-07', [['pullup', [[0, 10, 2], [0, 9, 2]]]]]] });
    await start(P);
    await logSet(P, 0, 0, 0, 11);
    t = await P.prToasts();
    ok(t.length === 1 && /^Rep PR: Pull-Up/.test(t[0]) && (await P.gold(0, 0)), 'B-3: pull-ups x 11 after x 10 with no weigh-in, no load known: a counted Rep PR', t);
    await P.close();
  }

  /* ---------- B-4 and B-5: one name per lift and session, the biggest news first, and what it beat ---------- */
  if (run('B-4') || run('B-5')) {
    let P = await lifter();
    await start(P);
    await logSet(P, 0, 0, 185, 9);
    let t = await P.prToasts();
    ok(t[0] === `New best estimate: Barbell Bench Press, 185×9. Best estimate ${lbE(e1(185, 9))} lb, was ${lbE(e1(185, 8))}`, 'B-4, B-5: 185 x 9 beats every earlier estimate: "New best estimate", with the 1RM it gives and the one before', t);
    await P.clearToasts();
    await logSet(P, 0, 1, 195, 8);
    t = await P.prToasts();
    ok(t[0] === `Weight PR: Barbell Bench Press, 195×8. Heaviest before 185 lb, best estimate now ${lbE(e1(195, 8))}`, 'B-4, B-5: 195 x 8, heavier and stronger still: "Weight PR", the heaviest it beat, and the best estimate it set', t);
    await P.clearToasts();
    await logSet(P, 1, 0, 20, 13, 2);
    t = await P.prToasts();
    ok(t[0] === 'Rep PR: DB Lateral Raise, 20×13. Was 12 reps', 'B-4, B-5: raises 20 x 13 after 20 x 12: "Rep PR", the reps it beat', t);
    let rc = await finish(P);
    ok(JSON.stringify(cardOf(P, 'Barbell Bench Press')) === JSON.stringify({ name: 'Barbell Bench Press', was: 'was 185 lb', what: 'Weight PR, 195×8', more: [`Best Estimate ${lbE(e1(195, 8))} lb`, '185×9, 195×8'] }), 'B-4: one PR for the bench in the recap, the biggest news: the Weight PR, not the best estimate before it', P.rc);
    ok((cardOf(P, 'DB Lateral Raise') || {}).what === 'Rep PR, 20×13' && cardOf(P, 'DB Lateral Raise').was === 'was 12 reps', 'B-5: the recap says what the raises beat: "was 12 reps at this load or heavier"', P.rc);
    let st = await stats(P);
    ok(st.prs.length === 2 && /^Barbell Bench Press Weight PR 195×8 Nov 11/.test(st.prs.find(x => /Bench/.test(x)) || '') && /^DB Lateral Raise Rep PR 20×13 Nov 11/.test(st.prs.find(x => /Lateral/.test(x)) || ''), 'B-4, B-15: Recent PRs: one line a lift, Weight PR 195×8 and Rep PR 20×13, dated Nov 11', st.prs);
    await P.close();

    // An isolation lift's best estimate is said as the set, "PR", never as a 1RM; a timed hold's rep PR is a Time PR.
    P = await lifter({ items: [['dbLateral', 2, 8, 12], ['plank', 2, 30, 60]],
      log: [['2026-11-07', [['dbLateral', [[20, 8, 2], [20, 8, 2]]], ['plank', [[0, 45, null], [0, 40, null]]]]]] });
    await start(P);
    await logSet(P, 0, 0, 20, 9, 2);
    t = await P.prToasts();
    ok(t[0] === 'PR: DB Lateral Raise, 20×9. Your strongest set yet', 'B-4, B-5: raises 20 x 9 after 20 x 8, a stronger set on an isolation lift: "PR" with the set, no 1RM', t);
    await P.clearToasts();
    await logSet(P, 1, 0, null, 60);
    t = await P.prToasts();
    ok(t[0] === 'Time PR: Plank, BW for 60s. Was 45 s', 'B-4, B-5: a plank held 60 s after 45: "Time PR", in seconds', t);
    rc = await finish(P);
    ok((cardOf(P, 'DB Lateral Raise') || {}).what === 'PR, 20×9' && cardOf(P, 'DB Lateral Raise').was === 'your strongest set yet' && !/1RM|estimate/i.test((rc || '').replace(/Plank.*/, '')), 'B-4, B-5: the recap names the raises\' PR as the set, "your strongest set yet", no 1RM', rc);
    ok((cardOf(P, 'Plank') || {}).what === 'Time PR, BW for 60s' && cardOf(P, 'Plank').was === 'was 45 s', 'B-5: and the plank\'s Time PR with the seconds it beat', P.rc);
    st = await stats(P);
    ok(st.prs.some(x => /^DB Lateral Raise PR 20×9 Nov 11/.test(x)) && st.prs.some(x => /^Plank Time PR BW for 60s Nov 11/.test(x)), 'B-4, B-15: Recent PRs tags them "PR" and "Time PR"', st.prs);
    await P.close();

    // An assisted lift: less help is the Weight PR (help typed as a plain number, kept as bodyweight minus it).
    P = await lifter({ items: [['assistPullup', 2, 6, 10]], bw: [['2026-11-01', 80]],
      log: [['2026-11-07', [['assistPullup', [[-66, 8, 2], [-66, 8, 2]]]]]] });
    await start(P);
    await logSet(P, 0, 0, 55, 8);
    t = await P.prToasts();
    ok(/^Weight PR: Assisted Pull-Up \(Machine\)/.test(t[0] || '') && /Less help than ever/.test(t[0] || ''), 'B-4, B-5: an assisted pull-up with 55 lb of help after 66: a Weight PR, "less help than ever"', t);
    await P.close();
  }

  if (run('B-4') || run('B-5')) {
    /* Heavier than every session before, a set lighter than one lifted minutes earlier in the session is no Weight PR:
       155 x 7, then 145 x 10, a higher estimate (REV16-C3). Saved, the recap's Weight PR line says no
       estimate of its own when another set of the session set a higher one, the one Stats names (REV16-C4). */
    const P = await lifter({ log: [['2026-11-07', [['bench', [[135, 8, 2], [135, 8, 2], [135, 7, 2]]]]]] });
    await start(P);
    await logSet(P, 0, 0, 155, 7, 2);
    const a = await P.prToasts();
    await P.clearToasts();
    await logSet(P, 0, 1, 145, 10, 2);
    const b = await P.prToasts();
    ok(a[0] === `Weight PR: Barbell Bench Press, 155×7. Heaviest before 135 lb, best estimate now ${lbE(e1(155, 7))}` && b[0] === `New best estimate: Barbell Bench Press, 145×10. Best estimate ${lbE(e1(145, 10))} lb, was ${lbE(e1(135, 8))}` && (await P.gold(0, 1)), 'B-4, B-5: 145 x 10 after 155 x 7 in the session, heavier than every session before: a best estimate, never a Weight PR "heaviest before 135" (REV16-C3)', { a, b });
    const rc = await finish(P);
    const st = await stats(P);
    const bb = st.board.find(x => x.ex === 'bench');
    ok((cardOf(P, 'Barbell Bench Press') || {}).what === 'Weight PR, 155×7' && cardOf(P, 'Barbell Bench Press').was === 'was 135 lb' && !/best estimate \d/i.test(rc || '') && bb && bb.lines[0] === `Heaviest and best estimate ${lbE(e1(145, 10))} lb, Nov 11` && bb.top === '155×7', 'B-4: the recap\'s Weight PR line names no estimate of its own when the session set a higher one, so it never says 186 where Stats says 193 (REV16-C4)', { rc, board: bb && bb.lines });
    await P.close();
  }

  if (run('B-4') || run('B-5')) {
    /* A set no heavier than one lifted earlier in the session is no Weight PR in the recap and Recent PRs either, as its
       message said: 205 x 2 (heavier, weaker, no PR), then 195 x 8, a best estimate, after 185 x 8 last week (REV25-7). */
    let P = await lifter({ items: [['bench', 3, 6, 10]], log: [['2026-11-07', [['bench', [[185, 8, 2], [185, 8, 2], [185, 7, 2]]]]]] });
    await start(P);
    await logSet(P, 0, 0, 205, 2, 2);
    await P.clearToasts();
    await logSet(P, 0, 1, 195, 8, 2);
    const said = await P.prToasts();
    let rc = await finish(P);
    let st = await stats(P);
    const benchPr = st.prs.find(x => /Bench/.test(x)) || '';
    ok(/^New best estimate: Barbell Bench Press, 195×8/.test(said[0] || '') && !/Weight PR/.test(rc || '') && (cardOf(P, 'Barbell Bench Press') || {}).what === `Best Estimate ${lbE(e1(195, 8))} lb` && cardOf(P, 'Barbell Bench Press').more[0] === '195×8' && !/Weight PR/.test(benchPr), 'B-4: 195 x 8 after 205 x 2 in the session is a best estimate in its message, the recap and Recent PRs alike, never a Weight PR (REV25-7)', { said, rc, benchPr });
    await P.close();
    /* The day's second workout of a lift: the recap reads the PR's own session, never the morning's (REV25-6). Bench at
       135 this morning; tonight 155 x 7, then 145 x 10 sets the higher estimate, so the Weight PR line says none of its
       own. Raises 20 x 8 this morning (no PR); tonight 20 x 9 is the PR, and the recap names that set. */
    P = await lifter({ items: [['bench', 3, 6, 10], ['dbLateral', 2, 8, 12]], log: [['2026-11-07', [['bench', [[135, 8, 2], [135, 8, 2], [135, 7, 2]]], ['dbLateral', [[20, 8, 2], [20, 8, 2]]]]], ['2026-11-11', [['bench', [[135, 8, 2]]], ['dbLateral', [[20, 8, 2]]]]]] });
    await start(P);
    await logSet(P, 0, 0, 155, 7, 2);
    await logSet(P, 0, 1, 145, 10, 2);
    await logSet(P, 1, 0, 20, 9, 2);
    rc = await finish(P);
    ok((cardOf(P, 'Barbell Bench Press') || {}).what === 'Weight PR, 155×7' && cardOf(P, 'Barbell Bench Press').was === 'was 135 lb' && !/best estimate \d/i.test(rc || '') && (cardOf(P, 'DB Lateral Raise') || {}).what === 'PR, 20×9' && cardOf(P, 'DB Lateral Raise').was === 'your strongest set yet', 'B-4: in the day\'s second workout the recap reads its own session: no estimate of the Weight PR\'s own when 145 x 10 set a higher one, and the raises\' PR named as 20 x 9, not the morning\'s 20 x 8 (REV25-6)', rc);
    await P.close();
  }

  /* ---------- B-6: heavier but not stronger is Heaviest yet, said once and not counted ---------- */
  if (run('B-6')) {
    const P = await lifter();
    await start(P);
    // 195 x 6 scores under 185 x 8, and raises 25 x 4 under 20 x 12.
    ok(e1(195, 6) < e1(185, 8) && e1(25, 4) < e1(20, 12), 'B-6: worked out from the rule: both heavier sets score under the strongest before', [e1(195, 6), e1(185, 8), e1(25, 4), e1(20, 12)]);
    await logSet(P, 0, 0, 195, 6);
    await logSet(P, 1, 0, 25, 4, 0);
    ok((await P.prToasts()).length === 0 && !(await P.gold(0, 0)) && !(await P.gold(1, 0)), 'B-6: 195 x 6 and raises 25 x 4, heavier than ever but weaker: no toast, no gold', await P.toasts());
    const rc = await finish(P);
    ok(/ Barbell Bench Press Heaviest yet 195×6 DB Lateral Raise Heaviest yet 25×4 /.test(rc || '') && (rc.match(/Heaviest yet/g) || []).length === 2 && !/NEW PR|PR,/i.test(rc || ''), 'B-6: the recap says it once of each, "Heaviest yet" beside Barbell Bench Press 195×6 and DB Lateral Raise 25×4, and no PR', rc);
    const st = await stats(P);
    ok(st.prs.length === 0 && /No PRs yet/.test(st.prsText || ''), 'B-6: not counted: Recent PRs has none', st.prsText);
    await P.close();
  }
  if (run('B-6')) {
    // Five lifts heavier and weaker: four named, "and 1 more".
    const ids = ['bench', 'ohp', 'bbRow', 'backSquat', 'deadlift'];
    const P = await lifter({ items: ids.map(id => [id, 1, 6, 10]), log: [['2026-11-07', ids.map(id => [id, [[185, 8, 2]]])]] });
    await start(P);
    for (let b = 0; b < ids.length; b++) await logSet(P, b, 0, 195, 6);
    const rc = await finish(P);
    ok(/ Barbell Bench Press Heaviest yet 195×6 Standing Overhead Press Heaviest yet 195×6 Barbell Row Heaviest yet 195×6 Barbell Back Squat Heaviest yet 195×6 Conventional Deadlift Heaviest yet 195×6 /.test(rc || '') && (rc.match(/Heaviest yet/g) || []).length === 5, 'B-6: five heavier lifts: each named once, "Heaviest yet" beside it', rc);
    await P.close();
  }

  /* ---------- B-7: the moment, once a set, the same PR the list counts ---------- */
  if (run('B-7')) {
    const P = await lifter();
    await start(P);
    await logSet(P, 0, 0, 185, 9);
    ok((await P.prToasts()).length === 1 && (await P.gold(0, 0)), 'B-7: 185 x 9 ticked: one toast, the row gold', await P.toasts());
    await logSet(P, 0, 1, 185, 9);
    ok((await P.prToasts()).length === 1 && !(await P.gold(0, 1)), 'B-7: a second 185 x 9, no stronger than the PR set before it: no second toast, no gold', await P.toasts());
    await logSet(P, 0, 2, 185, 10);
    let t = await P.prToasts();
    ok(t.length === 2 && t[1] === `New best estimate: Barbell Bench Press, 185×10. Best estimate ${lbE(e1(185, 10))} lb, was ${lbE(e1(185, 8))}` && (await P.gold(0, 2)), 'B-7: 185 x 10, stronger than that: its own toast, against the best before the session, and gold', t);
    // Unticked, the first loses its mark, and the second 185 x 9 is now the first of its kind this session.
    await P.tap(tickSel(0, 0), 250);
    ok(!(await P.gold(0, 0)) && (await P.gold(0, 1)) && (await P.gold(0, 2)), 'B-7: the first set unticked: its mark goes, and the second 185 x 9 is now the session\'s first such PR', [await P.gold(0, 0), await P.gold(0, 1), await P.gold(0, 2)]);
    await P.tap(tickSel(0, 0), 250);
    // Another tab and back: the bench, every set done, is drawn folded with its PR said; opened, every row drawn
    // again marks the same rows.
    await P.tap('#tabs [data-tab="history"]', 150); await P.tap('#tabs [data-tab="today"]', 250);
    const folded = await P.ev(() => { const f = document.querySelector('#blk-0.folded'); return f ? !!f.querySelector('.bf-pr') : null; });
    if (folded !== null) await P.tap('#view [data-act="bOpen"][data-b="0"]', 250);
    ok(folded === true && (await P.gold(0, 0)) && !(await P.gold(0, 1)) && (await P.gold(0, 2)), 'B-7: drawn again, folded once done it says PR, and opened the marks are where they were: the first 185 x 9 and 185 x 10', [folded, await P.gold(0, 0), await P.gold(0, 1), await P.gold(0, 2)]);
    const rc = await finish(P);
    ok(JSON.stringify(cardOf(P, 'Barbell Bench Press')) === JSON.stringify({ name: 'Barbell Bench Press', was: `was ${lbE(e1(185, 8))} lb`, what: `Best Estimate ${lbE(e1(185, 10))} lb`, more: ['185×9, 185×9, 185×10'] }), 'B-7: saved, the list counts one PR for the bench, the strongest set announced: Best estimate 247', P.rc);
    const st = await stats(P);
    ok(st.prs.length === 1 && new RegExp(`^Barbell Bench Press Best Estimate ${lbE(e1(185, 10))}\\slb 185×10 Nov 11$`).test(st.prs[0] || ''), 'B-7: Recent PRs holds that same one', st.prs);
    await P.close();
  }

  if (run('B-7')) {
    /* A heavier set after a stronger one in the same session (V's decision 1, 2026-11-17; the full review's L4-1): only a
       set stronger than every earlier one is a PR, this session's earlier sets included (ruling 17). Last week 185 x 8
       at 2 in reserve; today 195 x 10 at 2, then 200 x 8 at 2. 195 x 10 is the Weight PR the row and the message name;
       200 x 8, heavier than it but weaker, is Heaviest yet: no message, no gold, not counted. The recap and Recent PRs
       name 195 x 10, the set said at the gym. */
    const P = await lifter();
    await start(P);
    ok(e1(200, 8) < e1(195, 10) && e1(195, 10) > e1(185, 8), 'B-7: worked out from the rule: 200 x 8 scores under 195 x 10, which scores over the strongest before', [e1(200, 8), e1(195, 10), e1(185, 8)]);
    await logSet(P, 0, 0, 195, 10, 2);
    await logSet(P, 0, 1, 200, 8, 2);
    const t = await P.prToasts();
    const marks = [await P.gold(0, 0), await P.gold(0, 1)];
    ok(t.length === 1 && t[0].startsWith('Weight PR: Barbell Bench Press, 195×10. Heaviest before 185 lb') && marks[0] && !marks[1], 'B-7: 195 x 10 then 200 x 8, both at 2 in reserve: one message, the Weight PR 195 x 10, its row gold and 200 x 8\'s not (L4-1)', { t, marks });
    const rc = await finish(P);
    ok((cardOf(P, 'Barbell Bench Press') || {}).what === 'Weight PR, 195×10' && !/Weight PR, 200×8/.test(rc || ''), 'B-7: the recap\'s PR for the bench is the set said at the gym, 195 x 10, not the heavier and weaker 200 x 8 (L4-1)', rc);
    ok((cardOf(P, 'Barbell Bench Press') || { more: [] }).more.includes('Heaviest yet: 200×8') && (rc.match(/Heaviest yet/g) || []).length === 1, 'B-7: and the recap says 200 x 8 once, quietly, as Heaviest yet (V\'s decision 1)', rc);
    const st = await stats(P);
    ok(st.prs.length === 1 && /^Barbell Bench Press Weight PR 195×10 Nov 11/.test(st.prs[0] || ''), 'B-7: Recent PRs counts that same one, Weight PR 195×10 (L4-1)', st.prs);
    await P.close();
  }

  if (run('B-7')) {
    /* Sets typed in Quick entry are marked done as ticks are (the full review's L4-2): their PR is said as a tick says it,
       the row gold, and the list counts the same one. */
    const P = await lifter();
    await start(P);
    await P.ev(() => window.__ironlog.ACT.bQuick({ dataset: { b: '0' } })); await wait(250);
    await P.page.fill('#qTxt', '195x8, 185x8'); await P.tap('#modal [data-act="qFill"]', 400);
    const t = await P.prToasts();
    ok(t.length === 1 && t[0].startsWith('Weight PR: Barbell Bench Press, 195×8. Heaviest before 185 lb') && (await P.gold(0, 0)) && !(await P.gold(0, 1)), 'B-7: 195 x 8 and 185 x 8 typed in Quick entry: the Weight PR is said as at a tick, its row gold (L4-2)', { t, all: await P.toasts() });
    const rc = await finish(P);
    ok((cardOf(P, 'Barbell Bench Press') || {}).what === 'Weight PR, 195×8', 'B-7: and the recap counts that same one', rc);
    await P.close();
  }

  if (run('B-7')) {
    /* The live line under a lift says "your best yet" only of a set the list counts as a PR (the full review's L4-3):
       raises 30 x 8 to failure in a 6 to 10 range on Oct 20, then 20 x 12 to failure in 10 to 15 on Nov 7; today, in 10
       to 15, 30 x 7 to failure beats the best of the current range (20 x 12) and the target, but not 30 x 8, so it is no
       PR: the line says it beat the target by load and nothing of a best yet. */
    const P = await lifter({ items: [['dbLateral', 2, 10, 15]], log: [['2026-10-20', [['dbLateral', [[30, 8, 0], [30, 8, 0]]]]], ['2026-11-07', [['dbLateral', [[20, 12, 0], [20, 12, 0]]]]]] });
    await P.ev(() => { const L = window.__ironlog; L.state.sessions.find(q => q.date === '2026-10-20').ex[0].rr = [6, 10]; L.state = L.normalize(L.state); L.invalidate(); L.saveNow(); L.render(); });
    await start(P);
    ok(e1(30, 7) > e1(20, 12) && e1(30, 7) < e1(30, 8), 'B-7: worked out from the rule: 30 x 7 to failure scores over 20 x 12 and under 30 x 8', [e1(30, 7), e1(20, 12), e1(30, 8)]);
    await logSet(P, 0, 0, 30, 7, 0);
    // The strip over the sets: its target cell (the label, its i left out, then the set that beat it), and all it says.
    const line = await P.ev(() => { const c = document.querySelector('#strip-0 > div'), t = e => e.innerText.replace(/\s+/g, ' ').trim(); return c ? [`${[...c.querySelector('.l').childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim()} ${t(c.querySelector('.v'))}`, c.classList.contains('met'), t(document.querySelector('#strip-0'))] : []; });
    ok(line[0] === 'Target beaten 30×7' && line[1] && !/best yet/i.test(line[2]) && !(await P.gold(0, 0)) && (await P.prToasts()).length === 0, 'B-7: raises 30 x 7 to failure after 30 x 8 in another range: "Beaten" over "30×7", no "your best yet", no gold, no message (L4-3)', { line, toasts: await P.toasts() });
    await P.close();
  }

  if (run('B-7')) {
    /* The effort rated after the tick (auto-mark ticks a set as the keyboard closes) changes nothing of a PR, which
       reads weight and reps alone (V, 2026-12-26). The reps typed again do: the message is said again with its new
       number while it is a PR, and taken back when it is no longer one, so no message keeps a number no screen shows
       (REV16-C2). */
    const P = await lifter({ settings: { autoDone: true }, log: [['2026-11-07', [['bench', [[135, 8, 2], [135, 8, 2], [135, 7, 2]]]]]] });
    await start(P);
    const rate = async (si, v) => { await P.tap(`#view [data-act="rirOpen"][data-b="0"][data-s="${si}"]`, 120); await P.tap(`#view [data-act="rirPick"][data-b="0"][data-s="${si}"][data-v="${v}"]`, 250); };
    const showing = () => P.ev(() => { const el = document.getElementById('toast'); return el && !el.hidden ? el.innerText.replace(/\s+/g, ' ').trim() : null; });
    await P.page.fill(field('w', 0, 0), '155'); await P.page.fill(field('r', 0, 0), '7'); await P.page.press(field('r', 0, 0), 'Tab'); await wait(300);
    const first = await showing();
    await rate(0, 0);
    const rated = await showing();
    ok(first === `Weight PR: Barbell Bench Press, 155×7. Heaviest before 135 lb, best estimate now ${lbE(e1(155, 7))}` && rated === first && (await P.gold(0, 0)), 'B-7: 155 x 7 ticked as typed says the estimate every screen shows (186), and says the same rated 0 in reserve', { first, rated });
    // Its reps typed again (6): the message follows, 155 x 6 being 180.
    await P.page.fill(field('r', 0, 0), '6'); await P.page.press(field('r', 0, 0), 'Tab'); await wait(300);
    const retyped = await showing();
    ok(retyped === `Weight PR: Barbell Bench Press, 155×6. Heaviest before 135 lb, best estimate now ${lbE(e1(155, 6))}`, 'B-7: the ticked set\'s reps typed again (6), the message says the set it now is (REV16-C2)', retyped);
    await P.close();
    const Q = await lifter({ settings: { autoDone: true }, log: [['2026-11-07', [['bench', [[135, 8, 2], [135, 8, 2], [135, 7, 2]]]]]] });
    await start(Q);
    const showQ = () => Q.ev(() => { const el = document.getElementById('toast'); return el && !el.hidden ? el.innerText.replace(/\s+/g, ' ').trim() : null; });
    await Q.page.fill(field('w', 0, 0), '135'); await Q.page.fill(field('r', 0, 0), '9'); await Q.page.press(field('r', 0, 0), 'Tab'); await wait(300);
    const said = await showQ();
    await Q.tap('#view [data-act="rirOpen"][data-b="0"][data-s="0"]', 120); await Q.tap('#view [data-act="rirPick"][data-b="0"][data-s="0"][data-v="0"]', 250);
    const after = await showQ();
    const goldRated = await Q.gold(0, 0);
    // One rep fewer is what last week did: no PR, so the message goes and the row is not gold.
    await Q.page.fill(field('r', 0, 0), '8'); await Q.page.press(field('r', 0, 0), 'Tab'); await wait(300);
    const eight = await showQ();
    ok(said === `New best estimate: Barbell Bench Press, 135×9. Best estimate ${lbE(e1(135, 9))} lb, was ${lbE(e1(135, 8))}` && after === said && goldRated, 'B-7: 135 x 9 said a new best estimate stays one when rated 0 in reserve', { said, after, goldRated });
    ok(!(eight && /best estimate/i.test(eight)) && !(await Q.gold(0, 0)), 'B-7: its reps typed again as last week\'s 8, it is none: the message is taken back and the row is not gold (REV16-C2)', { said, eight });
    await Q.close();
  }

  /* ---------- B-8: warm-ups, drop sets and missed sets make no PR and are never the set to beat ---------- */
  if (run('B-8')) {
    let P = await lifter();
    await start(P);
    await P.tap(`#view [data-act="sWarm"][data-b="0"][data-s="0"]`, 150);
    await logSet(P, 0, 0, 225, 3);
    await logSet(P, 0, 2, 205, 0);
    await openLift(P, 1);
    await P.tap(`#view [data-act="sWarm"][data-b="1"][data-s="1"]`, 150); await P.tap(`#view [data-act="sWarm"][data-b="1"][data-s="1"]`, 150);
    const drop = await P.ev(() => window.__ironlog.state.draft.ex[1].sets[1]);
    await logSet(P, 1, 1, 25, 12);
    ok(drop.drop && (await P.prToasts()).length === 0 && !(await P.gold(0, 0)) && !(await P.gold(0, 2)) && !(await P.gold(1, 1)), 'B-8: a 225 x 3 warm-up, a missed 205 x 0, and a raise drop set of 25 x 12: no PR among them', await P.toasts());
    const rc = await finish(P);
    ok(/Workout Saved/.test(rc || '') && !/New PR|(Rep|Weight|Time|Added) PR,|Heaviest yet/i.test(rc), 'B-8: the recap names no PR and no Heaviest yet', rc);
    await P.close();
    // Saved in a session before (with the raises done only as drop sets), none of them is the set to beat.
    P = await lifter({ log: [['2026-11-07', [['bench', [[225, 3, 2, 'w'], [185, 8, 2], [185, 8, 2], [205, 0, 2]]], ['dbLateral', [[25, 12, 2, 'd'], [25, 10, 2, 'd']]]]]] });
    await start(P);
    await logSet(P, 0, 0, 195, 8, 2);
    await logSet(P, 1, 0, 25, 13, 2);
    const t = await P.prToasts();
    ok(/^Weight PR: Barbell Bench Press, 195×8\. Heaviest before 185\slb/.test(t[0] || ''), 'B-8: 195 x 8 is a Weight PR over 185: the 225 warm-up and the missed 205 were never the heaviest', t);
    ok(t.length === 1, 'B-8: raises 25 x 13 after raises done only as drop sets (25 x 12 and 25 x 10): no PR, the drop sets feeding none, so this is the lift\'s first session', t);
    await P.close();
  }

  /* ---------- B-9: a change of units or gyms is never a PR ---------- */
  if (run('B-9')) {
    // Last week in kg, 70 kg x 8 (154.3 lb); now in lb: 155 lb is the nearest load over it on 5 lb steps.
    let P = await lifter({ kg: true, items: [['bench', 2, 6, 10]], log: [['2026-11-07', [['bench', [[70, 8, 2], [70, 8, 2]]]]]] });
    await start(P);
    // Read as its own 155 lb it would be heavier and stronger.
    ok(e1(155, 8) > e1(70 / LB, 8), 'B-9: worked out from the rule: read as 155 lb, it would beat 70 kg x 8', [e1(155, 8), e1(70 / LB, 8)]);
    await logSet(P, 0, 0, 155, 8, 2);
    ok((await P.prToasts()).length === 0 && !(await P.gold(0, 0)), 'B-9: 155 lb x 8 after 70 kg x 8: the same load in the other unit, no PR', await P.toasts());
    let rc = await finish(P);
    ok(/Workout Saved/.test(rc || '') && !/New PR|(Rep|Weight|Time|Added) PR,|Heaviest yet/i.test(rc), 'B-9: the recap names no PR and no Heaviest yet', rc);
    let st = await stats(P);
    const bench = st.board.find(b => b.ex === 'bench');
    // Quoted as typed (since 2.66, U-1's class): 70 kg, the app in lb.
    ok(bench && bench.top === '70 kg×8' && bench.lines[0] === `Heaviest and best estimate ${lbE(e1(70 / LB, 8))} lb, Nov 7`, 'B-9: All-Time Bests keeps the 70 kg set as the heaviest, first done Nov 7', bench);
    await P.close();
    // 157.5 lb is past the step 70 kg meant: heavier, and a Weight PR.
    P = await lifter({ kg: true, items: [['bench', 2, 6, 10]], log: [['2026-11-07', [['bench', [[70, 8, 2], [70, 8, 2]]]]]] });
    await start(P);
    await logSet(P, 0, 0, 157.5, 8, 2);
    const t = await P.prToasts();
    ok(/^Weight PR: Barbell Bench Press, 157\.5×8\. Heaviest before 70\skg/.test(t[0] || ''), 'B-9: 157.5 lb x 8 after 70 kg x 8: a Weight PR, the heaviest before quoted as typed (70 kg)', t);
    await P.close();
  }

  /* ---------- B-10: a PR is a PR on any day ---------- */
  if (run('B-10')) {
    // A one-day deload (Lighter Day until 2.83): half the sets and lighter loads, and still a PR when the set is one.
    let P = await lifter();
    await P.page.click('#tabs [data-tab="today"]'); await wait(120);
    await P.tap('#view .hero [data-act="brkOpen"]', 150); await P.page.selectOption('#modal [data-bind="brkFor"]', '1'); await wait(80); await P.tap('#modal [data-act="brkGo"]', 200);
    await P.tap('#view .hero [data-act="startSession"]', 300);
    const light = await P.ev(() => !!window.__ironlog.state.draft.deload);
    await logSet(P, 0, 0, 195, 8);
    let t = await P.prToasts();
    ok(light && /^Weight PR: Barbell Bench Press, 195×8/.test(t[0] || '') && (await P.gold(0, 0)), 'B-10: on a one-day deload, 195 x 8 is a Weight PR, said as on any day', { light, t });
    await P.close();

    // A past workout dated before every session of the lift is its first by date: 195 x 8 then is no PR, though
    // heavier than Saturday's 185.
    P = await lifter();
    await P.page.click('#tabs [data-tab="today"]'); await wait(120);
    await P.tap('#tabs [data-tab="history"]', 250);
    await P.tap('#view [data-act="pastOpen"]', 250);
    await P.page.fill('#modal [data-pbind="date"]', '2026-11-03'); await P.page.dispatchEvent('#modal [data-pbind="date"]', 'change'); await wait(150);
    await P.tap('#modal [data-act="pastGo"][data-day="0"]', 300);
    const early = await P.ev(() => { const d = window.__ironlog.state.draft; return d && d.past && d.date; });
    await logSet(P, 0, 0, 195, 8);
    const done = await P.ev(() => window.__ironlog.state.draft.ex[0].sets[0].done === true);
    ok(early === '2026-11-03' && done && (await P.prToasts()).length === 0 && !(await P.gold(0, 0)), 'B-10: a workout logged for Tuesday Nov 3, before every bench session: 195 x 8 is its first by date, no PR', { early, t: await P.toasts() });
    await P.close();

    // A past workout logged later is judged against the sessions up to its date: Monday's 195 x 8 beats last
    // Saturday's 185, and today 195 x 8 then beats nothing, Monday's being as strong.
    P = await lifter();
    await P.page.click('#tabs [data-tab="today"]'); await wait(120);
    // Monday in This Week, a past day with nothing logged: a tap opens "Log a Past Workout" for it.
    await P.tap('#view [data-act="goWeek"]', 250); await P.tap('#view .wkday[data-act="dayOpen"][data-date="2026-11-09"]', 200);
    await P.tap('#modal [data-act="pastGo"][data-day="0"]', 300);
    const past = await P.ev(() => { const d = window.__ironlog.state.draft; return d && d.past && d.date; });
    await logSet(P, 0, 0, 195, 8);
    const pastGold = await P.gold(0, 0);
    let rc = await finish(P);
    ok(past === '2026-11-09' && pastGold && (cardOf(P, 'Barbell Bench Press') || {}).what === 'Weight PR, 195×8', 'B-10: a workout logged for Monday Nov 9: 195 x 8 is a Weight PR over Saturday\'s 185, on the row and in the recap', { past, pastGold, rc });
    await P.tap('#modal button:has-text("Done")', 200);
    await start(P);
    await P.clearToasts();
    await logSet(P, 0, 0, 195, 8);
    ok((await P.prToasts()).length === 0 && !(await P.gold(0, 0)), 'B-10: today, 195 x 8 is no PR: Monday\'s is as strong', await P.toasts());
    await logSet(P, 0, 1, 200, 8);
    t = await P.prToasts();
    ok(/^Weight PR: Barbell Bench Press, 200×8\. Heaviest before 195\slb/.test(t[0] || ''), 'B-10: and 200 x 8 is one, the heaviest before being Monday\'s 195', t);
    await P.close();

    // An edit from History is judged against the sessions before it, never its own saved copy.
    P = await lifter({ log: [['2026-11-04', [['bench', [[185, 8, 2], [185, 8, 2], [185, 7, 2]]]]], ['2026-11-07', [['bench', [[195, 8, 2], [185, 8, 2], [185, 7, 2]]]]]] });
    await P.tap('#tabs [data-tab="history"]', 250);
    await P.tap('#view [data-act="histToggle"][data-id="s1"]', 200);
    await P.tap('#view [data-act="histEdit"][data-id="s1"]', 300);
    const ed = await P.ev(() => { const d = window.__ironlog.state.draft; return d && d.editingId; });
    ok(ed === 's1' && (await P.gold(0, 0)) && !(await P.gold(0, 1)), 'B-10: Saturday\'s session opened for editing: its 195 x 8 is still marked a PR, judged against the sessions before it', { ed, g0: await P.gold(0, 0) });
    rc = await finish(P);
    const st = await stats(P);
    ok(st.prs.length === 1 && /^Barbell Bench Press Weight PR 195×8 Nov 7/.test(st.prs[0] || ''), 'B-10: saved again, Recent PRs still holds its one PR', { rc, prs: st.prs });
    await P.close();
  }

  /* ---------- B-11: equipment added starts the lift over (New Machine or Gym before 2.95) ---------- */
  if (run('B-11')) {
    const P = await lifter({ log: [['2026-10-31', [['bench', [[185, 7, 2], [185, 7, 2], [135, 15, 2]]]]], ['2026-11-07', [['bench', [[185, 8, 2], [185, 8, 2], [185, 7, 2]]]]]] });
    await start(P);
    await P.tap('#view [data-act="bMenu"][data-b="0"]', 200);
    await P.tap('#modal [data-act="bMenuDo"][data-op="equipOpen"]', 250); await P.tap('#modal [data-act="machineOpen"]', 250);
    await P.tap('#modal [data-act="machineNaming"][data-k="new"]', 200);
    await P.tap('#modal [data-act="machineNameSave"]', 250);
    await P.ev(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); });
    const marked = await P.ev(() => /Equipment: New Equipment/.test(document.getElementById('blk-0').textContent));
    await logSet(P, 0, 0, 205, 8); await logSet(P, 0, 1, 210, 8);
    ok(marked && (await P.prToasts()).length === 0 && !(await P.gold(0, 0)) && !(await P.gold(0, 1)), 'B-11: on equipment added, 205 x 8 and 210 x 8, heavier than ever on the old: no PR, a first session there', await P.toasts());
    const rc = await finish(P);
    ok(/Workout Saved/.test(rc || '') && !/New PR|(Rep|Weight|Time|Added) PR,|Heaviest yet/i.test(rc), 'B-11: the recap names no PR and no Heaviest yet', rc);
    const st = await stats(P);
    const bench = st.board.find(b => b.ex === 'bench');
    ok(bench && bench.lines[0] === `Heaviest and best estimate ${lbE(e1(210, 8))} lb, Nov 11` && bench.top === '210×8' && JSON.stringify(bench.table) === JSON.stringify([['210 lb', '8', 'Nov 11']]), 'B-11: All-Time Bests reads from the new gym: its best estimate and heaviest, 210 x 8, and its one rep record (none of the old gym\'s, 135 x 15 included)', bench);
    ok(st.prs.length === 1 && /^Barbell Bench Press Best Estimate 230\slb 185×8 Nov 7$/.test(st.prs[0] || ''), 'B-11: the PR from before (Nov 7) stays in Recent PRs', st.prs);
    await P.close();
  }

  /* ---------- B-12: back after more than six months ---------- */
  if (run('B-12')) {
    const log = [['2025-03-01', [['bench', [[255, 3, 0], [255, 3, 0]]]]], ['2026-10-01', [['bench', [[185, 5, 2], [185, 5, 2]]]]], ['2026-11-07', [['bench', [[195, 5, 2], [195, 5, 2]]]]]];
    let P = await lifter({ items: [['bench', 2, 3, 6]], log });
    await start(P);
    // 205 x 5: stronger than every set since the lift came back, under 255 x 3.
    ok(e1(205, 5) > e1(195, 5) && e1(205, 5) < e1(255, 3), 'B-12: worked out from the rule: 205 x 5 is above every set since the return, under 255 x 3', [e1(205, 5), e1(255, 3)]);
    await logSet(P, 0, 0, 205, 5);
    ok((await P.prToasts()).length === 0 && !(await P.gold(0, 0)), 'B-12: 205 x 5 beats every set since the return but not 255 x 3 from before the break: no PR', await P.toasts());
    let rc = await finish(P);
    ok(/ Barbell Bench Press Best since your break 205×5 /.test(rc || '') && !/NEW PR|PR,/i.test(rc || '') && !/Heaviest yet/.test(rc || ''), 'B-12: the recap says "Best since your break" beside Barbell Bench Press 205×5, not a PR', rc);
    const st = await stats(P);
    const b = st.board.find(x => x.ex === 'bench');
    ok(b && b.top === '255×3' && b.lines[0] === `Heaviest and best estimate ${lbE(e1(255, 3))} lb, Mar 1, 2025` && b.lines[1] === `Since your break: 205×5. Heaviest and best estimate ${lbE(e1(205, 5))} lb, Nov 11`, 'B-12: All-Time Bests keeps the best ever, and beside it the best since your break', b && [b.top, ...b.lines]);
    await P.close();
    // The first session back says nothing of a best since: there is nothing since to beat.
    P = await lifter({ items: [['bench', 2, 3, 6]], log: log.slice(0, 1) });
    await start(P);
    await logSet(P, 0, 0, 185, 5);
    rc = await finish(P);
    ok(!/Best since your break/.test(rc || '') && !/NEW PR/.test(rc || ''), 'B-12: the first session back has no "Best since your break" and no PR', rc);
    await P.close();
    // A set over the best ever is a PR, as on any lift.
    P = await lifter({ items: [['bench', 2, 3, 6]], log });
    await start(P);
    await logSet(P, 0, 0, 260, 3, 0);
    const t = await P.prToasts();
    ok(/^Weight PR: Barbell Bench Press, 260×3\. Heaviest before 255\slb/.test(t[0] || ''), 'B-12: 260 x 3 beats every set ever done, 255 x 3 from before the break included: a Weight PR', t);
    await P.close();
  }

  /* ---------- B-13: bodyweight lifts are judged at the latest weigh-in (moved from tests/r32b.js's part 1) ---------- */
  if (run('B-13')) {
    // Eight weekly sessions, the same sets each time, weigh-ins drifting up.
    const DATES = ['2026-08-19', '2026-08-26', '2026-09-02', '2026-09-09', '2026-09-16', '2026-09-23', '2026-09-30', '2026-10-07'];
    const BW = [80, 80.4, 80.1, 80.7, 81, 80.6, 81.2, 81.5];
    const seedBW = (L, bw, lists) => {
      const s = L.state; s.settings.onboarded = true; s.settings.unit = 'kg'; s.settings.rirMode = 'on'; s.draft = null;
      s.bodyweights = bw.map((kg, i) => ({ id: 'bw' + i, date: lists.dates[i], kg }));
      s.sessions = lists.dates.map((d, i) => ({ id: 's' + i, date: d, dayIdx: 0, dayId: null, dayName: 'T', routineId: '', notes: '', ex: lists.ex.map(([exId, rr, per]) => ({ exId, rr, sets: per(i).map(([w, r]) => ({ w, r, rir: 1, done: true })) })) }));
      L.invalidate();
    };
    const mk = (id, d, exId, sets, rr, extra) => ({ id, date: d, dayIdx: 0, dayId: null, dayName: 'T', routineId: '', notes: '', ...(extra || {}), ex: [{ exId, rr, sets: sets.map(([w, r, rir]) => ({ w, r, rir, done: true })) }] });
    const okR = (c, m, x) => ok(c, 'B-13: ' + m, x);
    const P = await open(FILE, { clock: '2026-10-07T18:00:00' });
    const r = await P.page.evaluate(([D, B, seedS, mkS]) => {
      const seedBW = eval(seedS); const mk = eval(mkS); const L = window.__ironlog; const out = {};
      const same = { dates: D, ex: [['pullup', [6, 10], () => [[0, 8], [0, 8], [0, 7]]], ['hangingLegRaise', [10, 15], () => [[0, 12], [0, 12], [0, 11]]]] };
      seedBW(L, B, same);
      out.prs = L.IDX().prs.map(p => [p.date, p.exId, p.type]); out.n30 = L.prsWithin(30).length;
      const b = L.allTimeBests('pullup'); out.front = b.front.map(f => [f.p.w, f.p.r, f.date]); out.heavy = b.heavy.date;
      const h = L.allTimeBests('hangingLegRaise'); out.hfront = h.front.map(f => [f.p.w, f.p.r, f.date]);
      // A heavier weigh-in today, then the same 8 pull-ups and 12 leg raises live.
      L.state.bodyweights.push({ id: 'bwT', date: '2026-10-08', kg: 82.4 }); L.invalidate();
      out.live8 = L.livePR('pullup', { w: 0, r: 8, rir: 1, done: true }, '2026-10-08');
      out.live12 = L.livePR('hangingLegRaise', { w: 0, r: 12, rir: 1, done: true }, '2026-10-08');
      out.live9 = L.livePR('pullup', { w: 0, r: 9, rir: 1, done: true }, '2026-10-08');
      out.live13 = L.livePR('hangingLegRaise', { w: 0, r: 13, rir: 1, done: true }, '2026-10-08');
      out.liveW = L.livePR('pullup', { w: 5, r: 8, rir: 1, done: true }, '2026-10-08');
      // Real progress still counts: a rep more in week 4, added load in week 7; leg raises a rep more in week 5.
      const grow = { dates: D, ex: [['pullup', [6, 10], i => i >= 6 ? [[5, 8], [5, 8], [5, 7]] : i >= 3 ? [[0, 9], [0, 8], [0, 8]] : [[0, 8], [0, 8], [0, 7]]], ['hangingLegRaise', [10, 15], i => i >= 4 ? [[0, 13], [0, 12], [0, 12]] : [[0, 12], [0, 12], [0, 11]]]] };
      seedBW(L, B, grow);
      out.grow = L.IDX().prs.map(p => [p.date, p.exId, p.type, p.big]);
      // Weigh-ins falling: still nothing from the scale, and the earlier real PR is kept.
      seedBW(L, B.map(v => 160 - v), grow);
      out.fall = L.IDX().prs.map(p => [p.date, p.exId, p.type, p.big]);
      // A loaded lift is judged as before.
      L.state.sessions = [mk('b1', '2026-09-30', 'bench', [[100, 8, 1], [100, 8, 1]], [6, 10]), mk('b2', '2026-10-07', 'bench', [[100, 9, 1], [100, 8, 1]], [6, 10])]; L.invalidate();
      out.bench = L.IDX().prs.map(p => [p.date, p.type, p.big]);
      out.guide = (() => { L.ACT.guideOpen({ dataset: {} }); L.state.modal = null; const t = document.querySelector('#modal').textContent.replace(/\s+/g, ' '); return /On a bodyweight lift a record is the set you did, judged at what you weighed that day, so a weigh-in never makes one or changes one\./.test(t) && /A bodyweight lift is read at your latest weigh-in for every workout, so the scale alone never makes it go up\./.test(t); })();
      return out;
    }, [DATES, BW, seedBW.toString(), mk.toString()]);
    okR(r.prs.length === 0 && r.n30 === 0, 'eight identical weeks with weigh-ins going up: no PRs listed or counted (r32 had 10)', r);
    okR(r.front.length === 1 && r.front[0][2] === '2026-08-19' && r.heavy === '2026-08-19', 'the bests board dates the pull-up record (8 reps) to the first session, not the heaviest day on the scale', r);
    okR(r.hfront.length === 1 && r.hfront[0][2] === '2026-08-19', 'and the leg raise record (12 reps) too', r.hfront);
    okR(r.live8 === null && r.live12 === null, 'after a weigh-in 0.9 kg up, the same 8 pull-ups and 12 leg raises are not a PR in the session', r);
    okR(!!r.live9 && !!r.live13, 'one more rep is a PR on both (' + r.live9 + ', ' + r.live13 + ')', r);
    okR(r.liveW === 'Weight PR', 'added load on pull-ups is a weight PR', r.liveW);
    const g = r.grow;
    okR(g.some(p => p[0] === '2026-09-09' && p[1] === 'pullup' && p[3]) && g.some(p => p[0] === '2026-09-30' && p[1] === 'pullup' && p[2] === 'Weight PR'), 'real progress still counts: 9 pull-ups (Sep 9) and +5 kg (Sep 30, a weight PR)', g);
    okR(g.some(p => p[0] === '2026-09-16' && p[1] === 'hangingLegRaise' && p[2] === 'Rep PR' && p[3]), 'and 13 leg raises (Sep 16) is a counted rep PR', g);
    okR(g.filter(p => p[1] === 'pullup').length === 2 && g.filter(p => p[1] === 'hangingLegRaise').length === 1, 'and nothing else: one PR per real change, none from the scale', g);
    okR(JSON.stringify(r.fall) === JSON.stringify(g), 'with weigh-ins going down instead, the same PRs, no more and none lost', { fall: r.fall, grow: g });
    okR(r.bench.length === 1 && r.bench[0][0] === '2026-10-07' && r.bench[0][2], 'a loaded lift is judged as before: bench 100 x 9 after 100 x 8 is a counted PR', r.bench);
    okR(r.guide, 'the Guide says a bodyweight record is the set done, judged at that day\'s weight, and that the trend is read at the latest weigh-in');

    // Through the screen: a session on the heavier day, tick 8 then 9 pull-ups.
    const ui = await P.page.evaluate(([D, B, seedS]) => {
      const seedBW = eval(seedS); const L = window.__ironlog;
      seedBW(L, B, { dates: D, ex: [['pullup', [6, 10], () => [[0, 8], [0, 8], [0, 7]]]] });
      L.state.bodyweights.push({ id: 'bwT', date: '2026-10-07', kg: 82.4 });
      const R = L.state.routines[0]; R.days[0].items = [{ uid: 'p', exId: 'pullup', sets: 3, repMin: 6, repMax: 10, rir: 1, rest: 120, inc: 2.5, ss: null }];
      L.state.sessions = L.state.sessions.filter(s => s.date < '2026-10-07'); L.invalidate();
      L.saveNow(); L.ui.tab = 'today'; L.ui.todayDay = 0; L.render(); L.ACT.startSession({ dataset: { day: '0' } });
      return true;
    }, [DATES, BW, seedBW.toString()]);
    const tick = async (si, reps) => {
      await P.page.fill(`.sg input[data-f="r"][data-b="0"][data-s="${si}"]`, String(reps));
      await P.page.click(`[data-act="sDone"][data-b="0"][data-s="${si}"]`); await P.page.waitForTimeout(150);
      return P.page.evaluate(s => { const b = document.querySelector(`[data-act="sDone"][data-b="0"][data-s="${s}"]`); const row = b && b.closest('.sg'); return row ? row.classList.contains('pr') : null; }, si);
    };
    okR(ui && (await tick(0, 8)) === false, 'on screen, 8 pull-ups on a heavier day: no PR mark on the row');
    okR((await tick(1, 9)) === true, 'on screen, 9 pull-ups: the row is marked a PR');
    okR(!P.errors.length, 'part 1 ran with no page errors', P.errors);
    await P.browser.close();
  }

  /* ---------- B-14: one count of PRs, the last 28 days with today ---------- */
  if (run('B-14')) {
    // PRs on Oct 14 (28 days before today: outside the window) and Oct 15 (inside it); the log starts Oct 7, so the
    // 28 days before the window are not covered and Stats shows no "was".
    const P = await lifter({ items: [['bench', 2, 6, 10]], log: [['2026-10-07', [['bench', [[185, 8, 2], [185, 8, 2]]]]], ['2026-10-14', [['bench', [[190, 8, 2], [190, 8, 2]]]]], ['2026-10-15', [['bench', [[195, 8, 2], [195, 8, 2]]]]]] });
    // At a glance, shown from the chip at the foot of Today where a new install keeps it hidden.
    const tile = async () => {
      if (await P.ev(() => !!document.querySelector('#view [data-act="secShow"][data-k="today:tiles"]'))) await P.tap('#view [data-act="secShow"][data-k="today:tiles"]', 250);
      return P.ev(() => { const t = [...document.querySelectorAll('#view .tile')].find(x => /with a PR/.test(x.textContent)); return t ? { v: t.querySelector('.tv').textContent.trim(), aria: t.getAttribute('aria-label') } : null; });
    };
    let tl = await tile();
    ok(tl && tl.v === '1' && /^1 lift with a PR in the last 4 weeks/.test(tl.aria), 'B-14: Today\'s tile counts Oct 15\'s PR and not Oct 14\'s, 28 days before: 1 lift', tl);
    let st = await stats(P);
    ok(st.kpi === 'PRs on 1 lift Last 4 weeks' && st.prsSub === '1 lift with a PR in the last 4 weeks.', 'B-14: Stats\' Progress says the same 1, "PRs on 1 lift" in the "Last 4 weeks", and Records "1 lift with a PR in the last 4 weeks."', { kpi: st.kpi, sub: st.prsSub });
    ok(st.prs.length === 1 && /^Barbell Bench Press Weight PR 195×8 Oct 15$/.test(st.prs[0]), 'B-14: Records lists the lift once, by its PR in the window (2.90, NEW-317)', st.prs);
    await P.tap('#tabs [data-tab="history"]', 250);
    const hist = await P.ev(() => [...document.querySelectorAll('#view .prb')].map(b => b.getAttribute('aria-label')));
    ok(hist.length === 2 && hist.every(a => a === '1 PR smashed'), 'B-14: History marks each of the two sessions "1 PR smashed"', hist);
    // A PR today joins the count everywhere.
    await start(P);
    await logSet(P, 0, 0, 200, 8);
    await finish(P);
    await P.tap('#modal button:has-text("Done")', 200);
    await P.tap('#tabs [data-tab="today"]', 250);
    tl = await tile();
    st = await stats(P);
    ok(tl && tl.v === '1' && st.kpi === 'PRs on 1 lift Last 4 weeks' && st.prsSub === '1 lift with a PR in the last 4 weeks.' && /^Barbell Bench Press Weight PR 200×8 Nov 11$/.test(st.prs[0] || ''), 'B-14: a Weight PR today on the same lift is still 1 lift on Today and on Stats, and Records shows its newest PR', { tl, kpi: st.kpi, sub: st.prsSub, prs: st.prs });
    await P.close();
  }

  /* ---------- B-15: Records, one row a lift, its newest PR ---------- */
  if (run('B-15')) {
    // Seventeen weekly sessions, each 5 lb heavier for the same reps: each a counted Weight PR after the first.
    const log = []; for (let k = 0; k < 17; k++) log.push([new Date(Date.UTC(2026, 6, 15 + 7 * k)).toISOString().slice(0, 10), [['bench', [[150 + 5 * k, 8, 2]]]]]);
    const P = await lifter({ items: [['bench', 1, 6, 10]], log });
    const st = await stats(P);
    // Since 2.90 (NEW-317) a lift is one row, its latest PR: sixteen PRs on one lift read as one lift that moved.
    ok(st.prs.length === 1 && /^Barbell Bench Press Weight PR 230×8 Nov 4$/.test(st.prs[0]), 'B-15: 16 PRs on one lift: one row, the lift, its tag, its newest set and its date', st.prs);
    await P.close();
  }

  /* ---------- B-16: All-time bests ---------- */
  if (run('B-16')) {
    // Rep records: for each load the most reps where no heavier set did as many; a warm-up and a drop set left out.
    const P = await lifter({ items: [['bench', 3, 6, 10]], log: [
      ['2026-10-01', [['bench', [[225, 3, 2, 'w'], [185, 8, 2], [175, 10, 2]]]]],
      ['2026-10-08', [['bench', [[205, 5, 2], [195, 5, 2], [155, 15, 2, 'd']]]]]] });
    const st = await stats(P);
    const b = st.board.find(x => x.ex === 'bench');
    ok(b && JSON.stringify(b.table) === JSON.stringify([['205 lb', '5', 'Oct 8'], ['185 lb', '8', 'Oct 1'], ['175 lb', '10', 'Oct 1']]), 'B-16: the rep records, heaviest first: 205 x 5, 185 x 8 and 175 x 10, each dated first done; 195 x 5 matched by a heavier set, the warm-up and the drop set left out', b && b.table);
    ok(b && b.lines[0] === `Heaviest, Oct 8 · best estimate ${lbE(e1(175, 10))} lb, Oct 1` && b.top === '205×5' && b.est === `Best Estimate ${lbE(e1(175, 10))} lb, Oct 1, from 175×10` && e1(175, 10) > e1(185, 8), 'B-16: its best estimate (175 x 10, 233) and its heaviest (205 x 5), each with its date, and the set the estimate is from', b);
    await P.close();
  }
  if (run('B-16')) {
    /* A set keeps the unit it was entered in, so one lift's records can be in two (NEW-407): the heading is the workout's
       own word for the column and names no unit, and every record names its own. Five lifts, each with a set in lb and a
       heavier one entered in kg, one for each of the workout's words but one; bodyweight alone has no load to give a
       unit to. */
    const kg = (w, r) => [w / LB, r, 2, { u: 'kg' }];
    const log = [
      ['2026-10-01', [['bench', [[135, 12, 2]]], ['pullup', [[0, 12, 2], [25, 10, 2]]], ['dbBench', [[60, 12, 2]]], ['latPulldown', [[120, 12, 2]]], ['assistPullup', [[-60, 12, 2]]]]],
      ['2026-10-08', [['bench', [kg(90, 5)]], ['pullup', [kg(20, 5)]], ['dbBench', [kg(40, 5)]], ['latPulldown', [kg(80, 5)]], ['assistPullup', [kg(-20, 5)]]]]
    ];
    const items = [['bench', 1, 6, 10], ['pullup', 1, 6, 10], ['dbBench', 1, 6, 10], ['latPulldown', 1, 6, 10], ['assistPullup', 1, 6, 10]];
    const P = await lifter({ items, log, bw: [['2026-09-30', 80]] });
    const st = await stats(P);
    // The heading over a lift's records, on its page: what the rows under it are.
    const heads = Object.fromEntries(st.board.filter(b => b.head).map(b => [b.ex, b.head]));
    ok(Object.keys(heads).length === 5 && Object.values(heads).every(h => !/\b(lb|kg)\b/i.test(h)), 'B-16: no heading in All-Time Bests names a unit (NEW-407)', heads);
    const loads = Object.fromEntries(st.board.map(b => [b.ex, b.table.map(r => r[0])]));
    const want = { bench: ['90 kg', '135 lb'], pullup: ['BW+20 kg', 'BW+25 lb', 'Bodyweight'], dbBench: ['40 kg', '60 lb'], latPulldown: ['80 kg', '120 lb'], assistPullup: ['BW−20 kg', 'BW−60 lb'] };
    ok(items.every(([id]) => JSON.stringify(loads[id]) === JSON.stringify(want[id])), 'B-16: every record names the unit it was entered in, the app\'s own included: 90 kg above 135 lb (NEW-407)', loads);
    // The workout's own column says the same word.
    await start(P);
    const col = [];
    for (let k = 0; k < items.length; k++) { await openLift(P, k); col.push(await P.ev(k => { const h = document.querySelector(`#blk-${k} .sg.head .lh`); return [window.__ironlog.state.draft.ex[k].exId, h ? h.textContent.trim() : null]; }, k)); }
    ok(col.length === 5 && col.every(([, h]) => h && !/\b(lb|kg)\b/i.test(h)) && new Set(col.map(c => c[1])).size === 5, 'B-16: and the workout\'s own load column has a word for what the number is, one for each of the five, never a unit (NEW-407)', { col, heads });
    await P.close();
  }
  if (run('B-16')) {
    // Seven lifts: every one in the sheet, the newest record first.
    const ids = ['bench', 'ohp', 'bbRow', 'backSquat', 'deadlift', 'legPress', 'latPulldown'];
    const P = await lifter({ items: [['bench', 1, 6, 10]], log: ids.map((id, k) => [`2026-10-0${k + 1}`, [[id, [[100, 8, 2]]]]]) });
    const st = await stats(P);
    const shown = st.board.map(x => x.ex);
    ok(JSON.stringify(shown) === JSON.stringify(ids.slice().reverse()), 'B-16: all seven lifts shown, the newest record first (the bench, oldest, last)', shown);
    await P.close();
  }

  if (run('B-16')) {
    /* The best set is the one with more reps at the load, whatever they were rated: five weeks of lat pulldown at 120 x 12
       at 1 in reserve and one 120 x 11 to failure: Today's preview, the workout's strip and the board all name 120 x 12, never
       the weaker 120 x 11 (REV16-C6; by the ratings the two named different sets). */
    const log = ['2026-10-01', '2026-10-08', '2026-10-15', '2026-10-22', '2026-10-29'].map(d => [d, [['latPulldown', [[120, 12, 1], [120, 12, 1]]]]]).concat([['2026-11-05', [['latPulldown', [[120, 11, 0]]]]]]);
    const P = await lifter({ items: [['latPulldown', 2, 8, 12]], log });
    await P.ev(() => { const L = window.__ironlog; L.ui.folds['today:session'] = true; L.render(); }); await wait(200);
    const pv = await previewBest(P, 'latPulldown');
    const st = await stats(P);
    const b = st.board.find(x => x.ex === 'latPulldown');
    ok(pv === 'Best 120×12, Oct 1' && b && b.est === `Best Estimate ${lbE(e1(120, 12))} lb, Oct 1, from 120×12`, 'B-16: Today\'s preview names 120 x 12 Best, and the board says its estimate comes from that same set', { pv, est: b && b.est });
    await start(P);
    const best = await heavyCell(P.page, 0);
    ok(best === 'Heaviest, Oct 1 120×12' && b && b.top === '120×12' && b.est === `Best Estimate ${lbE(e1(120, 12))} lb, Oct 1, from 120×12`, 'B-16: the workout names 120 x 12 the heaviest, and the board and the lift\'s page say the heaviest and the best estimate are that same set', { best, top: b && b.top, est: b && b.est });
    await P.close();
  }

  /* ---------- B-20: a workout's effort is read as of its day ---------- */
  if (run('B-20')) {
    /* A rating never moves a record (V, 2026-12-26: PRs and bests read weight and reps alone). Until 2.97 a blank effort
       read the lift's usual one, as of its day, and Corrected RIR corrected it; three logs that once read differently by
       their ratings now read by the set done. Estimates in kg here, shown to the half kilo. The usual effort itself, which
       the next load's reading still knows, is read as of the workout's own day (R75-3, below). */
    const kgE = v => String(Math.round(v * 2) / 2);
    const bench = st => st.board.find(b => b.ex === 'bench');
    const chk = { cal: { at: 8, pred: 2 } };
    for (const [what, log, load, day] of [
      ['rated 2, then a heavier day left blank, then lighter days rated 0', [
        ['2026-09-01', [['bench', [[100, 8, 2], [100, 8, 2], [100, 8, 2]]]]], ['2026-09-08', [['bench', [[100, 8, 2], [100, 8, 2], [100, 8, 2]]]]],
        ['2026-09-15', [['bench', [[102.5, 8, null], [102.5, 8, null], [102.5, 8, null]]]]],
        ['2026-10-06', [['bench', [[90, 8, 0], [90, 8, 0], [90, 8, 0]]]]], ['2026-10-13', [['bench', [[90, 8, 0], [90, 8, 0], [90, 8, 0]]]]]], 102.5, 'Sep 15'],
      ['with Corrected RIR on and two RIR checks after it', [
        ['2026-09-15', [['bench', [[100, 8, 2], [100, 8, 2], [100, 8, 2]]]]],
        ['2026-10-06', [['bench', [[70, 11, 0, chk]]]]], ['2026-10-13', [['bench', [[70, 11, 0, chk]]]]]], 100, 'Sep 15'],
      ['never rated until Oct 6', [
        ['2026-09-01', [['bench', [[100, 8, null], [100, 8, null], [100, 8, null]]]]], ['2026-09-08', [['bench', [[100, 8, null], [100, 8, null], [100, 8, null]]]]],
        ['2026-10-06', [['bench', [[100, 8, 2], [100, 8, 2], [100, 8, 2]]]]]], 100, 'Sep 1']
    ]) {
      const P = await lifter({ kg: true, settings: { unit: 'kg', ...(/Corrected/.test(what) ? { rirMode: 'cal' } : {}) }, items: [['bench', 3, 6, 10]], log });
      const want = `Heaviest and best estimate ${kgE(e1(load, 8))} kg, ${day}`;
      const before = (b => b && b.lines[0])(bench(await stats(P)));
      await start(P);
      for (let k = 0; k < 3; k++) await logSet(P, 0, k, 90, 8, 0);
      await finish(P);
      const after = (b => b && b.lines[0])(bench(await stats(P)));
      ok(before && before.startsWith(want) && after === before, `B-20: ${what}: "${want}", by the weight and the reps alone, before and after today's sets at 0`, { before, after });
      await P.close();
    }
    {
      // A blank set after rated ones, and the same set rated 4: a PR alike on its row, in its toast and in the recap.
      for (const rir of [null, 4]) {
        const P = await lifter({ kg: true, settings: { unit: 'kg' }, items: [['bench', 5, 6, 10]], log: [['2026-11-04', [['bench', [[100, 8, 2], [100, 8, 2], [100, 8, 2]]]]]] });
        await start(P);
        for (let k = 0; k < 4; k++) await logSet(P, 0, k, 100, 8, 0);
        await P.clearToasts();
        await logSet(P, 0, 4, 105, 8, rir);
        const t = await P.prToasts(), gold = await P.gold(0, 4);
        const rc = await finish(P);
        ok(t.length === 1 && t[0] === `Weight PR: Barbell Bench Press, 105×8. Heaviest before 100 kg, best estimate now ${kgE(e1(105, 8))}` && gold && /NEW PR/.test(rc || '') && /Barbell Bench Press/.test(rc || '') && !/Heaviest yet/.test(rc || ''), `B-20: 105 x 8 ${rir == null ? 'left blank' : 'rated 4 in reserve'} after four sets rated 0 today: the same PR on its row, in its toast and in the recap`, { t, gold, rc });
        await P.close();
      }
    }
    {
      /* R75-3, a guard (the review of 2.29's first try): History's Edit moving Sep 8's workout, its three sets rated 0, to
         Sep 22. Open, it reads the weeks before Sep 22 without its own saved copy: Sep 1's three sets at 2, a usual of 2,
         as it reads once saved there. Its own Sep 8 ratings read in, the usual would be 1. */
      const P = await lifter({ kg: true, settings: { unit: 'kg' }, items: [['bench', 3, 6, 10]], log: [
        ['2026-09-01', [['bench', [[100, 8, 2], [100, 8, 2], [100, 8, 2]]]]], ['2026-09-08', [['bench', [[100, 8, 0], [100, 8, 0], [100, 8, 0]]]]]] });
      const r = await P.ev(() => {
        const L = window.__ironlog; const id = L.state.sessions[1].id;
        const open = L.rirUsual('bench', { id: 'edit', date: '2026-09-22', editingId: id });
        L.state.sessions[1].date = '2026-09-22'; L.state = L.normalize(L.state); L.invalidate();
        return { open, saved: L.rirUsual('bench', '2026-09-22') };
      });
      ok(r.open === 2 && r.saved === 2, 'B-20: an edit moved to a later day reads its effort without its own saved copy, as once saved there (R75-3)', r);
      await P.close();
    }
  }

  /* ---------- B-17, B-18 and B-19: while training, before the app, and the Guide (moved from this suite's r47 checks) ---------- */
  const { engine } = require('./h');
  const CLOCK = '2026-10-15T10:00:00';
  const browser = await engine.launch();

  // B-17: the heaviest set shows while you train the lift.
  if (run('B-17')) {
    const P = await open(FILE, { browser, clock: CLOCK });
    const n = await P.page.evaluate(() => { const L = window.__ironlog;
      L.state.settings.onboarded = true; L.makeDemo(); L.saveNow(); L.render();
      document.querySelector('[data-act="startSession"]').click(); L.render();
      return L.state.draft.ex.length;
    });
    // Each lift opened as a lifter opens it, and the strip over its sets read: its Heaviest cell.
    const r = [];
    for (let i = 0; i < n; i++) {
      if (await P.page.$(`#view [data-act="bOpen"][data-b="${i}"]`)) { await P.page.click(`#view [data-act="bOpen"][data-b="${i}"]`); await wait(150); }
      const line = await heavyCell(P.page, i);
      r.push(await P.page.evaluate(([i, line]) => { const L = window.__ironlog; return { lift: L.EX(L.state.draft.ex[i].exId).name, line, onScreen: /Heaviest, /.test(document.getElementById('blk-' + i).textContent) }; }, [i, line]));
    }
    ok(r.length > 0 && r.every(x => x.line && x.onScreen), 'B-17: every lift with history shows its heaviest set during the session', r.filter(x => !x.onScreen).slice(0, 2));
    ok(r.every(x => /^Heaviest, /.test(x.line)), 'B-17: in the words the bests board uses, not a new name for it', r.map(x => x.line).slice(0, 2));
    ok(!P.errors.length, 'B-17: no page errors (heaviest on screen)', P.errors);
    await P.ctx.close();
  }

  // B-17: the heaviest set is named with its own day, beside last time's.
  if (run('B-17')) {
    const P = await open(FILE, { browser, clock: CLOCK });
    const r = await P.page.evaluate((lb) => { const L = window.__ironlog;
      L.state.settings.onboarded = true; L.makeDemo();
      const ss = L.sortedSessions(); const first = ss[0];
      // A much heavier bench, long before the lift's last session.
      first.ex.push({ exId: 'bench', rr: [3, 5], sets: [{ w: 315 * lb, r: 3, rir: 0, done: true }] });
      L.state = L.normalize(L.state); L.invalidate(); L.saveNow();
      const exps = L.IDX().byEx.bench || [];
      // The plan's day with the bench, started, and the bench opened: the strip over its sets says it.
      const R = L.state.routines.find(x => x.id === L.state.activeRoutineId), day = R.days.findIndex(d => (d.items || []).some(it => it.exId === 'bench'));
      L.ui.tab = 'today'; L.render(); L.ACT.startSession({ dataset: { day: String(day) } });
      const ago = Math.round((new Date(L.today() + 'T12:00:00') - new Date(first.date + 'T12:00:00')) / 864e5);
      // Its day as a label holds one: "Jul 2", or the year alone once the day no longer says which year.
      return { b: L.state.draft ? L.state.draft.ex.findIndex(b => b.exId === 'bench') : -1, oldDate: first.date, ago, oldDay: ago > 300 ? first.date.slice(0, 4) : new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(new Date(first.date + 'T12:00:00')), newestExposure: exps.length ? exps[exps.length - 1].date : null };
    }, LB);
    if (await P.page.$(`#view [data-act="bOpen"][data-b="${r.b}"]`)) { await P.page.click(`#view [data-act="bOpen"][data-b="${r.b}"]`); await wait(150); }
    r.old = await heavyCell(P.page, r.b);
    ok(r.old === `Heaviest, ${r.oldDay} 315×3` && r.oldDate < r.newestExposure, 'B-17: a best from an older session carries its date', r);
    ok(!P.errors.length, 'B-17: no page errors (dates)', P.errors);
    await P.ctx.close();
  }

  // B-18: a lifter who starts fresh can still bring in what they did before the app.
  if (run('B-18')) {
    const P = await open(FILE, { browser, clock: CLOCK });
    const r = await P.page.evaluate((lb) => { const L = window.__ironlog;
      L.state = L.normalize(null); L.state.settings.onboarded = true; L.state.settings.unit = 'lb'; L.invalidate(); L.saveNow();
      L.ui.tab = 'today'; L.render();
      const offered = document.getElementById('preApp');
      const before = L.allTimeBests('bench');
      // What Log a past workout saves: a freestyle session on an earlier date.
      L.state.sessions = [{ id: 'old', date: '2025-06-01', dayIdx: 0, dayId: null, dayName: 'Freestyle', routineId: '', notes: '', free: true,
        ex: [{ exId: 'bench', rr: [3, 5], sets: [{ w: 225 * lb, r: 5, rir: 0, done: true }] }] }];
      L.state = L.normalize(L.state); L.invalidate(); L.saveNow();
      const after = L.allTimeBests('bench');
      const sg = L.suggest('bench', L.planFor('bench'));
      L.ui.tab = 'dash'; L.ui.folds['dash:lifts'] = true; L.ui.dashEx = 'bench'; L.render();
      document.querySelectorAll('#view details').forEach(d => { d.open = true; }); L.render();
      return { offeredOnToday: !!(offered && offered.querySelector('[data-act="pastOpen"]')),
        before: !!before, heaviest: after && after.heavy ? Math.round(after.heavy.p.w / lb) : null,
        estimate: after && after.est ? Math.round(after.est.v / lb) : null,
        engineRead: L.whyTarget(sg), statsShows: /225/.test(document.getElementById('view').textContent) };
    }, LB);
    ok(r.offeredOnToday, 'B-18: with nothing logged, Today says where lifts done before the app go');
    ok(!r.before && r.heaviest === 225 && r.estimate > 225, 'B-18: a pre-app session becomes a real best: heaviest 225, an estimate above it', r);
    ok(r.statsShows, 'B-18: and it shows under Stats', r.statsShows);
    /* The engine reads it as a lift back after a long break, 16 months: it starts fresh, said as the time away, and
       nothing from before the break is asked (NEW-110, V 2026-11-10: an old best is never made a goal). Until 2.47
       it started from it, at 90% of 225, as after a break of weeks (r47). */
    ok(/^Back after 16 months: pick a weight/.test(r.engineRead) && !/225|205|200/.test(r.engineRead), 'B-18: the engine reads it as a lift back after 16 months: it starts fresh, nothing from before asked', r.engineRead);
    ok(!P.errors.length, 'B-18: no page errors (pre-app lifts)', P.errors);
    await P.ctx.close();
  }

  // B-19: the Guide tells a target and a record apart, and says what a PR is as the screens count one.
  if (run('B-19')) {
    const P = await open(FILE, { browser, clock: CLOCK });
    const g = await P.page.evaluate(() => { const L = window.__ironlog;
      L.state.settings.onboarded = true; L.saveNow(); L.ACT.guideOpen({ dataset: { topic: 'rules' } });
      return (document.getElementById('modal') || {}).textContent.replace(/\s+/g, ' ');
    });
    ok(/A target is not a record/.test(g), 'B-19: the Guide says a target is not a record');
    ok(/what to beat in today's workout/.test(g) && /best you have ever done/.test(g), 'B-19: and says what each one is', g.slice(0, 60));
    ok(/Lifts you did before this app count too, once you add them with \+ Past Workout in History\./.test(g), 'B-19: and where lifts from before the app go', g.slice(0, 60));
    /* NEW-135 (found building 2.54): the Guide said only a PR with a new best estimate is counted, and that more reps
       without one are named in the recap as heaviest yet. A set stronger than every earlier one is counted, a rep more
       past 12 reps to failure included (R72-4, V 2026-11-04: B-2, B-3), and only a heavier set is named heaviest yet (B-6). */
    ok(/Only a set stronger than every earlier one, this workout's sets included, is announced\./.test(g) && !/Only a PR with a new best estimate is announced and counted/.test(g), 'B-19: the Guide says only a set stronger than every earlier one, this workout\'s sets included, is announced (NEW-135: "Only a PR with a new best estimate"; V\'s decision 1 of 2026-11-17)', (g.match(/Only a[^.]*\./) || [])[0]);
    ok(/A heavier set that is not stronger is named in the recap as heaviest yet/.test(g) && !/a heavier set or more reps without one/.test(g), 'B-19: and that a heavier set that is not stronger is named heaviest yet, never more reps (NEW-135)', (g.match(/[^.]*heaviest yet[^.]*\./) || [])[0]);
    ok(!P.errors.length, 'B-19: no page errors (guide)', P.errors);
    await P.ctx.close();
  }

  // B-16 and B-17: a record from another year says its year wherever a best is shown (NEW-111, found building 2.47:
  // All-time bests and the heaviest line in a session read a 315 x 1 from 2016 as "Mar 1", this year's).
  if (run('B-16') || run('B-17')) {
    const P = await open(FILE, { browser, clock: CLOCK });
    hands(P);
    await P.page.evaluate((lb) => { const L = window.__ironlog; const S = L.state;
      S.settings.onboarded = true; S.settings.unit = 'lb';
      S.routines = [{ id: 'R1', name: 'Mine', schedule: 'weekly', days: [{ id: 'd1', name: 'Push', items: [{ uid: 'u1', exId: 'bench', sets: 3, repMin: 6, repMax: 10, rir: 2, rest: 150, ss: null }] }] }];
      S.activeRoutineId = 'R1';
      const one = (id, date, w, r) => ({ id, date, dayIdx: 0, dayId: null, dayName: 'Freestyle', routineId: '', notes: '', free: true, ex: [{ exId: 'bench', rr: [1, 5], sets: [{ w: w * lb, r, rir: 0, done: true }] }] });
      S.sessions = [one('a', '2016-03-01', 315, 1), one('b', '2026-10-01', 185, 5)];
      L.state = L.normalize(S); L.invalidate(); L.saveNow();
      L.ui.tab = 'today'; L.ui.folds['today:session'] = true; L.ui.todayDay = 0; L.render();
    }, LB);
    // Today's workout preview: its best, and a tap on the lift opens its page, whose Records name its heaviest set.
    const preview = await previewBest(P, 'bench');
    await P.tap('#view .pvw [data-act="liftOpen"][data-ex="bench"]', 250);
    const page = (await records(P)).page;
    await P.ev(() => window.__ironlog.ACT.pageUp({ dataset: {} }));
    // All-Time Bests' row of the lift, and the rows of rep records on its page, the heaviest first.
    const b = (await stats(P)).board.find(x => x.ex === 'bench') || { lines: [], table: [] };
    // The workout, started: the strip over the lift's sets.
    await P.ev(() => { const L = window.__ironlog; L.ui.pages = []; L.ui.tab = 'today'; L.render(); L.ACT.startSession({ dataset: { day: '0' } }); }); await wait(200);
    const r = { line: await heavyCell(P.page, 0), top: b.top, board: b.lines[0], table: b.table[0], page, preview };
    ok(r.line === 'Heaviest, 2016 315×1', 'B-17: the heaviest line in a session says the year of a 2016 record (2.46: "Mar 1")', r);
    ok(r.top === '315×1' && /^Heaviest and best estimate 315\slb, Mar 1, 2016$/.test(r.board) && JSON.stringify(r.table) === JSON.stringify(['315 lb', '1', 'Mar 1, 2016']), 'B-16: All-Time Bests says it, in the row, and the lift\'s page in its rows of rep records', r);
    ok(/Mar 1, 2016$/.test(r.preview || ''), 'B-17: and Today\'s workout preview names the best with its year', r);
    ok(/^Heaviest Mar 1, 2016 315×1 /.test(r.page || ''), 'B-17: and the lift\'s page, opened from Today\'s workout preview, names the best with its year', r);
    ok(!P.errors.length, 'B-16, B-17: no page errors (years)', P.errors);
    await P.ctx.close();
  }

  await browser.close();
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS'); process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL crashed:', e && e.stack || e); process.exit(1); });
