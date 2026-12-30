/* Stats' Muscles: whether each muscle gets enough. A bar a muscle, its weekly sets against its target, each opening the
   muscle's own page (musclepage.ts); the balance by region; and the tape against the sets, where it was measured. The
   weeks picked here are read everywhere in the section, and on a muscle's page. */

import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import { MEAS, MK, ML, injLabel } from './library';
import { fmtDate } from './format';
import { TAPE_WEEKS } from './formulas';
import { avgWeeksTxt } from './weeks';
import type { WeeklyAvg } from './weeks';
import { REGION_WKS } from './layout';
import { avgWait, avgWeeks, bodyU, bwAt, fmtBody, IDX, injuredSet, muscleStatus, weekStart } from './live';
import type { Idx } from './model';
import { LU, lenD, noLog, onTarget, onTargetSaid, regionSrc, regionWk, sizeRows, sizeWhat } from './display';
import { volumeRows } from './volume';
import { closeX } from './sheetsmisc';
import { state, ui } from './store';
import { addDays, andList, count, PERCENT, r1, today, upFirst, WEEK_DAYS } from './util';
import { chartsLoading, dirMark, section, subsection, tap, tipButton } from './view';
import type { Part } from './view';
import { rirOff } from './effort';

/** A tape change under this many centimetres is within what a tape repeats to (typical minimum detectable change 5 to 15 mm): about 1 cm on a limb or the neck, 1.5 on the chest. */
const TAPE_NOISE_CM = { chest: 1.5, other: 1 } as const;
/** Under this share of recent sets with an RIR, Muscles says how much is assumed. */
const RIR_COVER_PCT = 70;
/** The weeks Week by Week lists, this one last. */
const TABLE_WEEKS = 4;

/* ---------- the weeks averaged ---------- */

/** What an average is of, in words, with the weeks it leaves out behind an i. */
export function avgSaid(avg: WeeklyAvg): Part {
  const left = avg._missed || avg._light || avg._rest || avg._brk;
  return left
    ? html`average of ${count(avg._weeks, 'week')} trained. ${tipButton(`${upFirst(avgWeeksTxt(avg))}.`, 'The weeks averaged')}`
    : `average of ${avg._weeks === 1 ? 'your last full week' : `the last ${avg._weeks} weeks`}.`;
}
/* The ranges offered are the ones the log fills, each named by the weeks it averages: three full weeks logged offer 2
   and 3, never a 4 that averages 3. */
/** The weeks to average, one picked; nothing where the log fills only one range. */
function weeksPick(): Part {
  const on = regionWk();
  let most = 0;
  const has = REGION_WKS.flatMap(([n]) => {
    const w = avgWeeks(n)?._weeks ?? 0;
    if (w <= most) return [];
    most = w;
    return [{ n, w }];
  });
  if (has.length < 2) return nothing;
  const used = has.filter(x => x.n <= on).pop() ?? has[0];
  return html`<div class="seg fill" role="group" aria-label="Weeks averaged">${has.map(
    x =>
      html`<button type="button" class=${x === used ? 'chip on' : 'chip'} aria-pressed=${String(x === used)} ${tap('regionWk', { v: x.n })}>${count(x.w, 'Week')}</button>`
  )}</div>`;
}

/* ---------- the tape ---------- */

