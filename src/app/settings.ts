/* Settings: a search, the account, and seven pages, each a list of rows changed where they stand (V, 2026-12-27: a calm
   first view, everything a tap away). What a page holds is one list (PAGES), which its screen and the search both read,
   so a setting on a page is found by its name, or by the name it had before, and opens with its row in view. The rows
   are drawn by setrows.ts; "You" is settraining.ts, "Your Gym" setgym.ts, and "Your Data", "Help" and "More" setdata.ts. */

import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import { live } from 'lit-html/directives/live.js';
import { act } from './act';
import { PREVIEW_NAME, VERSION_LINE } from './config';
import { effName, halfLbl, rirOff } from './effort';
import { HARD_RIR } from './formulas';
import { MENU_ICON } from './icons';
import {
  ACCENT0,
  ACCENTS,
  DEFAULT_HIDDEN,
  HIDEABLE,
  HIDE_TABS,
  STYLES,
  defaultOrder,
  layoutOf,
  relayout,
  styleNow
} from './layout';
import { calStats, pushes } from './live';
import { openPage, rerenderKeepScroll } from './page';
import { photoUrl } from './photo';
import { AUTH } from './providers';
import { dataLists, helpLists, moreLists, savedNow } from './setdata';
import { GYM_HOW, gymLists } from './setgym';
import { CAL_MIN, CAL_WEEKS } from './setread';
import { setChoice, setRow, setSwitch, setTo } from './setrows';
import type { SetList, SetRow } from './setrows';
import { TARGETS_HOW, targetLists, youLists } from './settraining';
import { ENV } from './storage';
import { foldsForget } from './folds';
import { SET_KEYS, acct, state, ui } from './store';
import type { Page, SetKey } from './store';
import { say } from './toast';
import { andList, r1 } from './util';
import {
  drawScreen,
  group,
  howLine,
  markup,
  navRow,
  pageTitle,
  putAway,
  rowHead,
  searchBox,
  slotted,
  tabFoot,
  tap
} from './view';
import type { Field, Part } from './view';

/* ---------- "Workout" ---------- */

