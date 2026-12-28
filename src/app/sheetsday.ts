/* The sheets of a day: a date tapped on the week bar, This Week or the calendar, with what was done on it or what is
   due; Change, every other way to train today; Pick for Me, the routine's days ranked for today; and a past workout
   logged for its date. */

import { html, nothing } from 'lit-html';
import { live } from 'lit-html/directives/live.js';
import type { TemplateResult } from 'lit-html';
import type { Day, Session } from './types';
import type { DayState } from './due';
import { PR_ICON } from './icons';
import { addDays, count, dayOfWeek, today, upFirst, WEEK_DAYS } from './util';
import { fmtDate, fmtDayDate, sessTm, WEEKDAYS, workoutName, easyTag } from './format';
import { dayParts, dayWorkout, daySets, nextTrainIdx } from './routines';
import {
  activeRoutine,
  cycleState,
  dayMinutes,
  dayStates,
  dayWhy,
  dueThen,
  itemName,
  IDX,
  rankDays,
  shownEx,
  weekStart
} from './live';
import { daySaid, sessionsOn, setsDone } from './display';
import { cardsOf } from './session';
import { SHORT_CHOICES } from './sheetspicker';
import { liftRows } from './todaycard';
import { group, markup, minPart, navRow, tipButton } from './view';
import type { Part } from './view';
import { closeX } from './sheetsmisc';
import { isDone } from './setkinds';

/** A sheet of rows: its title, what follows it, and its body. */
const sheet = (id: string, title: string, body: Part): TemplateResult =>
  html`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby=${id}><div class="sheet-h"><h3 id=${id}>${title}</h3>${closeX()}</div>${body}</div>`;

/* ---------- a date ---------- */

/** A workout done, on its day's sheet: its lifts with their sets, the PRs marked, and the way to it in History. */
function donePart(s: Session): TemplateResult {
  const big = new Set(
    IDX()
      .prs.filter(p => p.big && p.sid === s.id)
      .map(p => p.exId)
  );
  const sets = s.ex.reduce((n, b) => n + b.sets.filter(isDone).length, 0);
  return html`<p class="small muted dayh"><b>${workoutName(s)}</b>${easyTag(s) ? html` <span class="tag">${easyTag(s)}</span>` : nothing} · ${[sessTm(s), count(sets, 'set'), s.durMin ? `${s.durMin} min` : ''].filter(Boolean).join(' · ')}</p>
${group(
  cardsOf(s.ex).map(([b, ...more]) =>
    navRow(itemName(b), 'liftOpen', {
      sub: setsDone(
        shownEx(b),
        [b, ...more].flatMap(x => x.sets)
      ),
      value: big.has(b.exId) ? html`<span class="prb" role="img" aria-label="PR">${markup(PR_ICON)}</span>` : undefined,
      data: { ex: b.exId }
    })
  )
)}
<div class="row"><button type="button" class="btn sm" data-act="wkOpen" data-id=${s.id}>Open in History</button></div>`;
}
/** A workout due, on its day's sheet: its lifts as they would be asked now, and the ways to do it today, change it or let it go. */
function duePart(x: DayState['due'][number], s: DayState): Part {
  const R = activeRoutine(),
    d0 = R.days[x.di];
  if (!d0) return nothing;
  const day = R.schedule === 'weekly' ? dayWorkout(d0, x.part) : d0,
    part = x.part === 2 ? '2' : nothing;
  return html`<p class="small muted dayh"><b>${day.name}</b> · ${count(day.items.length, 'exercise')} · ${count(daySets(day), 'set')} · ${minPart(dayMinutes(day, false))}</p>
${group(liftRows(day))}
<div class="row"><button type="button" class="btn sm primary" data-act="altGo" data-go="startSession" data-day=${x.di} data-part=${part}>${s.at === 'today' ? 'Start Workout' : 'Do It Today'}</button><button type="button" class="btn sm" data-act="planDay" data-day=${x.di}>Edit in Plan</button>${R.schedule === 'weekly' ? html`<button type="button" class="btn sm" data-act="skipIt" data-day=${x.di} data-part=${part} data-date=${s.d}>Skip It</button>` : nothing}</div>`;
}
/** A date, from the week bar, This Week or the calendar: what was done on it, and what is due on it. */
export function daySheet(m: { date: string }): TemplateResult {
  const [s] = dayStates(m.date, m.date);
  const body = [...s.done.map(donePart), ...s.due.map(x => duePart(x, s))];
  return sheet(
    'dayH',
    s.at === 'today' ? 'Today' : fmtDayDate(m.date),
    body.length
      ? body
      : html`<p class="small muted">${daySaid(s) || 'Nothing planned'}</p><div class="row"><button type="button" class="btn sm" data-act="planDay">Open Plan</button></div>`
  );
}

/* ---------- Change ---------- */