/** Size Check: each site measured, its change, and the sets its muscles got in between. */
function sizeBody(): TemplateResult {
  const rows = sizeRows();
  const names: Record<string, string> = Object.fromEntries(MEAS);
  if (!rows.length)
    return html`<p class="muted">Measure again at least ${TAPE_WEEKS.from} weeks after the first time, in <b>Body</b> on <b>Today</b>. You'll see each one next to its muscles' sets.</p>`;
  const ms = [...state.measurements].sort((a, b) => (a.date < b.date ? -1 : 1));
  const ctx = (r: { from: string; to: string }): string => {
    const w = ms.filter(m => (m.waist ?? 0) > 0 && m.date >= r.from && m.date <= r.to);
    const w0 = w[0],
      w1 = w[w.length - 1];
    const wd = w.length >= 2 && w0 && w1 ? (w1.waist ?? 0) - (w0.waist ?? 0) : null;
    const b0 = bwAt(r.from),
      b1 = bwAt(r.to);
    const bd = b0 != null && b1 != null && state.bodyweights.length >= 2 ? b1 - b0 : null;
    const bits: string[] = [];
    if (wd != null) bits.push(`waist ${wd >= 0 ? '+' : ''}${lenD(wd)} ${LU()}`);
    if (bd != null) bits.push(`bodyweight ${bd >= 0 ? '+' : ''}${fmtBody(bd)} ${bodyU()}`);
    return bits.length ? ` Same stretch: ${bits.join(', ')}.` : '';
  };
  const sgn = (v: number): string => (v >= 0 ? '+' : '') + lenD(v);
  // Under TAPE_NOISE_CM is within what a tape repeats to.
  const mdc = (k: string): number => (k === 'chest' ? TAPE_NOISE_CM.chest : TAPE_NOISE_CM.other);
  /* Rows measured on the same days share their stretch, waist, and
     bodyweight, so those are said once above them (V: the same sentence
     under every row). */
  const span = (r: { from: string; to: string }): string => `${fmtDate(r.from)} to ${fmtDate(r.to)}`;
  const r0 = rows[0];
  const one = !!r0 && rows.every(r => span(r) === span(r0) && ctx(r) === ctx(r0));
  const c0 = r0 ? ctx(r0) : '';
  const top =
    one && r0
      ? html`<p class="small muted u-m0-0-4">${span(r0)}${c0 ? c0.replace(/^ Same stretch: /, ': ') : '.'}</p>`
      : nothing;
  return html`${top}${rows.map(
    r =>
      html`<div class="u-p6-0_bb1-solid-line"><div class="row spread"><b>${names[r.k]}</b><span class="num">${dirMark(Math.abs(r.d) < mdc(r.k) ? 'open' : r.d > 0 ? 'up' : 'down', { plain: true })} ${sgn(r.d)} ${LU()}</span></div><p class="small muted u-m2-0-0">${one ? '' : `${span(r)}, `}${sizeWhat(r)}.${one ? '' : ctx(r)}</p></div>`
  )}<p class="small muted hastip u-mt8" data-tip="Same spot, same time of day, before training, relaxed or flexed the same way each time. Under about 1 cm on arms, thighs, calves, and neck, or 1.5 cm on the chest, is too small to trust: a tape can read that far off.">How to Measure</p>`;
}

/* ---------- the section ---------- */

/** How much of the last 4 weeks of volume is measured rather than assumed, said only when under RIR_COVER_PCT of recent sets carry an RIR. */
function rirCoverLine(I: Idx): Part {
  const rc = I.rirCov;
  const pct = rc.total && !rirOff() ? Math.round((rc.logged / rc.total) * PERCENT) : null;
  return pct == null || pct >= RIR_COVER_PCT
    ? nothing
    : html`<p class="small muted hastip u-m8-0-0" data-tip="A set you don't rate still counts in full.">You rated ${pct}% of recent sets. The lighter part of each bar is the rest.</p>`;
}

