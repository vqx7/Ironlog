/* A start that fails part way, on a browser that throws at something the app needs or a save it cannot get past, left
   an empty page. It says so instead, with the two things a lifter can do: try again, and keep a copy of the log as it is
   stored on this phone, in the shape a backup has, so any copy of the app reads it back in. Made of plain elements with
   their own taps: nothing of the page may have started, so no screen, sheet or message of the app is leaned on. */

import { APP_NAME, APP_VERSION, FILE_PREFIX, STORAGE_ID } from './config';
import { fileOut } from './fileout';
import { storedText } from './logstore';
import { log } from './storage';
import { today } from './util';

/** The log as stored, wrapped as a backup's file is; null with none to read. */
function storedBackup(): string | null {
  try {
    const text = storedText();
    // The stored text goes in as it is: a log this build could not start on is not read by it again here.
    return (
      text &&
      `{"app":${JSON.stringify(STORAGE_ID)},"version":${JSON.stringify(APP_VERSION)},"exported":${JSON.stringify(new Date().toISOString())},"state":${text}}`
    );
  } catch (e) {
    log('start', e);
    return null;
  }
}

/** Covers the page with what happened and what to do: "Try Again", and "Save My Log" where there is one to save. */
export function startFailed(): void {
  if (document.getElementById('lost')) return;
  for (const c of Array.from(document.body.children)) c.setAttribute('inert', '');
  const el = document.createElement('div');
  el.id = 'lost';
  el.className = 'lost failed';
  el.setAttribute('role', 'alert');
  const backup = storedBackup();
  const said = document.createElement('p');
  said.textContent = `${APP_NAME} couldn't start.${backup ? ' Your log is still on this phone.' : ''}`;
  const button = (name: string, cls: string, on: () => void): HTMLButtonElement => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.textContent = name;
    b.addEventListener('click', on);
    return b;
  };
  el.append(
    said,
    button('Try Again', 'btn primary', () => location.reload())
  );
  if (backup)
    el.append(
      button('Save My Log', 'btn', () => {
        void fileOut(backup, `${FILE_PREFIX}-log-${today()}.json`, 'application/json');
      })
    );
  document.body.appendChild(el);
}
