/* The app's own taps: the menu and the Guide, installing, a section shown again
   or reached, the crash screen's Try again, Undo, the help lines, the rest
   timer's buttons, a question's answers, and the backup and spreadsheet
   exports. Each change to the log goes through `act`. */

import { APP_NAME, APP_VERSION, FILE_PREFIX, STORAGE_ID } from './config';
import { today } from './util';
import { CARDIOL, CWHENL, MK, ML, noE1 } from './library';
import { DSEC_ALIAS, HIDEABLE, HIDEABLE_KEYS } from './layout';
import { loadWords } from './loads';
import { PHOTO_ASKED, RIRTIP_KEY, log, prefSet } from './storage';
import { photoRemove, photoSet, photoUrl } from './photo';
import { photoSyncSoon } from './sync';
import { plainTemplate } from './normalize';
import { appU, EX, fmtWApp, IDX, liftU, loadOf, noBody, rirEst, sortedSessions } from './live';
import { LB } from './units';
import { e1 } from './formulas';
import { state, ui } from './store';
import { act, undoStep } from './act';
import { draftBack } from './worksets';
import { isStandalone, installKind } from './env';
import { distShow, distU, machineLabels, machineName } from './display';
import { closeModal, confirmBox, openModal, render, renderModal, rerenderKeepScroll, setSaveState } from './page';
import { stopTimer, timerAdd, timerSub } from './timer';
import { toast, toastHide } from './toast';
import { obActive } from './today';
import type { Tap } from './workstate';
import { csvGuard } from './importing';
import { pageTo } from './frame';
import { rirOff } from './effort';

/** Clears what earlier builds put in Recently deleted: a ready-made routine removed unchanged is not kept. Once, at start. */
export function trashTidy(): void {
  const tr = state.trash || [];
  const keep = tr.filter(t => !(t.kind === 'routine' && plainTemplate(t.data)));
  // The app's own bookkeeping, no edit (act's `app`).
  if (keep.length !== tr.length)
    act(
      () => {
        state.trash = keep;
      },
      { core: true, app: true }
    );
}
/** Notes that a backup was made today (the Backup due reminder counts from it). */
function markExported(): void {
  act(
    () => {
      state.settings.lastExport = today();
    },
    { core: true }
  );
}

/** A code an error carries, else ''. */
const codeIs = (e: unknown, c: string): boolean => !!e && typeof e === 'object' && 'code' in e && e.code === c;
/** An error's name, else ''. */
const nameIs = (e: unknown, n: string): boolean => e instanceof Error && e.name === n;

/** How long after a download link is clicked its address is let go, in milliseconds. */
const LINK_MS = 1000;
/* Everything in this app lives in one browser, so "did the backup actually
   land" is the single question that matters. The downloads capability confirms
   the save, so that path marks the export itself. The anchor fallback confirms
   nothing: it can be blocked silently by a sandboxed frame, and the old code
   still cleared the "Backup due" nag. So that path asks. */
