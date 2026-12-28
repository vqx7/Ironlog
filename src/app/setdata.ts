/* Settings, "Your Data", "Help" and "More": where the log is kept and how to take it out and bring it back, the guide and
   reports, and the version with what a report needs. The account's own steps are account.ts's, a file's saving and the
   sheets actsapp.ts's, an import importflow.ts's. */

import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import { act, trashShown, undoNext } from './act';
import { APP_NAME, APP_VERSION, COPYRIGHT, DISPLAY_VERSION } from './config';
import { stripDemo } from './chunks';
import { canInstallHere, coarse, installKind, isStandalone } from './env';
import { fmtDate, stampShort } from './format';
import { DEMO_WEEKS } from './importing';
import { unreadForget } from './logstore';
import { normalize } from './normalize';
import { confirmBox, render, rerenderKeepScroll, setSaveState } from './page';
import { parkSettle } from './park';
import { photoForget, photoRemove } from './photo';
import { picsClear } from './pics';
import { AUTH, FB, noSignalSaid } from './providers';
import { rec, TRASH_DAYS } from './records';
import { rowsDiag } from './rows';
import { oldCopyErased } from './rowsync';
import { setRow } from './setrows';
import type { SetList, SetRow } from './setrows';
import {
  ENV,
  GRAYTIP_KEY,
  RIRBLANK_KEY,
  RIRTIP_KEY,
  UNDO_DAYS,
  asideClear,
  asideList,
  backupDue,
  demoRestore,
  device,
  log,
  logBuf,
  logClear,
  logNearFull,
  prefDel,
  prefGet,
  undoStack,
  unreadableRaw
} from './storage';
import { acct, cloud, setState, showTab, state } from './store';
import { cloudStop, cloudSync, cq, photoSyncSoon, setCloud } from './sync';
import { timings } from './timing';
import type { TimedPart } from './timing';
import { say } from './toast';
import { DAY_MIN, HOUR_MIN, MINUTE_S, SECOND_MS, count, iso } from './util';
import { navRow, rowHead } from './view';
import type { Part } from './view';

/** The newest errors Diagnostics lists. */
const LOG_SHOWN = 5;
/** The account's state in the version line's words (Settings > More), a lifter's words, not the sync's states. */
const ACCOUNT_WORD: Readonly<Record<typeof cloud.status, string>> = {
  local: 'off',
  connecting: 'connecting',
  saving: 'saving',
  synced: 'saved',
  offline: 'not reached'
};
/** What the suggestions are and are not, in full: the tip on Your data's line, and the first page's. */
export const SAFETY_TXT = `${APP_NAME} works out suggested loads and reps from your own log with published formulas and the rules of thumb in the **Guide**. They are estimates, not medical, physical therapy, or coaching advice, and they can be wrong. Use good technique, and safety bars or a spotter on heavy lifts. Stop on pain. Check with a doctor before starting or changing training, especially with an injury, a health condition, or a pregnancy. You train at your own risk.`;

/* What the suggestions are (V: a subtle notice) and where the log goes are a row each, the whole of it behind the i
   (V, 2026-11-03: two notes of three lines each read as fine print). */
/** A note as a row: its name, its short words, and the full text behind its i. */
const noteLine = (id: string, name: string, words: string, full: string, more: string): SetRow =>
  setRow(id, name, html`<div class="nav" id=${id}>${rowHead(name, { sub: words, tip: `${full} ${more}` })}</div>`);

/** What the suggestions are, said once where people look. */
function safetyLine(): SetRow {
  return noteLine(
    'safety',
    'Suggestions',
    'Estimates, not medical or coaching advice',
    'Estimates from your log, not medical or coaching advice. Train within your limits and stop on pain.',
    SAFETY_TXT
  );
}

