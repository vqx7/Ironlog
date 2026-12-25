/* The account's rows as the screens and the problem reports see them: how the account is saved, said in one line, and
   what the daily check found. The sync itself is rowsync.ts's. */

import { cloud } from './store';
import { iso } from './util';
import { fmtDate } from './format';
import { LAYOUT_ROW, NO_TABLE, askBusy, blockedNow, notesNow, offWhy, rowsDecide } from './rowsnotes';
import type { Finding } from './rowsnotes';

/** What a phone on a build that cannot sync its account says. */
export const ROWS_UPDATE = 'Update the app to keep saving to your account. Your log stays on this phone.';

/** How the account is saved, for Diagnostics: one line, and the findings kept. */
export function rowsDiag(): { line: string; findings: Finding[] } | null {
  if (!cloud.on || !cloud.db || !cloud.db.rows) return null;
  const notes = notesNow();
  if (offWhy() === NO_TABLE) return null;
  if (blockedNow()) return { line: 'Saving: this account needs a newer version of the app', findings: [] };
  if (!notes || !rowsDecide()) return { line: 'Saving: not checked yet', findings: notes ? notes.find : [] };
  const L = notes.rows[LAYOUT_ROW];
  const since = L && L.t ? L.t : 0;
  /* The line says since when the rows decide, so it counts what was found from then: a difference found before stays
     listed with its time but is none since. Only the newest findings are kept, so where every one kept is from then on
     and some were dropped, there may have been more. */
  const diffs = notes.find.filter(f => Date.parse(f.at) >= since).length;
  const more = diffs === notes.find.length && notes.chk.diffs > notes.find.length;
  return {
    line: `Saving by rows${since ? ` since ${fmtDate(iso(new Date(since)))}` : ''}, ${diffs}${more ? ' or more' : ''} ${diffs === 1 && !more ? 'difference' : 'differences'}`,
    findings: notes.find
  };
}
/** Whether how the account is saved is being asked: what the suites wait on. */
export const rowsBusy = (): boolean => askBusy();