/** What the lifter's calibration sets say, in one line. */
function calibrationSaid(): string {
  const c = calStats(),
    // A median miss exists once there is a recent set, the only case it is read in.
    raw = c.raw ?? 0;
  if (!c.n) return "None yet. Start one from a machine or cable exercise's ⋯";
  if (!c.recent) return `${c.n}, none in the last ${CAL_WEEKS} weeks`;
  const miss = `${c.recent} recent: ${raw > 0 ? '+' : ''}${r1(raw)} reps, ${raw > 0 ? 'more left than you call' : raw < 0 ? 'closer to failure than you call' : 'accurate'}. Correction ${c.bias > 0 ? '+' : ''}${c.bias}`;
  return state.settings.rirMode === 'cal' && c.recent < CAL_MIN ? `${miss}. Needs ${CAL_MIN} recent ones` : miss;
}
/** Reps in reserve: whether it is asked, how it is rated, and what the calibration sets say. */
function effortRows(): SetList['rows'] {
  const of = (r: SetRow): SetRow => ({ ...r, sec: 'rir' });
  return [
    of(
      setChoice(
        'rirMode',
        'Reps in Reserve',
        [
          ['off', 'Off'],
          ['on', 'On'],
          ['cal', 'Calibrated']
        ],
        {
          sub: `RIR: reps you had left. A set counts at ${HARD_RIR} or less`,
          tip: "Off: no RIR, and every working set counts. On: rate the sets you want. Sets you don't rate still count. Calibrated: corrects RIR you call at 4 or less by how far off your calibration sets were, up to 2 reps. Compounds and isolation lifts each need 2 of those first. Your log never changes.",
          was: 'effort (rir) rpe'
        }
      )
    ),
    ...(rirOff()
      ? []
      : [
          of(
            setChoice(
              'rirScale',
              'Enter Effort As',
              [
                ['whole', 'RIR'],
                ['half', 'RIR, Halves'],
                ['rpe', 'RPE']
              ],
              {
                sub: 'RPE 8 is RIR 2',
                tip: 'RPE 8 is RIR 2, and RPE 8.5 is RIR 1.5. Switch any time: your logged sets stay the same.'
              }
            )
          ),
          of(
            setSwitch('rirAsk', 'Ask After Each Set', {
              sub: `Off: tap a set's ${effName()} box to rate it`,
              was: 'open the rir picker after each set'
            })
          ),
          of(
            setSwitch('rirHalf', `Count ${halfLbl()} as Half a Set`, {
              tip: `Off: sets past RIR ${HARD_RIR} don't count toward your weekly sets. On: they count as half, because easy sets still do something. Half is a rule of thumb. This changes weekly sets, targets, and the plan, not estimates, PRs, or recovery.`
            })
          ),
          of(
            setRow(
              'calibration',
              'Calibration Sets',
              html`<div class="nav">${rowHead('Calibration Sets', { sub: calibrationSaid() })}</div>`
            )
          )
        ])
  ];
}
/** "Workout": the rest timer, what a tick does, effort, and what is shown. */
function workoutLists(): SetList[] {
  const off = state.settings.timerMode === 'off',
    mine = state.settings.fillFrom === 'mine';
  return [
    {
      title: 'Rest',
      rows: [
        setChoice('timerMode', 'Rest Timer', [
          ['auto', 'After Each Set'],
          ['manual', 'By Hand'],
          ['off', 'Off']
        ]),
        setSwitch('timerSound', 'Sound and Vibration', { sub: 'When rest ends', off, was: 'beep vibrate buzz alarm' }),
        setSwitch('timerCompact', 'Compact Timer', { sub: 'Small, in the corner', off }),
        setSwitch('wakeLock', 'Keep the Screen On', {
          sub: 'During a workout',
          tip: "A locked phone can't sound the rest alert until you unlock it. Keeping the screen on fixes that, but uses more battery.",
          was: 'keep the screen awake during a workout'
        })
      ]
    },
    {
      title: 'Sets',
      rows: [
        setSwitch('autoDone', 'Auto-Mark Sets', {
          sub: 'Checks it off when you leave the reps box',
          tip: 'Typos get saved too, so check the set. Tapping the checkmark right after just confirms it. Tap it again to undo.',
          was: 'auto-mark a set done after its reps'
        }),
        setSwitch('autoAdj', 'Adjust the Next Sets', {
          sub: 'From the set you just did',
          tip: `If a set goes much easier or harder than planned, that exercise's other sets move up or down, except weights you typed. You'll see why, and **Keep** puts them back. Up: ${rirOff() ? '' : '2 or more extra reps in reserve, or '}2 or more reps past the range. Down: 2 or more under it. Losing a rep or two each set is normal. Needs **Push Me to Progress** on.`,
          off: !pushes() || mine
        }),
        setChoice(
          'fillFrom',
          'Mark All Done Fills In',
          [
            ['asked', 'Suggested'],
            ['mine', 'My Last Set']
          ],
          {
            tip: "What gets logged when you check off a set without typing, or tap **Mark All Done**. Suggested: the app's target. My Last Set: what you did in the set before."
          }
        )
      ]
    },
    { title: 'Effort', rows: effortRows() },
    {
      title: 'Showing',
      rows: [
        setChoice(
          'todayStart',
          'Today Starts With',
          [
            ['plan', "My Plan's Day"],
            ['free', 'Freestyle']
          ],
          {
            tip: "Freestyle: **Today** opens on an empty workout and you add exercises as you go. Your plan's day is a tap away, and each exercise still gets a suggested weight.",
            was: 'freestyle'
          }
        ),
        setSwitch('askedShow', 'Show Targets in History', {
          sub: 'Under what you did',
          tip: 'Every set you check off keeps the target it had. Turn this on to see it in **History**.',
          was: 'in history, show what the app asked for each set'
        })
      ]
    }
  ];
}

/* ---------- "Look" ---------- */

/** The accent, each color by its name; a style other than Standard brings its own. */
const accentPart = (): TemplateResult =>
  html`<div class="stk">${rowHead('Accent Color', {})}<div class="chips u-mt8" role="group" aria-label="Accent color">${ACCENTS.map(
    ([k, l]) => {
      const on = (state.settings.accent || ACCENT0) === k;
      return html`<button type="button" class=${on ? 'chip acc on' : 'chip acc'} aria-pressed=${String(on)} ${tap('setTo', { s: 'accent', v: k })}><i class=${`sw sw-${k}`} aria-hidden="true"></i>${l}</button>`;
    }
  )}</div></div>`;
