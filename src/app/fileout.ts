/* A file handed to the lifter, the best way this browser allows. The app's exports use it, and so does the page a start
   that failed shows, which has nothing else of the app to lean on: no toast, no sheet. */

import { isStandalone } from './env';
import { log } from './storage';

/** How long after a download link is clicked its address is let go, in milliseconds. */
const LINK_MS = 1000;
/** How a file went out: by the share sheet, given up there, by a download link clicked, which confirms nothing, or not at all. */
export type FileWent = 'shared' | 'cancelled' | 'clicked' | 'failed';

/** Hands over a file: the share sheet in the installed app, else a download link. */
export async function fileOut(data: string, filename: string, mime: string): Promise<FileWent> {
  /* The installed app on a phone: the share sheet is how a file reaches Files
     or iCloud Drive (a download link inside a home-screen app on iOS opens a
     preview with nowhere to save). A completed share is taken as saved. */
  try {
    const file = typeof File === 'function' ? new File([data], filename, { type: mime }) : null;
    if (file && isStandalone() && navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: filename });
        return 'shared';
      } catch (e) {
        if (e instanceof Error && e.name === 'AbortError') return 'cancelled';
        log('export', e);
      }
    }
  } catch (e) {
    log('export', e);
  }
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
    return 'clicked';
  } catch (e) {
    log('export', e);
    return 'failed';
  }
}