/** Where the data lives and what leaves the device, plainly. */
function privacyLine(): SetRow {
  // The preview's accounts are in the project the app's own checks run on, so the app's promises are not made there.
  if (ENV === 'preview')
    return noteLine(
      'privacy',
      'Privacy',
      'A test version, on a test server',
      `No ads, no tracking. With an account here, your log is also kept on a test server that ${APP_NAME}'s own checks use, with no backups. The app owner can see it. Nothing here reaches your ${APP_NAME} account.`,
      `Never type your ${APP_NAME} password here. To delete an account made here, ask the app owner.`
    );
  if (AUTH() && acct.user)
    return noteLine(
      'privacy',
      'Privacy',
      `Your log is saved to your ${APP_NAME} account`,
      `No ads, no tracking. Your log is saved to your ${APP_NAME} account. Only you and the app's owner can see it. Reports you send and app errors go to the app owner.`,
      "It is stored in a Supabase database. Database rules let each account read and write only its own data. The person who runs that database, the app owner, can see stored data and your email address, as with any app without end-to-end encryption. Backups of the database are encrypted and kept for 30 days at most. Your email signs you in and gets the answer to a problem you report; nothing is shared or sold. A new password is checked against known breaches with only the first 5 characters of its hash; the password never leaves the phone. Backup files go only where you save them. An app error sends its version, the screen, the error's own words and the browser, never your log; errors are deleted after 90 days."
    );
  if (AUTH())
    return noteLine(
      'privacy',
      'Privacy',
      'Nothing is sent without an account',
      'No ads, no tracking, and nothing sent without an account. Reports you send go to the app owner.',
      "Opening or updating the app downloads it from GitHub Pages, which, like any website host, sees your IP address; after that it works offline. With an account, your log and email are stored in a Supabase database, readable by your account and by the app owner, with encrypted backups kept for 30 days at most; the email signs you in and gets the answer to a problem you report. A new password is checked against known breaches with only the first 5 characters of its hash. Deleting the app or this site's data deletes the copy on this device, so keep a backup file or an account."
    );
  return noteLine(
    'privacy',
    'Privacy',
    'Your log stays on this device',
    'No account, no ads, no tracking. Your log stays on this device and is sent nowhere. Reports you send go to the app owner.',
    `${APP_NAME} has no server. Opening or updating the app downloads it from GitHub Pages, which, like any website host, sees your IP address; after that it works offline. Backup files go only where you save them. Deleting the app or this site's data deletes your log, so keep a backup file.`
  );
}

/* ---------- the account ---------- */

/** The change Undo would take back, as its message named it, a sentence on its own; nothing for one kept unnamed. */
function undoSaid(): string {
  const said = (undoNext() ?? '').replace(/\.$/, '');
  return said ? `${said}. ` : '';
}

