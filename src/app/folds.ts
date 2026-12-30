/* Which sections are open. Each starts folded, since its title says what is inside, but for the ones that are their tab's
   content (`def`). A tap on a title is kept for this visit (ui.folds), and, for a tab's own sections, on this phone too
   (V, 2026-12-29; before, every start folded them all), so a tab opens as its lifter left it: never in the account, where
   another phone would open or fold it. A section the app opens to show something (goDash, This Week on a day) is no tap,
   and one that opens by itself when it has something to ask (`asks`) is never kept. To fold everything at each start
   again: take foldsStart out of main.ts. */

import { parseJson, rec } from './records';
import { FOLDS_KEY, prefDel, prefGet, prefSet } from './storage';
import { state, ui } from './store';

/** The folds kept on this phone: a section's key and whether it was left open. */
function kept(): Record<string, boolean> {
  try {
    return Object.fromEntries(
      Object.entries(rec(parseJson(prefGet(FOLDS_KEY) || 'null')) ?? {}).flatMap(([k, v]) =>
        typeof v === 'boolean' ? [[k, v] as const] : []
      )
    );
  } catch (e) {
    // Kept text that isn't readable opens nothing: every section starts out as it does on a new phone.
    return {};
  }
}
/** The tabs' sections as this phone left them, before the first draw. */
export function foldsStart(): void {
  ui.folds = { ...kept(), ...ui.folds };
}
/** Every section as it starts out, on this phone (Default Layout). */
export function foldsForget(): void {
  prefDel(FOLDS_KEY);
  ui.folds = {};
}
/** Whether a section is open: as the lifter left it, else its default. */
export const isOpen = (sk: string, def?: boolean): boolean => ui.folds[sk] ?? !!def;

/** A section opened or folded on the page: noted as the lifter's, and true, unless it was already so (the app opened it, or drew it open). */
export function folded(el: HTMLDetailsElement): boolean {
  const sk = el.dataset.sk ?? '',
    def = el.dataset.def != null;
  if (isOpen(sk, def) === el.open) return false;
  ui.folds[sk] = el.open;
  // The demo leaves nothing behind.
  if (!el.dataset.mkey || el.dataset.asks != null || state.sessions.some(s => s.demo)) return true;
  const { [sk]: _, ...rest } = kept(),
    now = el.open === def ? rest : { ...rest, [sk]: el.open };
  if (Object.keys(now).length) prefSet(FOLDS_KEY, JSON.stringify(now));
  else prefDel(FOLDS_KEY);
  return true;
}