/** "Look": the theme, the style, the accent, and what each tab shows. */
function lookLists(): SetList[] {
  const h = layoutOf(state.settings).hidden,
    usual = DEFAULT_HIDDEN.length === h.length && DEFAULT_HIDDEN.every(k => h.includes(k));
  return [
    {
      rows: [
        setChoice(
          'theme',
          'Theme',
          [
            ['system', 'Match Phone'],
            ['dark', 'Dark'],
            ['light', 'Light']
          ],
          { was: 'appearance mode night' }
        ),
        setChoice('style', 'Style', [['', 'Standard'], ...STYLES]),
        styleNow(state.settings) ? null : setRow('accent', 'Accent Color', accentPart(), 'accent colour')
      ]
    },
    {
      title: 'Sections',
      rows: HIDE_TABS.map(([t, l]) => {
        const all = HIDEABLE.filter(x => x[0] === t),
          on = all.filter(([, k]) => !h.includes(`${t}:${k}`)).length;
        return setRow(
          `sections-${t}`,
          l,
          navRow(l, 'secEdit', {
            value: on === all.length ? 'All shown' : `${on} of ${all.length} shown`,
            data: { v: t }
          }),
          'layout sections show hide reorder'
        );
      }),
      after: html`<div class="row"><button type="button" class=${usual ? 'btn sm noted' : 'btn sm'} data-act="layoutDefault" aria-pressed=${String(usual)} data-tip=${`How the app starts out: ${andList(HIDEABLE.filter(([t, k]) => DEFAULT_HIDDEN.includes(`${t}:${k}`)).map(x => `**${x[2]}**`))} hidden on **Today**, each tab in its first order with its sections folded`}>Default Layout</button><button type="button" class="btn sm" data-act="layoutAll" ?disabled=${!h.length}>Show Everything</button><button type="button" class="btn sm" data-act="layoutReset">Reset Order</button></div>`
    }
  ];
}

/* ---------- the pages ---------- */

/** One page of Settings: its name, what it holds in a line, its lists, and its explanation where it has one. */
interface Sheaf {
  name: string;
  sub: string;
  lists: () => SetList[];
  how?: string;
  /** Opened from another page's row, so it has none of its own on the tab. */
  inner?: true;
}
const PAGES: Readonly<Record<SetKey, Sheaf>> = {
  you: { name: 'You', sub: 'Goal, days a week, priority muscles, bodyweight', lists: youLists },
  gym: { name: 'Your Gym', sub: 'lb or kg, bar, plates, dumbbells, stacks', lists: gymLists, how: GYM_HOW },
  workout: { name: 'Workout', sub: 'Rest timer, sets, reps in reserve', lists: workoutLists },
  look: { name: 'Look', sub: 'Dark or light, style, color, sections', lists: lookLists },
  data: { name: 'Your Data', sub: 'Account, backup, import, spreadsheet', lists: dataLists },
  help: { name: 'Help', sub: 'Guide, demo, report a problem', lists: helpLists },
  more: { name: 'More', sub: 'Version, privacy, erase', lists: moreLists },
  targets: { name: 'Weekly Set Targets', sub: '', lists: targetLists, how: TARGETS_HOW, inner: true }
};

/** Whether a row is put away with its section (Edit Sections), unless it is the one opened. */
const away = (r: SetRow, at?: string): boolean => !!r.sec && r.id !== at && putAway('settings', r.sec);

/** One page: its lists, the row it was opened at marked. */
export function settingsPage(p: Extract<Page, { k: 'set' }>): TemplateResult {
  const P = PAGES[p.g];
  return html`<button type="button" class="bk" data-act="pageUp">Back</button>
${pageTitle('', P.name, nothing)}<div id="setPage" data-g=${p.g}>${P.lists().map(l => {
    const rows = l.rows.flatMap(r => (r && !away(r, p.at) ? [r] : []));
    return html`${l.before ?? nothing}${
      rows.length
        ? group(
            rows.map(r => html`<div class=${r.id === p.at ? 'set here' : 'set'} id=${`set-${r.id}`}>${r.draw}</div>`),
            l.title
          )
        : nothing
    }${l.after ?? nothing}`;
  })}</div>${P.how ? howLine(p.g, P.how) : nothing}`;
}

/** Every row a search finds: each word of it in the row's name, its name before, or its page's. */
function found(q: string): { g: SetKey; row: SetRow }[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return SET_KEYS.flatMap(g =>
    PAGES[g].lists().flatMap(l =>
      l.rows.flatMap(row => {
        if (!row) return [];
        const said = `${row.name} ${row.was} ${l.title ?? ''} ${PAGES[g].name}`.toLowerCase();
        return words.every(w => said.includes(w)) ? [{ g, row }] : [];
      })
    )
  );
}