/** Muscles: a bar a muscle, the balance by region and the tape, and how many muscles are on target beside its title. */
export function musclesSec(I: Idx): TemplateResult {
  const avg = avgWeeks(regionWk()),
    rs = regionSrc(),
    on = onTarget(avg),
    w = avgWait(),
    // With no target at all every muscle trained is listed.
    all = !!ui.dashMore?.['tracked'] || !on.of,
    line = on.of
      ? ' The line marks where your target starts.'
      : avg?._free
        ? ' Targets start with your first full week on this plan.'
        : '';
  const bars = avg
    ? html`${weeksPick()}<p class="small muted u-m8-0-0" id="avgLine">Weekly sets, ${avgSaid(avg)}${line}</p>${volumeRows(avg, { conf: rirOff() ? null : avg._conf, open: true, all })}${rirCoverLine(I)}`
    : html`<p class="muted u-m0">${w.lead}An average ${w.kind === 'back' ? 'comes back' : 'starts'} after ${w.after}.</p>${
        Object.values(on.sets).some(v => v > 0)
          ? html`<p class="small muted u-m8-0-0" id="avgLine">Weekly sets, this week so far.${line}</p>${volumeRows(on.sets, { soFar: true, open: true, all })}`
          : nothing
      }`;
  const st = avg ? muscleStatus(avg) : null,
    more = st && avg && !all ? MK.filter(m => st[m].st === 'track' && (avg[m] || 0) > 0).length : 0;
  // An area flagged injured asks for no sets: said once here, so a bar under its target reads as paused, not missed.
  const hurt = [...injuredSet()].map(injLabel);
  return section({
    sk: 'dash:volume',
    key: 'volume',
    id: 'sec-volume',
    title: 'Muscles',
    sub: noLog()
      ? 'Nothing logged yet'
      : !on.of
        ? onTargetSaid(on)
        : html`<b>${on.n} of ${on.of}</b> on target${on.soFar ? ' so far' : ''}`,
    help: 'sec-volume',
    helpBody:
      'A working set counts 1 for its main muscle and half for each helper. Targets come from your plan until you type your own.',
    body: noLog()
      ? html`<p class="muted u-m0">Fills in after a few workouts.</p><div class="chartbox tall"><canvas id="chRadar"></canvas></div>${chartsLoading()}`
      : html`${bars}${hurt.length ? html`<p class="small muted u-m6-0-0">Targets paused for injury: ${andList(hurt)}.</p>` : nothing}<div class="row u-mt10"><button type="button" class="btn sm" data-act="weekSetsOpen">Week by Week</button>${
          more
            ? html`<button type="button" class="btn sm" ${tap('dashMore', { k: 'tracked' })}>${more} More</button>`
            : nothing
        }<button type="button" class="btn sm" data-act="bandsGo">Targets</button></div>
<h4 class="gl">Balance</h4><div class="chartbox tall"><canvas id="chRadar"></canvas></div>${chartsLoading()}${
          rs.week
            ? html`<p class="small muted u-tc">This week so far.</p>`
            : rs.old
              ? html`<p class="small muted u-tc">Nothing logged in the last ${regionWk()} weeks: showing ${rs.label}.</p>`
              : nothing
        }${state.measurements.length ? subsection('dash:sub:size', 'Size Check', sizeBody(), '', 'sub-size') : nothing}`
  });
}

/* ---------- every muscle, week by week ---------- */

/** Week by Week: the sets each muscle got in each of the last weeks, this one so far last. */
export function weekSetsSheet(): TemplateResult {
  const cur = weekStart(today()),
    weeks = Array.from({ length: TABLE_WEEKS }, (_, i) => addDays(cur, -WEEK_DAYS * (TABLE_WEEKS - 1 - i))),
    sets = IDX().weekSets,
    got = (w: string, m: string): number => sets[w]?.[m] ?? 0,
    st = muscleStatus({});
  const rows = MK.filter(m => st[m].st !== 'track' || weeks.some(w => got(w, m) > 0));
  return html`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="wsH"><div class="sheet-h"><h3 id="wsH">Week by Week</h3>${closeX()}</div>
<p class="small muted u-m0-0-8">Weekly sets. This week is so far.</p>
<table class="mwk"><thead><tr><th><span class="vh">Muscle</span></th>${weeks.map(w => html`<th>${fmtDate(w)}</th>`)}</tr></thead><tbody>${rows.map(
    m =>
      html`<tr><th><button type="button" class="linkbtn tall" ${tap('muscleOpen', { m })}>${ML[m]}</button></th>${weeks.map(w => html`<td>${r1(got(w, m))}</td>`)}</tr>`
  )}</tbody></table></div>`;
}