/** When the account last took the log, in a word or two. */
function lastSaved(): string {
  if (!cloud.last) return 'not yet';
  const min = Math.round((Date.now() - cloud.last) / (MINUTE_S * SECOND_MS));
  return min < 1
    ? 'just now'
    : min < HOUR_MIN
      ? `${min} min ago`
      : min < DAY_MIN
        ? `${Math.round(min / HOUR_MIN)} h ago`
        : fmtDate(iso(new Date(cloud.last)));
}
/** Where the log is saved now: in a few words, and the line under them. */
export function savedNow(): { name: string; sub: Part } {
  const here = isStandalone() || coarse() ? 'phone' : 'device';
  if (!cloud.on)
    return acct.user
      ? { name: 'Not Saving to Your Account', sub: `Your log is safe on this ${here}` }
      : {
          name: `Saved on This ${here === 'phone' ? 'Phone' : 'Device'} Only`,
          sub: AUTH() ? 'An account backs it up' : 'Your account is off in this view'
        };
  /* Offline with a reason is the account refusing, full, too small for a document or asking for a newer build: the phone
     is online and waiting will not help, so it is not said as waiting. */
  if (cloud.status === 'offline')
    return cloud.err
      ? { name: 'Not Saving', sub: html`<b class="u-cred">${cloud.err}</b>` }
      : { name: 'Waiting to Save', sub: `Saved on this ${here}. Your account gets it once back online` };
  return cloud.status === 'synced'
    ? { name: 'Saved to Your Account', sub: lastSaved() }
    : { name: 'Saving to Your Account', sub: `Last saved ${lastSaved()}` };
}
/** The account: who is signed in and how its saving stands, or what an account adds and the way to one. */
function accountRows(): SetList['rows'] {
  const A = AUTH(),
    u = rec(acct.user),
    now = savedNow();
  const state = (go: Part): SetRow =>
    setRow(
      'account',
      'Account',
      html`<div class="nav" id="syncInfo">${rowHead(now.name, {
        sub: now.sub,
        tip: cloud.on
          ? `A new phone or a cleared browser loses nothing: sign in and your log comes back. Deleted items wait in **Recently Deleted** for ${TRASH_DAYS} days, and **Undo** covers the last ${UNDO_DAYS} days.`
          : isStandalone()
            ? 'Deleting the app from the home screen deletes the log on this phone. An account keeps it, or save a backup file below.'
            : "Clearing this browser's data deletes the log here. An account keeps it, or save a backup file below."
      })}${go}</div>`,
      'sign in sign out log in login password sync save now'
    );
  if (!u)
    return [
      state(nothing),
      A
        ? setRow(
            'signIn',
            'Sign In',
            html`<div class="pair set2"><button type="button" class="btn primary" data-act="acctOpen" data-mode="signup">Create Account</button><button type="button" class="btn" data-act="acctOpen" data-mode="signin">Sign In</button></div>`,
            'create account sign up log in login password'
          )
        : null
    ];
  return [
    state(
      cloud.on
        ? html`<button type="button" class="btn sm" data-act="syncNow">Save Now</button>`
        : html`<button type="button" class="btn sm" data-act="acctRetry">Try Again</button>`
    ),
    setRow(
      'email',
      'Email',
      html`<div class="nav">${rowHead(typeof u.email === 'string' ? u.email : '', { sub: 'Signs you in, and gets the answer when you report a problem' })}<button type="button" class="btn sm" data-act="acctSignOut">Sign Out</button></div>`,
      'sign out signed in as'
    )
  ];
}
/** What needs the lifter's eye before anything else on the page: a test version, a log kept aside, a backup due, storage near full or refused, a save that could not be read. */
function dataNotes(): TemplateResult {
  const kept = asideList();
  return html`${
    ENV === 'preview'
      ? html`<div class="panel u-mb10" id="testVersion"><p class="small u-m0"><b>Test version.</b> It keeps a separate log. To try it on yours, tap <b>Back Up to a File</b> in ${APP_NAME}, then restore that file below.</p></div>`
      : nothing
  }${
    kept.length
      ? html`<p class="small u-mb10" id="asideLine"><strong>A log from another account is kept on this phone</strong>: ${kept
          .map(a => `${a.sessions} workout${a.sessions === 1 ? '' : 's'}`)
          .join(', ')}. It is used again when that account signs in here. Erase Everything removes it.</p>`
      : nothing
  }${
    backupDue()
      ? html`<p class="callout yellow u-mb10" id="backupDue"><b>Backup due.</b> ${state.settings.lastExport ? `Last backup file ${fmtDate(state.settings.lastExport)}.` : 'No backup file yet.'}${cloud.on ? ' Nothing has reached your account this week.' : ''}</p>`
      : nothing
  }${
    logNearFull()
      ? html`<p class="callout yellow u-mb10" id="logNearFull"><b>Your log is near this browser's storage limit.</b> ${cloud.on ? 'Your account keeps it. Back it up to a file too.' : 'Sign in or back it up to a file, so nothing is lost when it fills.'}</p>`
      : nothing
  }${
    device.ok
      ? nothing
      : html`<p class="small u-cred u-mb10">This browser blocks storage: nothing is kept after a reload unless you sign in.</p>`
  }${
    unreadableRaw()
      ? html`<div class="panel u-mb10" id="unreadPanel"><p class="small u-m0-0-6"><strong>A save on this device could not be read</strong> by this build, and was kept aside. Restore tries it again, which a later build may read; Show its text to copy it out.</p>
<div class="row"><button type="button" class="btn sm primary" data-act="unreadRestore">Restore It</button><button type="button" class="btn sm" data-act="unreadShow">Show Its Text</button><button type="button" class="btn sm" data-act="unreadForget">Forget It</button></div></div>`
      : nothing
  }`;
}
/** "Your Data": the account, a backup and the way back from one, and what moves in and out. */
export function dataLists(): SetList[] {
  const last = state.settings.lastExport,
    gone = trashShown().length;
  return [
    { before: dataNotes(), rows: accountRows() },
    {
      title: 'Backup',
      rows: [
        setRow(
          'export',
          'Back Up to a File',
          navRow('Back Up to a File', 'export', {
            sub: last ? `Everything, in one file. Last on ${fmtDate(last)}` : 'Everything, in one file'
          }),
          'export backup (.json)'
        ),
        setRow(
          'showBackup',
          'Show Backup as Text',
          navRow('Show Backup as Text', 'showBackup', { sub: 'To copy somewhere safe' })
        ),
        setRow(
          'importFile',
          'Restore from a File',
          html`<label class="nav">${rowHead('Restore from a File', { sub: 'Replaces everything here' })}<i class="go"></i><input type="file" accept=".json,application/json" id="importFile" class="vh"></label>`,
          'restore a backup file import backup'
        ),
        setRow(
          'pasteImport',
          'Restore from Text',
          navRow('Restore from Text', 'pasteImport', { sub: 'Paste a backup you copied' }),
          'paste backup text'
        )
      ]
    },
    {
      title: 'Move and Undo',
      rows: [
        setRow(
          'impOpen',
          'Import Workouts',
          navRow('Import Workouts', 'impOpen', { sub: 'Notes, a spreadsheet or another app' }),
          'notes spreadsheet csv another app hevy strong fitnotes'
        ),
        setRow(
          'exportCsv',
          'Save as a Spreadsheet',
          navRow('Save as a Spreadsheet', 'exportCsv', { sub: 'Every set, one row each. Not a backup' }),
          'export sets (.csv)'
        ),
        setRow(
          'trash',
          'Recently Deleted',
          navRow('Recently Deleted', 'trashOpen', { sub: `Kept ${TRASH_DAYS} days`, value: String(gone), off: !gone })
        ),
        setRow(
          'undo',
          'Undo the Last Change',
          navRow('Undo the Last Change', 'undo', {
            sub: undoStack.length ? `${undoSaid()}Kept ${UNDO_DAYS} days` : 'Nothing to undo',
            off: !undoStack.length
          })
        )
      ]
    },
    ...(acct.user && typeof AUTH()?.deleteAccount === 'function'
      ? [
          {
            rows: [
              setRow(
                'acctDelete',
                'Delete My Account',
                html`<button type="button" class="nav red" data-act="acctDelete">${rowHead('Delete My Account', {})}</button>`
              )
            ]
          }
        ]
      : [])
  ];
}

/* ---------- help ---------- */

/** The notes of the tips shown once on this phone. */
const TIPS_ONCE = [GRAYTIP_KEY, RIRTIP_KEY, RIRBLANK_KEY];
const tipsSeen = (): boolean => TIPS_ONCE.some(k => !!prefGet(k));

/** Demo data, to look around with: loaded beside the lifter's own log, and cleared from it. */
function demoRow(): ReturnType<typeof setRow> {
  return state.sessions.some(x => x.demo) || state.bodyweights.some(x => x.demo)
    ? setRow(
        'demo',
        'Clear Demo Data',
        navRow('Clear Demo Data', 'demoClear', { sub: 'Your own log stays' }),
        'load demo data'
      )
    : setRow(
        'demo',
        'Load Demo Data',
        navRow('Load Demo Data', 'demoLoad', { sub: `${DEMO_WEEKS} weeks of made-up workouts. Your own log stays` }),
        'sample data'
      );
}

/** "Help": the guide, demo data to look around with, the app on the home screen, and a word to the people who make it. */
export const helpLists = (): SetList[] => [
  {
    rows: [
      setRow(
        'guide',
        'Guide',
        navRow('Guide', 'guideOpen', { sub: 'How weights, reps, records, and trends are worked out' }),
        'help how it works'
      ),
      setRow(
        'words',
        'What the Words Mean',
        navRow('What the Words Mean', 'guideOpen', { sub: 'Target, deload, best estimate', data: { g: 'words' } }),
        'glossary'
      ),
      demoRow(),
      tipsSeen()
        ? setRow('tips', 'Show Tips Again', navRow('Show Tips Again', 'tipsAgain', { sub: 'The ones shown once' }))
        : null,
      canInstallHere()
        ? setRow(
            'install',
            'Put It on Your Home Screen',
            navRow('Put It on Your Home Screen', 'install', { sub: 'Full screen, with or without internet' }),
            /^ios/.test(installKind()) ? 'add to home screen' : 'install the app'
          )
        : null,
      setRow(
        'report',
        'Report a Problem',
        navRow('Report a Problem', 'fbOpen', { sub: 'Or ask a question, or send an idea', data: { cat: 'bug' } }),
        'tell us feedback contact bug question idea'
      ),
      acct.reader && FB() ? setRow('inbox', 'Reports Inbox', navRow('Reports Inbox', 'fbInbox')) : null
    ]
  }
];

/* ---------- more ---------- */

/** The names the timing line gives each part timed, in its order. */
const TIMED_SAID: readonly (readonly [TimedPart, string])[] = [
  ['start', 'start'],
  ['today', 'Today'],
  ['workout', 'workout'],
  ['stats', 'Stats'],
  ['sync', 'last account step']
];

/** Diagnostics, behind a tap (V: the version alone on show): what a problem report needs. */
function diagBody(): TemplateResult {
  const rows = rowsDiag();
  // The errors said here are faults: a request the network did not carry is said by the save state and tried again,
  // and its line stays in the log, for Copy diagnostics and a problem report.
  // Read by the app's own words: what a server said beside them (" (server: ...)", storage.ts log) is not the network.
  const faults = logBuf.filter(x => !noSignalSaid(x.m.split(' (server: ')[0] ?? x.m));
  const t = timings();
  const said = TIMED_SAID.filter(([k]) => t[k] != null).map(([k, w]) => `${w} ${t[k]} ms`);
  return html`<details class="navd" id="diag"><summary class="nav">${rowHead('Diagnostics', {})}<i class="go"></i></summary><div class="stack">