/** Saves a file the best way this browser allows (the downloads service, the share sheet in the installed app, a download link), or shows its text to copy. */
async function exportFile(
  data: string,
  filename: string,
  mime: string,
  okMsg: string,
  onSaved: (() => void) | null,
  fallbackTitle: string,
  fallbackHelp: string
): Promise<void> {
  /* The downloads service where the page runs inside Claude (retired), which
     says when a file is saved. Waited for only there: everywhere else the
     share sheet and the download link run in the tap itself, since a browser may refuse them once the tap has passed. */
  try {
    const c = window.claude;
    const dl = c && typeof c.use === 'function' ? await c.use('downloads') : null;
    if (dl) {
      try {
        await dl.save({ filename, data });
        if (onSaved) onSaved();
        toast(okMsg);
        return;
      } catch (e) {
        if (codeIs(e, 'declined')) {
          toast('Save cancelled');
          return;
        }
        log('export', e);
      }
    }
  } catch (e) {
    log('export', e);
  }
  /* The installed app on a phone: the share sheet is how a file reaches Files
     or iCloud Drive (a download link inside a home-screen app on iOS opens a
     preview with nowhere to save). A completed share is taken as saved. */
  try {
    const file = typeof File === 'function' ? new File([data], filename, { type: mime }) : null;
    if (file && isStandalone() && navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: filename });
        if (onSaved) onSaved();
        toast(okMsg);
        return;
      } catch (e) {
        if (nameIs(e, 'AbortError')) {
          toast('Save cancelled');
          return;
        }
        log('export', e);
      }
    }
  } catch (e) {
    log('export', e);
  }
  let clicked = false;
  try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([data], { type: mime }));
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, LINK_MS);
    clicked = true;
  } catch (e) {
    log('export', e);
  }
  // Shown as text instead, a backup's copy records the backup as its download would (onSaved), and no other text's does.
  const asText = (): void =>
    openModal({
      kind: 'text',
      title: fallbackTitle,
      help: fallbackHelp,
      text: data,
      readonly: true,
      ...(onSaved ? { backup: true as const } : {})
    });
  if (!clicked) {
    asText();
    return;
  }
  // Only the lifter can see whether the download landed.
  confirmBox(
    'Did the file download?',
    `Look for ${filename}. If nothing appeared, the browser blocked the download. Copy the text instead.`,
    'Yes, I Have the File',
    () => {
      if (onSaved) onSaved();
      toast('Backup recorded');
    },
    false,
    {
      label: 'Show the Text Instead',
      fn: asText
    }
  );
}
/** Exports the whole log as a backup file. */
function exportBackup(): Promise<void> {
  const data = JSON.stringify(
    { app: STORAGE_ID, version: APP_VERSION, exported: new Date().toISOString(), state },
    null,
    1
  );
  return exportFile(
    data,
    `${FILE_PREFIX}-backup-${today()}.json`,
    'application/json',
    'Backup saved',
    markExported,
    'Backup Text',
    'Copy all of this and keep it somewhere safe. Paste it into **Import** on any device to restore.'
  );
}
/* One row per set, in display units, for anyone who wants this in a spreadsheet. Import reads it back as sessions,
   each load as it was entered in its own unit (typed_load and typed_unit); it carries no routines or settings, so the
   JSON export remains the thing that restores the app. */
/** Hundredths: a load typed in steps of 0.05 is a whole number of them. */
const TYPED_CENTS = 100;

/** Exports every set as a spreadsheet's rows (CSV), and cardio after them. */
export function exportCSV(): Promise<void> | undefined {
  // A cell a spreadsheet would read as a formula gets a ' in front (csvGuard); one with a comma, a quote or a line break is quoted.
  const q = (v: unknown) => {
    const s = typeof v === 'number' ? String(v) : csvGuard(String(v == null ? '' : v));
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const rows: unknown[][] = [
    [
      'date',
      'day',
      'deload',
      'exercise',
      'primary',
      'set',
      'warmup',
      'dropset',
      'per_side',
      'load_entry',
      `load_${appU()}`,
      `total_load_${appU()}`,
      'reps',
      'rir',
      `e1rm_${appU()}`,
      'exercise_note',
      'session_note',
      'session_minutes',
      'avg_hr',
      'unit',
      'calibration',
      'typed_load',
      'typed_unit',
      'machine'
    ]
  ];
  /* The machine a set was done on (390 C), the same on every row of it, so a file read back keeps each machine's sessions
     together: by the name the lifter gave it, else by the day it was first used (machineLabels), for a lift done on more
     than one, or on one with a name; empty for any other lift. */
  const machineOf = new Map<string, string>();
  const byEx = IDX().byEx;
  for (const id of Object.keys(byEx)) {
    const labels = machineLabels(id);
    if (labels.size < 2 && ![...labels.keys()].some(k => machineName(id, k))) continue;
    for (const x of byEx[id] || []) machineOf.set(`${x.sid}|${id}`, labels.get(x.mk) || '');
  }
  /* Each set's load as it was entered, and the unit it was entered in, as stored with it (lifts are marked in kg or lb
     each), beside the columns in the app's unit that add up across lifts: a load stored with no unit is in its lift's. */
  const typed = (ex: Parameters<typeof liftU>[0], s: { w: number; u?: 'kg' | 'lb' | undefined }): [number, string] => {
    const u = s.u ?? liftU(ex);
    return [Math.round((u === 'lb' ? s.w / LB : s.w) * TYPED_CENTS) / TYPED_CENTS, u];
  };
  for (const ss of sortedSessions()) {
    for (const b of ss.ex) {
      const ex = EX(b.exId);
      b.sets.forEach((s, i) => {
        const total = loadOf(ex, s, ss.date);
        const est = s.warm || s.drop || noE1(ex) || noBody(ex) ? null : e1(total, +s.r, rirEst(s, ex, ss.date));
        rows.push([
          ss.date,
          ss.dayName,
          ss.deload ? 'yes' : 'no',
          ex.name,
          ML[ex.primary] || ex.primary,
          i + 1,
          s.warm ? 'yes' : 'no',
          s.drop ? 'yes' : 'no',
          ex.perSide ? 'yes' : 'no',
          loadWords(ex),
          fmtWApp(+s.w || 0),
          fmtWApp(total),
          s.r,
          s.rir == null ? '' : s.rir,
          est == null ? '' : fmtWApp(est),
          b.note || '',
          ss.notes || '',
          ss.durMin || '',
          '',
          ex.timed ? 'seconds' : 'reps',
          s.cal ? `stop at ${s.cal.at}, called ${s.cal.pred} left` : '',
          ...typed(ex, { w: +s.w || 0, u: s.u }),
          machineOf.get(`${ss.id}|${b.exId}`) || ''
        ]);
      });
    }
  }
  // A cardio entry's minutes under session_minutes, as the header says, not a column early.
  for (const c of [...state.cardio].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)))
    rows.push([
      c.date,
      'Cardio',
      'no',
      CARDIOL[c.kind],
      '',
      1,
      'no',
      'no',
      'no',
      '',
      '',
      '',
      '',
      '',
      '',
      [CWHENL[c.when], c.dist ? `${distShow(c.dist)} ${distU()}` : '', c.note].filter(Boolean).join('; '),
      '',
      c.min,
      c.hr == null ? '' : c.hr,
      'minutes',
      '',
      '',
      '',
      ''
    ]);
  if (rows.length === 1) {
    toast('No sessions to export');
    return undefined;
  }
  const data = rows.map(r => r.map(q).join(',')).join('\r\n');
  return exportFile(
    data,
    `${FILE_PREFIX}-sets-${today()}.csv`,
    'text/csv',
    'CSV saved',
    null,
    'CSV text',
    'Copy all of this and paste it into a spreadsheet. This is not a backup.'
  );
}

