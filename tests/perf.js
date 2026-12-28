// Speed as the log grows (r47). Nothing stopped the app getting slower a year
// at a time: every other suite checks what the numbers are, none how long they
// take. The one that matters is ticking a set, which happens between sets at
// the gym; the rest matter less but are measured so a change shows up here
// rather than on V's phone in two years.
//
// The ceilings are generous on purpose. Measured on a quiet desktop at three
// years of training (624 sessions, about 11,000 sets): a tick is 21 ms, a
// Stats render 70 ms, an index rebuild 91 ms. A phone is roughly 3 to 4 times
// slower, and a CI runner is slower and noisier than either, so each ceiling
// is about four times what was measured. This catches a change that makes
// something several times worse, not ordinary variation.
//
// The timing line (2.93, items 4 and 398; V's ok of decision 9, 2026-12-20): Settings > More shows the version alone,
// and a Diagnostics tap holds the rest: the account, the errors logged, the rows' check, and how long the app took on
// this phone this visit (its start, Today, the workout, Stats and the last sync), which Copy Diagnostics carries for
// a problem report, so a slow spot is measured on a lifter's own phone before anything is made faster.
const { open, engine } = require('./h');
const fails = []; const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x) : ''); } else console.log('ok  ', m, x !== undefined ? JSON.stringify(x) : ''); };

const CEIL = { tick: 90, stats: 300, today: 120, idx: 400 };   // milliseconds, three years of training