<p class="small u-m0">Build ${APP_VERSION} · account ${cloud.on ? ACCOUNT_WORD[cloud.status] : 'off'}</p>
${said.length ? html`<p class="small muted u-m0" id="timingLine">Timing this visit: ${said.join(' · ')}</p>` : nothing}
${
  rows
    ? html`<p class="small muted u-m0-0-6" id="rowsLine">${rows.line}</p>
`
    : nothing
}${
    faults.length
      ? html`<p class="small u-m0">${count(faults.length, 'logged error')}</p><ul class="clist">${faults
          .slice(-LOG_SHOWN)
          .reverse()
          .map(
            x =>
              html`<li><span class="small"><b>${x.a}</b> ${x.m}${x.n ? ` (${x.n} times)` : ''}</span><span class="small muted">${stampShort(x.t)}</span></li>
`
          )}</ul>
`
      : nothing
  }<div class="row"><button class="btn sm" data-act="diagCopy">Copy Diagnostics</button>${faults.length ? html`<button class="btn sm" data-act="diagClear">Clear Log</button>` : nothing}</div>
</div></details>
`;
}

/** "More": the version, what is kept where, the licenses, and Erase Everything. */
export function moreLists(): SetList[] {
  return [
    {
      rows: [
        setRow(
          'version',
          "What's New",
          navRow("What's New", 'guideOpen', {
            sub: COPYRIGHT,
            value: `Version ${DISPLAY_VERSION}`,
            data: { g: 'new' }
          }),
          'version'
        ),
        privacyLine(),
        safetyLine(),
        window.IRONLOG_APP
          ? setRow(
              'licenses',
              'Open-Source Licenses',
              html`<a class="nav" href="LICENSES.txt" target="_blank" rel="noopener">${rowHead('Open-Source Licenses', {})}<i class="go"></i></a>`
            )
          : null,
        setRow('diag', 'Diagnostics', diagBody(), 'copy diagnostics errors log')
      ]
    },
    {
      rows: [
        setRow(
          'resetAll',
          'Erase Everything',
          html`<button type="button" class="nav red" data-act="resetAll">${rowHead('Erase Everything', { sub: 'Every workout, routine and setting' })}</button>`
        )
      ]
    }
  ];
}

/* ---------- what they do ---------- */

/** The pages' taps. */
export const DATA_ACTS: Readonly<Record<string, (t: { dataset: DOMStringMap }) => void>> = {
  unreadForget() {
    confirmBox(
      'Forget the save kept aside?',
      'It is deleted for good. Save it to a file or copy it first to keep it.',
      'Forget It',
      () => {
        unreadForget();
        rerenderKeepScroll();
        say('forgotten');
      },
      true
    );
  },
  diagClear() {
    logClear();
    rerenderKeepScroll();
    say('logCleared');
  },
  syncNow() {
    if (!cloud.on) return;
    cloud.retry = 0;
    setCloud('connecting');
    void cq(cloudSync).then(() => {
      if (cloud.status === 'synced') say('savedToAccount');
    });
  },
  demoClear() {
    act(
      () => {
        stripDemo(state);
        demoRestore();
      },
      { undo: true }
    );
    render();
    say('demoCleared');
  },
  tipsAgain() {
    for (const k of TIPS_ONCE) prefDel(k);
    rerenderKeepScroll();
    say('tipsAgain');
  },
  resetAll() {
    if (!parkSettle()) return;
    confirmBox(
      'Erase everything?',
      `All routines, workouts, custom exercises, and body data will be deleted${cloud.on ? ' on this phone and in your account' : ' on this device'}.\n\nPictures on this phone go too, and **Undo** does not bring them back. Back up to a file first to keep a copy.`,
      'Erase Everything',
      () => {
        act(
          () => {
            setState(normalize(null));
            if (!cloud.on) cloudStop(true);
            asideClear();
            unreadForget();
          },
          { undo: true, whole: true }
        );
        // Pictures are not part of the log Undo keeps, so they go at once, as the question says. The profile photo
        // with them: from the account too while it syncs, as the cloud copy of the log goes, else from this phone.
        picsClear().catch((e: unknown) => {
          log('pics-clear', e);
        });
        if (cloud.on) {
          photoRemove();
          // So does the copy the account kept from before it was moved to its rows.
          oldCopyErased();
          photoSyncSoon();
        } else photoForget();
        setSaveState();
        showTab('today');
        render();
        say('everythingErased');
      },
      true
    );
  }
};
