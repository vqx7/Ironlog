/* Rewards: what the lifter's own training has earned (rewards.ts counts it from the log). Results first (V, 2026-12-27):
   what the lifts earned and the three rewards closest, then the streak with its own next step, the title and the
   counts, each in the lifter's words. Opened from Today's streak, Stats' Records and the recap; a medal of a lift
   opens the lift. The words of a reward are said here once, for this page, the recap and a lift's own page. */

import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import type { Earned, InSight } from './model';
import type { Rewards, StripWeek } from './rewards';
import { EX, exName, fmtWOf, liftU, pushes, rewards } from './live';
import { goalWords } from './display';
import { loadNote } from './loads';
import { NIL, fmtDate } from './format';
import { PERCENT, count } from './util';
import { ui } from './store';
import { streakSaid } from './todaycard';
import { group, kv, tap } from './view';
import { STREAK_RULE } from './weeks';
import type { Part } from './view';

/** The medals shown before the rest are asked for: three rows of them. */
const EARNED_SHOWN = 9;
/** A space a line never breaks at. */
const NBSP = '\u00a0';
/** The least of a bar drawn, in percent, so that a start still shows. */
const BAR_LEAST = 3;

/** A reward's name: "8-Week Streak", "First PR", "2 Plates a Side", "Up 25% from Your Start", a goal as it was set, a title. */
export function rewardName(e: Pick<Earned, 'kind' | 'n' | 'exId' | 'goal'>, title = ''): string {
  switch (e.kind) {
    case 'streak':
      return `${e.n}-Week Streak`;
    case 'prs':
      return e.n === 1 ? 'First PR' : `${e.n} PRs`;
    case 'plates':
      return `${e.n} ${e.n === 1 ? 'Plate' : 'Plates'} a Side`;
    case 'up':
      return `Up ${e.n}% Since You Started`;
    case 'goal':
      return e.exId && e.goal ? goalWords(EX(e.exId), e.goal, e.goal.u) : 'Goal';
    case 'title':
      return `Title: ${title}`;
  }
}
/** A reward by its lift where it is of one: "Bench Press, 2 Plates a Side", "Bench Press goal, 225 lb × 5". */
export function rewardSaid(e: Pick<Earned, 'kind' | 'n' | 'exId' | 'goal'>, title = ''): string {
  return `${e.exId ? `${exName(e.exId)}${e.kind === 'goal' ? ' goal' : ''}, ` : ''}${rewardName(e, title)}`;
}
/** What a reward in sight still takes, at the right of its name. */
function sightLeft(x: InSight): string {
  switch (x.kind) {
    case 'streak':
      return `${count(x.n - x.now, 'week')} to go`;
    case 'prs':
      return x.now ? `${x.now} so far` : 'None yet';
    case 'plates': {
      const ex = EX(x.exId || '');
      return `${fmtWOf(ex, x.load ?? 0)} ${liftU(ex)}${loadNote(ex)}, best ${fmtWOf(ex, x.now)}`;
    }
    case 'up':
      return `+${Math.floor(x.now)}% so far`;
    case 'goal':
      return `${Math.floor(x.now)}% there`;
  }
}