/** The account's row: its photo, where the log is saved, and the way to the account. */
function accountRow(): TemplateResult {
  const now = savedNow(),
    u = photoUrl(),
    face = html`<span class="avi" aria-hidden="true">${u ? html`<img src=${u} alt="">` : markup(MENU_ICON)}</span>`;
  // Signed out, the row is the way to an account.
  const go = AUTH() && !acct.user ? tap('acctOpen', { mode: 'signup' }) : tap('setOpen', { g: 'data' });
  return html`<button type="button" class="nav" id="syncInfo" ${go}>${face}${rowHead(now.name, { sub: now.sub })}<i class="go"></i></button>`;
}

/** What is put away inside a page comes back from "Edit Sections", not from the foot of the tab, where it wouldn't show. */
const INSIDE: Readonly<Record<string, () => boolean>> = {
  'settings:rir': () => false,
  'settings:bands': () => false
};
/** The tab: the search, the account and the seven pages, in the lifter's order; or, while something is typed, what it finds. */
export function viewSettings(): TemplateResult {
  const q = ui.setQ.trim(),
    hits = q ? found(q) : [];
  const list: Part = !q
    ? html`${group(accountRow())}${group(
        slotted(
          'settings',
          SET_KEYS.filter(k => !PAGES[k].inner).map(
            k => [k, navRow(PAGES[k].name, 'setOpen', { sub: PAGES[k].sub, data: { g: k } })] as const
          )
        )
      )}${tabFoot('settings', INSIDE)}`
    : hits.length
      ? group(hits.map(x => navRow(x.row.name, 'setOpen', { sub: PAGES[x.g].name, data: { g: x.g, at: x.row.id } })))
      : html`<p class="muted" id="setNone">No setting by that name.</p>`;
  return html`${pageTitle(ENV === 'preview' ? `${PREVIEW_NAME} ${VERSION_LINE}` : '', 'Settings', nothing)}${searchBox(
    html`<input type="search" placeholder="Search settings" aria-label="Search settings" data-setq .value=${live(ui.setQ)} enterkeyhint="search" autocomplete="off">`
  )}<div id="setTab">${list}</div>`;
}
/** The search typed in: what it finds. */
export function setSearch(t: Field): void {
  ui.setQ = t.value;
  rerenderKeepScroll();
}

/** Draws Settings again in place where the account's line is on screen (fx.syncLine, from the sync), so a sheet open over it and a field being typed in are left as they are. */
export function settingsSyncLine(): void {
  const v = document.getElementById('view'),
    p = ui.pages[ui.pages.length - 1];
  if (!v || !document.getElementById('syncInfo')) return;
  if (p?.k === 'set') drawScreen(v, settingsPage(p));
  else if (!p && ui.tab === 'settings') drawScreen(v, viewSettings());
}

/** Opens a page of Settings over the screen shown, with one of its rows in view. */
export function openSettings(g: SetKey, at?: string): void {
  openPage({ k: 'set', tab: ui.tab, g, ...(at ? { at } : {}) });
  if (at) document.getElementById(`set-${at}`)?.scrollIntoView({ block: 'center' });
}

/** The taps of the tab and of the pages it draws itself. */
export const SETTINGS_ACTS: Readonly<Record<string, (t: { dataset: DOMStringMap }) => void>> = {
  setOpen(t) {
    const g = SET_KEYS.find(k => k === t.dataset.g);
    if (g) openSettings(g, t.dataset.at);
  },
  setTo(t) {
    setTo(t.dataset.s ?? '', t.dataset.v ?? '');
  },
  layoutDefault() {
    act(
      () => {
        relayout(state.settings, l => {
          l.hidden = DEFAULT_HIDDEN.slice();
          l.order = defaultOrder();
        });
      },
      { core: true, undo: true }
    );
    foldsForget();
    rerenderKeepScroll();
    say('layoutDefault');
  },
  layoutAll() {
    act(
      () => {
        relayout(state.settings, l => {
          l.hidden = [];
        });
      },
      { core: true, undo: true }
    );
    rerenderKeepScroll();
    say('sectionsShown');
  },
  layoutReset() {
    act(
      () => {
        relayout(state.settings, l => {
          l.order = defaultOrder();
        });
      },
      { core: true, undo: true }
    );
    rerenderKeepScroll();
    say('orderReset');
  }
};
