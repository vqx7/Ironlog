/* Stats' Records: the PRs of the last 4 weeks beside the 4 before, a few highlights, and All-Time Bests, a sheet of every
   lift's heaviest set and best estimate. Every row opens the lift's page, which has the rest of it. */

import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import { fmtDate } from './format';
import { RECENT_DAYS, RECENT_WEEKS } from './formulas';
import { estSaid, loadNote } from './loads';
import type { Records } from './bests';
import { allTimeBests, appU, exName, IDX, liftsMoving, liftU, sinceBack, sortedSessions } from './live';
import { everySet } from './model';
import type { ExerciseLike, Idx, Pr } from './model';
import { fmtBig, fmtE, liftWord, noLog, prWords, recent4w, setShort } from './display';
import { cameSaid } from './liftview';
import { PR_ICON } from './icons';
import { closeX } from './sheetsmisc';
import { ui } from './store';
import { addDays, count, today } from './util';
import { group, kv, markup, navRow, section, tap } from './view';
import type { Part } from './view';

/** The lifts Records lists for the last 4 weeks before the rest are asked for. */
const PR_LIFTS_SHOWN = 8;

/* ---------- All-Time Bests ---------- */

/** A lift's bests in one line: its heaviest set's day, and its best estimate, or its best set where that is another. */
function bestLine(ex: ExerciseLike, { est, top, heavy }: Pick<Records, 'est' | 'top' | 'heavy'>): string {
  const most = ex.assist ? 'Least help' : 'Heaviest',
    worth = estSaid(ex) && est ? `best estimate ${fmtE(ex, est.v)} ${liftU(ex)}${loadNote(ex)}` : '';
  if (worth && est && heavy?.date === est.date) return `${most} and ${worth}, ${fmtDate(heavy.date)}`;
  return [
    heavy ? `${most}, ${fmtDate(heavy.date)}` : '',
    worth && est
      ? `${worth}, ${fmtDate(est.date)}`
      : top && heavy && top.p !== heavy.p
        ? `best set ${setShort(ex, top.p)}, ${fmtDate(top.date)}`
        : ''
  ]
    .filter(Boolean)
    .join(' · ');
}
/* Back after a long break with a best from before it, the best since is said beside it, so the old number stays on record
   and the new ones show as they come (V, 2026-11-10). */
/** Every lift's bests, the newest record first, and how many lifts there are. */
export function bestsBoard(): { n: number; html: TemplateResult } {
  const rows = Object.keys(IDX().byEx)
    .flatMap(id => allTimeBests(id) ?? [])
    .sort((a, b) =>
      a.last != null && b.last != null && a.last !== b.last
        ? a.last < b.last
          ? 1
          : -1
        : a.ex.name.localeCompare(b.ex.name)
    );
  const row = (r: (typeof rows)[number]): TemplateResult => {
    const { ex } = r,
      back = sinceBack(ex.id),
      older = !!back && [r.heavy, estSaid(ex) ? r.est : r.top].some(x => !!x && x.date < back.from);
    return navRow(ex.name, 'liftOpen', {
      sub: html`${bestLine(ex, r)}${
        back && older && back.heavy
          ? html`<br>Since your break: ${setShort(ex, back.heavy.p)}. ${bestLine(ex, back)}`
          : nothing
      }`,
      value: r.heavy ? html`<b>${setShort(ex, r.heavy.p)}</b>` : undefined,
      data: { ex: ex.id }
    });
  };
  return {
    n: rows.length,
    html: rows.length
      ? group(rows.map(row))
      : html`<p class="muted">Your bests appear here after your first workout.</p>`
  };
}
/** All-Time Bests. */
export function bestsSheet(): TemplateResult {
  return html`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="abH"><div class="sheet-h"><h3 id="abH">All-Time Bests</h3>${closeX()}</div>${bestsBoard().html}
<p class="small muted">Warm-ups and drop sets left out. Open a lift for its most reps at each weight.</p>
<button type="button" class="btn sm" data-act="oldBestOpen">+ Best from Before</button></div>`;
}

/* ---------- the section ---------- */

/* A few facts a lifter likes to know and can act on: the lift that gained most over its trend, the one trained most in
   the last 4 weeks, and everything lifted since the first workout. Each needs the log to say it; none is a projection. */