/** A medal: its number, what it is, and the lift and day it was reached; one of a lift opens the lift. */
function medal(e: Earned): TemplateResult {
  const n = e.kind === 'up' ? `+${e.n}%` : e.kind === 'goal' ? '✓' : String(e.n),
    name =
      e.kind === 'plates'
        ? e.n === 1
          ? 'Plate a Side'
          : 'Plates a Side'
        : e.kind === 'up'
          ? 'Since You Started'
          : rewardName(e),
    // The day stays whole on its line.
    sub = `${e.exId ? `${exName(e.exId)}${e.kind === 'goal' ? ' goal' : ''}, ` : ''}${fmtDate(e.date).replace(' ', NBSP)}`,
    body = html`<span class=${n.length > 2 ? 'm sm3' : 'm'}>${n}</span><b>${name}</b>${sub}`;
  return e.exId
    ? html`<button type="button" ${tap('liftOpen', { ex: e.exId })}>${body}</button>`
    : html`<div>${body}</div>`;
}
/** The last weeks as cells: trained to plan, off or looked after, short, before the log, and this week's count. */
function stripPart(strip: readonly StripWeek[]): TemplateResult {
  const met = strip.filter(w => w.was === 'met').length,
    now = strip.find(w => w.was === 'now');
  const cell = (w: StripWeek): TemplateResult =>
    w.was === 'met'
      ? html`<i class="y">✓</i>`
      : w.was === 'now'
        ? html`<i class="n">${w.need ? `${w.done ?? 0}/${w.need}` : NIL}</i>`
        : w.was === 'before'
          ? html`<i class="f"></i>`
          : w.was === 'none'
            ? html`<i>${NIL}</i>`
            : html`<i></i>`;
  const said = `You hit your plan in ${met} of the last ${strip.length} weeks${now?.need ? `, ${now.done ?? 0} of ${now.need} workouts this week` : ''}`;
  return html`<div class="wks" role="img" aria-label=${said}>${strip.map(cell)}</div>`;
}
/** The streak, large: its weeks, whether it is the best yet, and what this week takes; before any, the words alone, never a large 0, and nothing for a lifter who turned Push Me to Progress off. */
function heroPart(r: Rewards): Part {
  const s = streakSaid(),
    { weeks, best } = r.streak;
  if (!weeks && !pushes()) return nothing;
  if (!weeks)
    return html`<section class="rwd"><div class="a"><b>${s ? s.title : 'No streak yet'}</b><span>${s ? s.line : 'Starts with your first full week'}</span></div></section>`;
  const stands = best > weeks ? `Your best is ${count(best, 'week')}.` : weeks > 1 ? 'Your best yet.' : '';
  return html`<section class="rwd"><div class="big">${weeks}</div><div class="a"><b>week streak</b><span>${stands} ${s ? `${s.line}.` : ''}</span></div></section>`;
}
/** A reward in sight and how far along it is; one of a lift opens the lift. */
function sightRow(x: InSight): TemplateResult {
  const pct = Math.max(BAR_LEAST, Math.min(PERCENT, Math.round(x.share * PERCENT))),
    body = html`<b>${rewardSaid(x)}</b><span>${sightLeft(x)}</span><span class="bar"><i style=${`width:${pct}%`}></i></span>`;
  return x.exId
    ? html`<button type="button" class="ns" ${tap('liftOpen', { ex: x.exId })}>${body}</button>`
    : html`<div class="ns">${body}</div>`;
}
/** The three rewards closest, each with how far along it is. */
function sightPart(next: readonly InSight[]): Part {
  if (!next.length) return nothing;
  return html`<h3 class="gl">Next</h3><div class="gp">${next.map(sightRow)}</div>`;
}
/** What was earned, the newest first, the rest a tap away. */
function earnedPart(earned: readonly Earned[]): Part {
  if (!earned.length) return html`<h3 class="gl">Earned</h3><p class="muted small u-m0">Nothing yet.</p>`;
  const all = !!ui.dashMore?.['rewards'],
    shown = all ? earned : earned.slice(0, EARNED_SHOWN);
  return html`<h3 class="gl">Earned</h3><div class="bdg">${shown.map(medal)}</div>${
    earned.length > shown.length
      ? html`<button type="button" class="btn sm u-mt12" ${tap('dashMore', { k: 'rewards' })}>Show All ${earned.length}</button>`
      : nothing
  }`;
}
/** The title, by weeks trained to plan in all, and the one after. */
function titlePart(t: Rewards['title']): TemplateResult {
  // Before the first such week there is nothing to count, and a 0 says nothing was lost.
  const weeks = t.weeks ? `${count(t.weeks, 'week')} so far` : 'Goes by weeks that count';
  return html`<h3 class="gl">Title</h3>${group(
    html`<div class="nav"><span class="a"><b>${t.name ?? 'None yet'}</b><span>${weeks}</span></span>${
      t.next ? html`<span class="v"><b>${t.next.name}</b>at ${t.next.at} weeks</span>` : nothing
    }</div>`
  )}`;
}

/** The Rewards page. */
export function rewardsPage(): TemplateResult {
  const r = rewards();
  return html`<button type="button" class="bk" data-act="pageUp">Back</button>
<div class="ph q"><div><h2>Rewards</h2></div></div>
${earnedPart(r.earned.filter(e => e.kind !== 'streak'))}
${sightPart(r.next)}
<h3 class="gl">Streak</h3>
${heroPart(r)}
${stripPart(r.strip)}
<p class="small muted u-m8-0-0">${STREAK_RULE}</p>
${r.nextStreak.now > 0 ? html`<div class="gp u-mt10">${sightRow(r.nextStreak)}</div>` : nothing}
${medals(r.earned.filter(e => e.kind === 'streak'))}
${titlePart(r.title)}
<h3 class="gl">So Far</h3>
<div>${kv('PRs', r.prs ? String(r.prs) : 'None yet', 'goDash', { sec: 'records' })}${kv('Goals reached', r.goals.set ? (r.goals.reached ? String(r.goals.reached) : 'None yet') : 'None set', 'goDash', { sec: 'toward' })}${kv(
    'Longest streak',
    r.streak.best ? count(r.streak.best, 'week') : 'None yet',
    'goDash',
    { sec: 'consistency' }
  )}</div>`;
}
/** Medals in rows, or nothing with none. */
const medals = (xs: readonly Earned[]): Part => (xs.length ? html`<div class="bdg">${xs.map(medal)}</div>` : nothing);