(async () => {
  const browser = await engine.launch();
  const P = await open('index.html', { browser, clock: '2026-10-15T10:00:00' });
  const r = await P.page.evaluate(async () => {
    const L = window.__ironlog; const w = ms => new Promise(r => setTimeout(r, ms));
    const s = L.state; s.settings.onboarded = true;
    const R = L.activeRoutine(); const days = R.days.filter(x => !x.rest);
    const ids = s.exercises.slice(0, 40).map(e => e.id);
    // Three years at four sessions a week, six lifts of three sets each.
    const ss = []; let n = 0;
    for (let k = 0; k < 156 * 4; k++) ss.push({ id: 'p' + n++, date: L.addDays(L.today(), -(k * 2 + 1)),
      dayIdx: 0, dayId: days[0].id, dayName: days[k % days.length].name, routineId: R.id, notes: '',
      ex: Array.from({ length: 6 }, (_, j) => ({ exId: ids[(n + j) % ids.length], rr: [6, 10],
        sets: Array.from({ length: 3 }, () => ({ w: 40 + ((n + j) % 30) * 2.5, r: 6 + (n % 5), rir: 1, done: true })) })) });
    s.sessions = ss; L.state = L.normalize(s); L.invalidate();
    const med = a => { a = [...a].sort((x, y) => x - y); return +a[Math.floor(a.length / 2)].toFixed(1); };
    const times = (f, reps) => { const out = []; for (let i = 0; i < reps; i++) { const t0 = performance.now(); f(); out.push(performance.now() - t0); } return med(out); };

    const idx = times(() => { L.invalidate(); L.IDX(); }, 3);
    L.IDX();
    const today = times(() => { L.ui.tab = 'today'; L.render(); }, 5);
    const stats = times(() => { L.ui.tab = 'dash'; L.render(); }, 5);

    // Ticking a set, the one a lifter waits on between sets.
    L.state.draft = null; L.saveNow(); L.ui.tab = 'today'; L.render();
    document.querySelector('[data-act="startSession"]').click(); await w(80); L.render();
    const ticks = [];
    for (let i = 0; i < 6; i++) {
      const btn = document.querySelector(`[data-act="sDone"][data-b="0"][data-s="${i % 3}"]`); if (!btn) break;
      const inp = document.querySelector(`[data-f="r"][data-b="0"][data-s="${i % 3}"]`);
      if (inp) { inp.value = '8'; inp.dispatchEvent(new Event('input', { bubbles: true })); }
      const t0 = performance.now(); btn.click(); ticks.push(performance.now() - t0);
    }
    return { sessions: ss.length, sets: ss.length * 18, idx, today, stats, tick: med(ticks) };
  });

  console.log(`  ${r.sessions} sessions, ${r.sets} sets (three years of training)`);
  ok(r.tick <= CEIL.tick, `ticking a set stays under ${CEIL.tick} ms`, r.tick);
  ok(r.today <= CEIL.today, `the Today screen draws under ${CEIL.today} ms`, r.today);
  ok(r.stats <= CEIL.stats, `the Stats screen draws under ${CEIL.stats} ms`, r.stats);
  ok(r.idx <= CEIL.idx, `the analytics rebuild stays under ${CEIL.idx} ms`, r.idx);
  ok(!P.errors.length, 'no page errors', P.errors);

  // The timing line behind Diagnostics, on this same three-year log: each screen drawn once more, then Settings > More.
  const d = await P.page.evaluate(async () => {
    const L = window.__ironlog; const w = ms => new Promise(r => setTimeout(r, ms));
    L.log('test', new Error('A planted error'));
    for (const t of ['today', 'dash', 'today']) { L.ui.tab = t; L.render(); await w(30); }
    L.ui.tab = 'settings'; L.render(); await w(50);
    // 3.0: More is a page of Settings.
    L.ui.pages = []; L.ACT.setOpen({ dataset: { g: 'more' } }); const g = document.querySelector('#setPage'); await w(30);
    // On show: not inside a fold that is closed (a closed fold's content keeps its boxes in some engines).
    const shown = el => !!el && !el.closest('details:not([open])');
    const body = g;
    const version = [...body.querySelectorAll('p, .nav .v')].find(p => /^Version /.test(p.textContent.trim()));
    const diag = body.querySelector('#diag');
    const closed = { version: version ? version.textContent.trim() : null, diag: !!diag && diag.tagName === 'DETAILS' && !diag.open,
      summary: diag ? diag.querySelector('summary .a > b').textContent.trim() : null,
      seen: [...body.querySelectorAll('[data-act]')].filter(shown).map(b => b.dataset.act), text: body.innerText };
    if (diag) diag.open = true; await w(30);
    const line = document.getElementById('timingLine');
    const open = { timing: line ? line.textContent.trim() : null, text: body.innerText, seen: [...body.querySelectorAll('[data-act]')].filter(shown).map(b => b.dataset.act) };
    L.ACT.diagCopy(); const copied = JSON.parse((L.ui.modal || {}).text || '{}'); L.ui.modal = null; L.render();
    return { closed, open, copied: copied.timing || null };
  });
  ok(d.closed.version && /^Version \d+\.\d+/.test(d.closed.version) && !/·|error|account|Rows/i.test(d.closed.version), 'Settings > More: the version line holds the version alone, even with an error logged', d.closed.version);
  ok(d.closed.diag && d.closed.summary === 'Diagnostics' && !d.closed.seen.includes('diagCopy') && !d.closed.seen.includes('diagClear') && !/logged error|A planted error|Timing/.test(d.closed.text), 'the rest is behind a Diagnostics tap, closed: no error, count, timing or Copy Diagnostics on show', d.closed);
  const ms = (k) => { const m = new RegExp(`${k} (\\d+) ms`).exec(d.open.timing || ''); return m ? +m[1] : null; };
  ok(d.open.timing && /^Timing this visit:/.test(d.open.timing) && [ms('start'), ms('Today'), ms('Stats')].every(v => v != null && v >= 0), 'opened, Diagnostics shows how long the start, Today and Stats took this visit, in milliseconds', d.open.timing);
  ok(/1 logged error/.test(d.open.text) && /A planted error/.test(d.open.text) && d.open.seen.includes('diagCopy') && d.open.seen.includes('diagClear'), 'and the error logged, its count, Copy Diagnostics and Clear Log', d.open);
  ok(d.copied && typeof d.copied.start === 'number' && typeof d.copied.today === 'number' && typeof d.copied.stats === 'number', 'Copy Diagnostics carries the timing for a problem report', d.copied);
  // The workout's own draw and a sync are timed when they happen: the workout open here, and no account in this run.
  const wk = await P.page.evaluate(async () => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); await new Promise(r => setTimeout(r, 30)); L.ACT.diagCopy(); const c = JSON.parse((L.ui.modal || {}).text || '{}'); L.ui.modal = null; L.render(); return c.timing || null; });
  ok(wk && typeof wk.workout === 'number' && !('sync' in wk), 'with a workout open, its draw is timed; with no account, no sync is', wk);
  // A step of account work, timed as the gate times each (a pull, a send, the photo, the rows, a sign-out): the line
  // names it the last account step, not a save, since it times any of them (2.94; found by the check of 2.93's message).
  const step = await P.page.evaluate(async () => { const L = window.__ironlog; if (!L.timed) return null; L.timed('sync', 12); L.ui.tab = 'settings'; L.render(); await new Promise(r => setTimeout(r, 30));
    L.ui.pages = []; L.ACT.setOpen({ dataset: { g: 'more' } }); const g = document.querySelector('#setPage'); const f = g.querySelector('#diag'); if (f) f.open = true; await new Promise(r => setTimeout(r, 30));
    const l = document.getElementById('timingLine'); return l ? l.textContent.trim() : null; });
  ok(step && /last account step 12 ms/.test(step) && !/save/.test(step), 'the timing line names the last step of account work as such', step);
  await P.ctx.close(); await browser.close();
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS'); process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL crashed:', e && e.stack || e); process.exit(1); });