/** When a workout of the routine was done or is due, in a few words: "done Monday", "planned Friday", "next". */
function whenSaid(di: number, part: 1 | 2): string {
  const R = activeRoutine(),
    cur = weekStart(today());
  if (R.schedule === 'weekly') {
    const x = dayStates(cur, addDays(cur, WEEK_DAYS - 1))
      .flatMap(s => s.own)
      .find(o => o.di === di && o.part === part);
    if (x?.is === 'done') return x.on ? `done ${WEEKDAYS[dayOfWeek(x.on)]}` : 'done';
    if (x?.is === 'waits') return 'still to do';
    return x?.is === 'ahead' ? `planned ${WEEKDAYS[di]}` : (x?.is ?? '');
  }
  const cs = cycleState(R);
  if (di === cs.next) return 'next';
  return di === cs.last && cs.lastDate ? `${cs.skipped ? 'skipped' : 'done'} ${fmtDate(cs.lastDate)}` : '';
}
/** Change, on Today's card: every other way to train today, the routine's other workouts, and letting this one go. */
export function changeSheet(m: {
  di?: number | undefined;
  free?: boolean | undefined;
  part?: 2 | undefined;
}): TemplateResult {
  const R = activeRoutine(),
    weekly = R.schedule === 'weekly',
    all = R.days.flatMap((d, i) =>
      (weekly ? dayParts(d) : [1 as const]).map(part => ({ i, part, day: weekly ? dayWorkout(d, part) : d }))
    );
  const at = all.filter(x => x.i === (m.di ?? 0)),
    here = at.find(x => x.part === (m.part ?? 1)) ?? at[0],
    ready = !!here && !here.day.rest && here.day.items.length > 0;
  const go = (act: string, name: string, sub: string, x?: { i: number; part: 1 | 2 }): TemplateResult =>
    navRow(name, 'altGo', { sub, data: { go: act, day: x?.i, part: x?.part === 2 ? 2 : undefined } });
  const ways = [
    m.free && ready
      ? go('startSession', here.day.name, `${count(here.day.items.length, 'exercise')} from your plan`, here)
      : nothing,
    !m.free && ready
      ? go(
          'startShort',
          'Short on Time',
          `${SHORT_CHOICES[0]} to ${SHORT_CHOICES[SHORT_CHOICES.length - 1]} minutes. The main lifts stay`,
          here
        )
      : nothing,
    !m.free && ready ? go('eqOpen', 'Limited Equipment', 'Swaps what your gym lacks', here) : nothing,
    go('pickToday', 'Pick for Me', 'Which day fits best today, and why'),
    m.free ? nothing : go('startFree', 'Freestyle', 'Your plan stays where it is'),
    go('cardioNew', 'Log Cardio', 'Cardio or mobility on its own')
  ];
  const others = all.filter(x => !x.day.rest && x.day.items.length && !(x === here && !m.free));
  const skip = !m.free && ready ? here : null;
  return sheet(
    'chgH',
    'Change Today',
    html`${group(ways)}${
      others.length
        ? group(
            others.map(x =>
              navRow(x.day.name, 'dayPick', {
                sub: [count(x.day.items.length, 'exercise'), whenSaid(x.i, x.part)].filter(Boolean).join(' · '),
                data: { i: x.i, part: x.part === 2 ? 2 : undefined }
              })
            ),
            'Another Day'
          )
        : nothing
    }${
      skip
        ? group(
            go(
              'skipIt',
              `Skip ${skip.day.name}`,
              weekly
                ? "It won't count as missed"
                : `${R.days[nextTrainIdx(R, skip.i)]?.name ?? 'The next one'} is ready instead`,
              skip
            ),
            'Not Today'
          )
        : nothing
    }`
  );
}

/* ---------- Pick for Me ---------- */

/** The days of the routine Pick for Me shows, best first. */
const DAY_PICKS = 3;
/** How rested a day's main muscles are, from 0 to 1 (rankDays' ready): under 0.5 a rest day is the better call, and under 0.85 a lighter start is offered. Conventions (docs/EVIDENCE.md). */
const READY = { rest: 0.5, lighter: 0.85 } as const;