/** Records' highlights, those the log can say. */
function highlights(I: Idx): Part {
  const top = liftsMoving()[0],
    from = addDays(today(), -(RECENT_DAYS - 1)),
    most = Object.entries(I.byEx)
      .map(([id, xs]) => {
        const lately = (xs || []).filter(x => x.date >= from);
        return { id, n: lately.length, sets: lately.reduce((a, x) => a + everySet(x).length, 0) };
      })
      .filter(x => x.n > 1)
      .sort((a, b) => b.sets - a.sets || b.n - a.n || exName(a.id).localeCompare(exName(b.id)))[0],
    total = I.sessVol.reduce((a, x) => a + x.vol, 0);
  const rows = [
    top ? kv('Biggest gain', html`${exName(top.id)}<br>${cameSaid(top.id)}`, 'liftOpen', { ex: top.id }) : null,
    most
      ? kv(`Most sets in ${RECENT_WEEKS} weeks`, `${exName(most.id)}, ${most.sets}`, 'liftOpen', { ex: most.id })
      : null,
    total > 0 ? kv('Total lifted', `${fmtBig(total)} ${appU()}`) : null
  ].filter(x => x != null);
  return rows.length > 1 ? html`<h4 class="gl">Highlights</h4>${rows}` : nothing;
}

/** One PR's row: the lift, what kind it is and when, and the set. */
function prRow(p: Pr): TemplateResult {
  const w = prWords(p);
  return navRow(exName(p.exId), 'liftOpen', {
    sub: `${w.tag} · ${fmtDate(p.date)}`,
    value: html`<b>${w.val}</b>`,
    data: { ex: p.exId }
  });
}

/* The PRs of the last 4 weeks, one row a lift (its latest), since a lifter reads progress by lift, not by set; with
   none, the latest PR ever, since most weeks set none and that is normal. */
/** Records: the last 4 weeks' PRs by lift, the highlights, and the way to every lift's bests. */
export function recordsSec(I: Idx): TemplateResult {
  const R4 = recent4w(),
    seen = new Set<string>(),
    latest = R4.prs.filter(p => !seen.has(p.exId) && seen.add(p.exId)),
    last = I.prs.find(p => p.big),
    all = !!ui.dashMore?.['prs'],
    shown = all ? latest : latest.slice(0, PR_LIFTS_SHOWN);
  const list = latest.length
    ? html`<p class="small muted u-m0-0-6">${count(latest.length, 'lift')} with a PR in the last ${RECENT_WEEKS} weeks${R4.back ? `, ${R4.prsP} in the ${RECENT_WEEKS} before` : ''}.</p>${shown.map(prRow)}${
        latest.length > shown.length
          ? html`<button type="button" class="btn sm u-mt8" ${tap('dashMore', { k: 'prs' })}>${latest.length - shown.length} More ${liftWord(latest.length - shown.length) === 'lift' ? 'Lift' : 'Lifts'}</button>`
          : nothing
      }`
    : last
      ? html`<p class="small muted u-m0-0-6">No PR in the last ${RECENT_WEEKS} weeks. Your latest:</p>${prRow(last)}`
      : html`<p class="muted u-m0">No PRs yet. Your first workout of a lift sets the mark to beat.</p>`;
  return section({
    sk: 'dash:records',
    key: 'records',
    id: 'sec-records',
    title: 'Records',
    sub: last
      ? html`<b>${exName(last.exId)}</b> ${prWords(last).val}, ${fmtDate(last.date)}`
      : noLog()
        ? 'Nothing logged yet'
        : 'No PRs yet',
    viz: last ? html`<span class="prb">${markup(PR_ICON)}</span>` : nothing,
    help: 'sec-records',
    helpBody:
      'Weight PR: your heaviest set ever. Rep PR: more reps than ever at that weight. Best Estimate: the most you could likely lift once, going by your sets.',
    body: html`${list}${highlights(I)}<div class="row u-mt10">${
      sortedSessions().length
        ? html`<button type="button" class="btn sm" data-act="bestsOpen">All-Time Bests</button><button type="button" class="btn sm" data-act="rewardsOpen">Rewards</button>`
        : nothing
    }<button type="button" class="btn sm" data-act="oldBestOpen">+ Best from Before</button></div>`
  });
}