/* The profile photo, the account's: what shows it is
   redrawn once it is kept or removed, the menu button, an open menu and
   Today's line, and the change is sent to the account. Once a photo is added,
   Today's line is answered on this phone until it signs out. */
/** Redraws what shows the profile photo. */
function photoShown(): void {
  setSaveState();
  if (ui.modal && (ui.modal.kind === 'menu' || ui.modal.kind === 'photo')) renderModal();
  rerenderKeepScroll();
}
/** A photo picked in a profile photo field (the menu or Today's line): kept and shown; true when the field was one. */
export function photoChange(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLInputElement) || t.type !== 'file' || t.dataset.photo === undefined) return false;
  const f = t.files && t.files[0];
  t.value = '';
  if (!f) return true;
  photoSet(f).then(
    why => {
      if (why) {
        toast(why);
        return;
      }
      prefSet(PHOTO_ASKED, '1');
      photoSyncSoon();
      photoShown();
      toast('Photo added');
    },
    (e: unknown) => {
      log('photo-set', e);
      toast('This phone could not prepare the photo.');
    }
  );
  return true;
}

/** The app's own taps, by data-act. */
export const APP_ACTS: Readonly<Record<string, (t: Tap) => void>> = {
  photoDel() {
    confirmBox(
      'Remove your profile photo?',
      'It goes from your account and every phone signed in to it. Add a new one any time.',
      'Remove',
      () => {
        photoRemove();
        photoSyncSoon();
        photoShown();
        toast('Photo removed');
      },
      true
    );
  },
  photoView() {
    if (photoUrl()) openModal({ kind: 'photo' });
  },
  photoLater() {
    prefSet(PHOTO_ASKED, '1');
    rerenderKeepScroll();
  },
  iconHow() {
    openModal({ kind: 'icon' });
  },
  guideOpen(t) {
    const k = t && t.dataset && t.dataset.g;
    if (ui.modal) closeModal();
    openModal({ kind: 'guide', open: k || '' });
  },
  menuOpen() {
    if (ui.modal && ui.modal.kind === 'menu') {
      closeModal();
      return;
    }
    if (ui.modal) closeModal();
    // From the first pages (Help) the menu leaves out what needs the app's tabs.
    openModal(obActive() ? { kind: 'menu', first: true } : { kind: 'menu' });
  },
  install() {
    const how = installKind();
    if (how === 'prompt') {
      const e = window.__installEvt;
      window.__installEvt = null;
      try {
        if (!e) throw new Error('No install offer');
        e.prompt();
        Promise.resolve(e.userChoice).then(
          (r: unknown) => {
            if (r && typeof r === 'object' && 'outcome' in r && r.outcome === 'accepted')
              toast(`Installing ${APP_NAME}. Open it from your home screen.`);
            rerenderKeepScroll();
          },
          () => {
            // A choice the browser could not report: the tab is drawn again when the install happens (ironlogInstallReady).
          }
        );
      } catch (err) {
        log('install', err);
        openModal({ kind: 'install', how: 'menu' });
      }
      return;
    }
    openModal({ kind: 'install', how });
  },
  secShow(t) {
    const k = t.dataset.k;
    if (!k || !HIDEABLE_KEYS.has(k)) return;
    act(
      () => {
        state.settings.hidden = state.settings.hidden.filter(x => x !== k);
      },
      { core: true }
    );
    ui.folds[k] = true;
    rerenderKeepScroll();
    const el = document.querySelector(`#view > [data-sk="${k}"]`);
    if (el) el.scrollIntoView({ block: 'nearest' });
    const lab = (HIDEABLE.find(x => x[0] + ':' + x[1] === k) || [])[2] || 'Section';
    toast(`${lab} added. Hide it again in **Settings**, **Layout**.`);
  },
  goLayout() {
    if (ui.modal) closeModal();
    ui.tab = 'settings';
    ui.folds['settings:layout'] = true;
    pageTo(0);
    render();
    const el = document.querySelector('#view > [data-mkey="layout"]');
    if (el) el.scrollIntoView({ block: 'start' });
  },
  /* Reps in reserve switched where a lifter meets it, the workout's ? and the recap's one-time line, either way and
     with Undo (Settings' Effort (RIR) has the other ways to use it). A switch in either place is the lifter's choice
     made, so the recap's line is not offered after it. */
  rirSwitch(t) {
    const on = t.dataset.v === 'on';
    if (on === !rirOff()) return;
    prefSet(RIRTIP_KEY, '1');
    act(
      () => {
        state.settings.rirMode = on ? 'on' : 'off';
      },
      { core: true, undo: true }
    );
    if (ui.modal) renderModal();
    else rerenderKeepScroll();
    toast(
      on
        ? '**Reps in Reserve** on: rate a set in its **RIR** box'
        : '**Reps in Reserve** off: every working set counts as hard',
      true
    );
  },
  goBackup() {
    if (ui.modal) closeModal();
    ui.tab = 'settings';
    ui.folds['settings:data'] = true;
    pageTo(0);
    render();
    const el = document.getElementById('dataSec');
    if (el) el.scrollIntoView({ block: 'start' });
  },
  /* Every tile, summary row and map detail lands on the matching dashboard
     section, opened even if you had folded it, with the relevant muscle or
     exercise already selected. */
  goDash(t) {
    const el0 = t instanceof Element ? t : null;
    const raw = el0 ? el0.getAttribute('data-sec') : t.dataset.sec || null,
      m = el0 ? el0.getAttribute('data-m') : t.dataset.m || null,
      ex = el0 ? el0.getAttribute('data-ex') : t.dataset.ex || null;
    const sec = raw && DSEC_ALIAS[raw] ? DSEC_ALIAS[raw] : raw;
    if (sec && state.settings.hidden.includes('dash:' + sec)) {
      toast('Hidden. **Settings**, **Layout** brings it back.');
      return;
    }
    // A muscle opens its weeks one by one, under Muscles.
    const muscle = m && MK.some(k => k === m) ? m : null;
    if (muscle) ui.dashMuscle = muscle;
    const sub = raw !== sec ? raw : sec === 'volume' && muscle ? 'trend' : null;
    if (ex) ui.dashEx = ex;
    if (sec) {
      ui.folds['dash:' + sec] = true;
      if (sub) ui.folds['dash:sub:' + sub] = true;
    }
    ui.tab = 'dash';
    pageTo(0);
    render();
    if (sec) {
      try {
        const el = document.getElementById('sec-' + sec);
        if (el) {
          if (el instanceof HTMLDetailsElement) el.open = true;
          const inner = sub ? document.getElementById('sub-' + sub) : null;
          if (inner instanceof HTMLDetailsElement) inner.open = true;
          const tgt = inner || el;
          if (tgt.scrollIntoView) tgt.scrollIntoView({ block: 'start' });
        }
      } catch (e) {
        // Scrolling there is best effort.
      }
    }
  },
  // The sheet closed first: a question left open reads as Cancel, so the sync waiting on it does not wait forever.
  crashRetry() {
    ui.tab = 'today';
    ui.planView = 'routine';
    try {
      closeModal();
    } catch (e) {
      log('render', e);
    }
    ui.modal = null;
    pageTo(0);
    render();
  },
  undo() {
    const r = undoStep();
    if (r === 'none') toast('Nothing left to undo');
    else if (r === 'open')
      toast('**Finish** or **Discard** the open workout first, then **Undo** brings this one back.');
    else if (r === 'failed') toast('Could not undo that');
    else if (r === 'unchanged') toast('Nothing to undo: that change was already reversed or edited since.');
    else {
      toastHide();
      /* What a lift's cards in the workout open read can change with an Undo (a machine added taken back, a session
         put back or taken away): the workout reads the log again, as one set aside does as it comes back. */
      if (state.draft) act(() => draftBack(), { inProgress: true });
      render();
      // What was taken back, in the words its own message used; never a count of the steps kept.
      toast(r.said ? `Undone: ${r.said}` : 'Undone');
    }
  },
  help(t) {
    const k = t.dataset.h || '';
    const on = !ui.help.has(k);
    if (on) ui.help.add(k);
    else ui.help.delete(k);
    const el = document.getElementById('help-' + k);
    if (el) {
      el.hidden = !on;
      // A ? outside a section (the Start card, a page title) may point into a closed section, so open it.
      const d = on ? el.closest('details') : null;
      if (d && !d.open) d.open = true;
    }
    document
      .querySelectorAll(`[data-act="help"][data-h="${k}"]`)
      .forEach(b => b.setAttribute('aria-expanded', String(on)));
  },
  tSub() {
    timerSub();
  },
  tAdd() {
    timerAdd();
  },
  tStop() {
    stopTimer();
  },
  mClose() {
    closeModal();
  },
  mOk() {
    const m = ui.modal;
    const fn = m && m.kind === 'confirm' ? m.fn : null;
    if (m && m.kind === 'confirm') m.answered = true;
    closeModal();
    if (fn) fn();
  },
  mAlt() {
    const m = ui.modal;
    const a = m && m.kind === 'confirm' ? m.alt : null;
    if (m && m.kind === 'confirm') m.answered = true;
    closeModal();
    if (a && a.fn) a.fn();
  },
  export() {
    exportBackup();
  },
  exportCsv() {
    exportCSV();
  },
  showBackup() {
    openModal({
      kind: 'text',
      title: 'Backup Text',
      help: 'Select all and copy. Paste it into **Import** on any device to restore.',
      text: JSON.stringify({ app: STORAGE_ID, exported: new Date().toISOString(), state }),
      readonly: true,
      backup: true
    });
  },
  /* Copy on a text sheet. Only the backup's text, copied, is a backup made: Diagnostics, a report, feedback or the CSV
     copied record nothing, so Backup due stays as it was (the full review's L4-13). */
  copyText() {
    const ta = document.getElementById('mText');
    if (!(ta instanceof HTMLTextAreaElement)) return;
    const backup = ui.modal && ui.modal.kind === 'text' && ui.modal.backup === true;
    const made = (): void => {
      if (backup) markExported();
    };
    ta.select();
    let ok = false;
    try {
      if (navigator.clipboard) {
        navigator.clipboard.writeText(ta.value).then(
          () => {
            made();
            toast('Copied');
          },
          () => {
            // Refused (no permission, or the page not in focus): the lifter copies by hand, as the toast says.
            toast('Select the text and copy it manually');
          }
        );
        return;
      }
      ok = document.execCommand('copy');
    } catch (e) {
      log('copy', e);
    }
    if (ok) made();
    toast(ok ? 'Copied' : 'Select the text and copy it manually');
  }
};