/** A workout of the plan in a list: a tap puts it on Today to look at first, and Start begins it. */
function startRow(name: Part, sub: string, x: { i: number; part: 1 | 2; day: Day }, lead: boolean): TemplateResult {
  const part = x.part === 2 ? '2' : nothing;
  return html`<div class="nav lb"><button type="button" class="a" data-act="dayPick" data-i=${x.i} data-part=${part}><b>${name}</b><span>${sub}</span></button><button type="button" class=${lead ? 'btn sm primary' : 'btn sm'} data-act="altGo" data-go="startSession" data-day=${x.i} data-part=${part} aria-label=${`Start ${x.day.name}`}>Start</button></div>`;
}
/** Pick for Me before a workout: the routine's days that fit today best, each with why. */
export function pickTodaySheet(): TemplateResult {
  const rk = rankDays(),
    top = rk.rows.slice(0, DAY_PICKS),
    best = top[0];
  if (!best)
    return sheet(
      'ptH',
      'Pick for Me',
      html`<p class="small">Your routine has no exercises yet.</p>${group(navRow('Freestyle', 'altGo', { sub: 'Add exercises as you go', data: { go: 'startFree' } }))}`
    );
  return sheet(
    'ptH',
    'Pick for Me',
    html`${best.ready < READY.rest ? html`<p class="callout yellow u-m0">Every day left works muscles trained in the last day or two. Resting is fine. To train anyway, the first is the most rested.</p>` : nothing}${group(
      top.map((x, k) =>
        startRow(
          k ? x.day.name : html`${x.day.name} <i class="fit">Best Fit</i>`,
          [x.plan ? '' : upFirst(whenSaid(x.i, x.part)), ...dayWhy(x)].filter(Boolean).join('. '),
          x,
          !k
        )
      )
    )}${
      !rk.deload && best.ready < READY.lighter
        ? html`<div class="row"><button type="button" class="btn sm" data-act="altGo" data-go="startSession" data-day=${best.i} data-part=${best.part === 2 ? '2' : nothing} data-light="1">Start ${best.day.name} Lighter</button></div>`
        : nothing
    }<p class="small muted hastip u-m10-0-0" data-tip=${`Ranked by each muscle's last 7 days against your targets, how lately it was trained hard, your injuries, and what your plan has next. The days a muscle needs are a rule of thumb: how you feel wins.${activeRoutine().schedule === 'weekly' ? '' : ' Your routine goes on from the day you do.'}`}>How This Is Ranked</p>`
  );
}

/* ---------- a past workout ----------
   The phone was left at home, so the sets are on paper or in memory. The
   date comes first and everything is read as of that day: which workout
   was due, last time's numbers and targets, and PRs. */
/** Log a past workout: its date, the workouts already on it, the routine's, the one due then first, or Freestyle; or that the day was a rest. */
export function pastSheet(m: { date: string; old?: true | undefined }): TemplateResult {
  const date = (label: string): TemplateResult =>
    html`<label class="field">${label}<input type="date" data-pbind="date" .value=${live(m.date)} max=${today()}></label>`;
  /* Add an old best (V 2026-11-03: "Why cant we add single old bests"): a date, then the lift, then its
     one set typed and Finish, so it is saved as any past workout is and every screen reads it alike: All-time bests
     shows it; as a lift's only history it is where the return after a break starts (V: "targets then start
     from them"); recent sessions lead once there are some, and it is a record like any set: a later set is a PR only when
     stronger (A PR, CLAUDE.md), whatever break came between. */
  if (m.old)
    return sheet(
      'pastH',
      'Add a Best from Before',
      html`${date('When You Lifted It')}
  <button class="btn fullw primary u-mt12" data-act="pastGo" data-day="free">Choose the Lift</button>
  <p class="small muted u-m10-0-0">Then type the weight and reps and tap <b>Complete Workout</b>. ${tipButton(
    "Saved as a one-set past workout on that date, and shown in **All-Time Bests**. If it's all you've logged for that lift, your next weight starts from it, lighter for the time since; recent workouts take over once you have them. A later set is a PR only when it's stronger.",
    'About bests from before'
  )}</p>`
    );
  const R = activeRoutine(),
    due = dueThen(R, m.date),
    on = sessionsOn(m.date).map(x => workoutName(x)),
    // On a fixed-weekday routine, each of a day's workouts, not one button for both.
    weekly = R.schedule === 'weekly';
  const days = R.days
    .flatMap((d0, i) =>
      (weekly ? dayParts(d0) : [1 as const]).map(part => ({ d: weekly ? dayWorkout(d0, part) : d0, i, part }))
    )
    .filter(x => !x.d.rest && x.d.items.length > 0)
    .sort((a, b) => +(b.i === due) - +(a.i === due));
  return sheet(
    'pastH',
    'Log a Past Workout',
    html`${date('Date')}${on.length ? html`<p class="small muted u-m6-0-0">Already logged that day: ${on.join(', ')}.</p>` : nothing}
<div class="u-mt12">${group([
      ...days.map(({ d, i, part }) =>
        navRow(d.name, 'pastGo', {
          sub: `${count(d.items.length, 'exercise')}${i === due ? ' · due that day' : ''}`,
          data: { day: i, part: part === 2 ? 2 : undefined }
        })
      ),
      navRow('Freestyle', 'pastGo', { sub: 'Any exercises', data: { day: 'free' } })
    ])}</div>
<div class="row spread">${on.length ? nothing : html`<button type="button" class="btn sm" data-act="restedOn">I Rested</button>`}<span class="small muted">No timer. Type each set. ${tipButton('A set counts as done once its reps are typed. Last time, targets, and PRs are read as of that date.', 'About quick entry')}</span></div>`
  );
}
