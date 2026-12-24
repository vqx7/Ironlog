/* The account's sheets: the menu, the account sheet in each of its pages, a problem report and the
   owner's inbox of them. Drawn by lit-html, so the account sheet redrawn
   while someone types in it (an error said, Signing in) keeps its fields,
   their focus and the keyboard. */

import { html, nothing } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import { live } from 'lit-html/directives/live.js';
import { APP_NAME, DISPLAY_VERSION, EMAIL_LINK_MIN, PREVIEW_NAME, TICKETS_AT } from './config';
import { minutesSaid } from './util';
import { FB_ASK, FB_CATS, FB_HINT, FB_IMG_MB, FB_MAX, FB_SHOT_RE, FB_TITLE, FB_WHAT } from './feedback';
import { ENV, backupDue, saveStateNow } from './storage';
import { acct, cloud } from './store';
import type { AccountModal, AcctMode, FeedbackModal, FbItem } from './modals';
import { AUTH, FB } from './providers';
import { markup, tipButton } from './view';
import { CAMERA_ICON, MENU_ICON } from './icons';
import { photoUrl } from './photo';
import { closeX } from './sheetsmisc';
import { captchaOn } from './captcha';
import { marked } from './marks';

/** The account service the menu offers: none inside Claude (retired), where the artifact keeps the log. */
const menuAuth = () => (AUTH() && !(window.claude && typeof window.claude.use === 'function') ? AUTH() : null);

/* The menu: one tap from every tab for the things people look for
   outside a workout: who is signed in, signing in or out, the save state,
   Report a problem and the Guide. Settings has a Help group near the
   bottom with the same Guide and reports (V asked for both places).
   Opened from the first pages (their Help), it
   leaves out the sections and Your data: both open a tab, and the tabs open
   only once Set up is done, so a tap there would do nothing. */
/* The profile photo: in the menu's own header, beside its title, so
   the menu keeps its height on a small phone (tests/r54b.js). The photo, or
   an empty circle with a camera, is the button that adds or changes it;
   Remove photo sits beside it once there is one, and asks first (V: nothing
   kept goes on a single tap). The photo is the account's, so the header
   offers it only while signed in (V, 2026-11-08: no account, no photo). */
/** The menu header's profile photo: the button that picks one, and Remove photo when there is one; nothing signed out. */
function photoHead(): TemplateResult | typeof nothing {
  if (!acct.user) return nothing;
  const u = photoUrl();
  const cam = html`<span class="mph-cam" aria-hidden="true">${markup(CAMERA_ICON)}</span>`;
  // With a photo, a tap opens it large, where it is changed or removed; with none, a tap picks one.
  return u
    ? html`<button type="button" class="mph" id="menuPhoto" data-act="photoView" aria-label="Open your profile photo" data-tip="Your profile photo, kept in your account">\x3cimg class="mph-i" src=${u} alt="">${cam}</button>`
    : html`<label class="mph" id="menuPhoto" aria-label="Add a profile photo" data-tip="Your profile photo, kept in your account"><span class="mph-i mph-none" aria-hidden="true">${markup(MENU_ICON)}</span>${cam}<input type="file" accept="image/*" data-photo hidden></label>`;
}

/* The profile photo opened large from the menu (V, 2026-11-12), not only seen at the size of the menu button. Change photo picks another, as the menu's photo did; Remove asks first, as the menu's link does. */
/** The profile photo, large, with Change photo, Remove photo and Close; Close alone once it is gone. */
export function photoSheet(): TemplateResult {
  const u = photoUrl();
  return html`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="phH"><div class="sheet-h"><h3 id="phH">Profile Photo</h3>${closeX()}</div>
    ${u ? html`\x3cimg class="pbig" src=${u} alt="Your profile photo">` : html`<p class="small muted u-m0">No profile photo.</p>`}
    <div class="row u-mt10">${
      u
        ? html`<label class="btn">Change Photo<input type="file" accept="image/*" data-photo hidden></label><button type="button" class="btn danger" data-act="photoDel">Remove Photo</button>`
        : nothing
    }<button type="button" class="btn" data-act="mClose">Close</button></div></div>`;
}

/** The menu; `first` when it is opened from the first pages. */
export function menuSheet(m: { first?: true | undefined }): TemplateResult {
  const A = menuAuth();
  const u = A && acct.user;
  const st = saveStateNow();
  const dot = st.cls ? html`<span class=${'mdot ' + st.cls} aria-hidden="true"></span>` : nothing;
  const acc = u
    ? html`<div class="row spread u-fwrnw_g10"><div class="u-minw0"><p class="small muted u-m0">Signed in as</p><p class="u-m2-0-0_owany"><b>${u.email}</b></p></div><button class="btn sm" data-act="acctSignOut">Sign Out</button></div>
    <p class="small u-m8-0-0">${dot}${cloud.on ? st.txt : 'Not saving to your account right now.'}${cloud.on ? nothing : html` <button class="linkbtn" data-act="acctRetry">Try Again</button>`}</p>`
    : A
      ? html`<p class="u-m0"><b>Not signed in.</b> Your log is on this phone only.</p><div class="row u-mt10"><button class="btn primary" data-act="acctOpen" data-mode="signin">Sign In</button><button class="btn" data-act="acctOpen" data-mode="signup">Create Account</button></div>`
      : html`<p class="small u-m0">${dot}${st.txt}</p>`;
  // Not saving says to export a backup, so the button is here, beside the dot that says it, as when a backup is due.
  const notSaving = st.cls === 'bad';
  const due =
    notSaving || backupDue()
      ? html`<div class="callout yellow row spread u-m10-0-0"><span class="small"><b>${notSaving ? 'Not saving.' : 'Backup due.'}</b></span><button class="btn sm" data-act="export">Export Backup</button></div>`
      : nothing;
  const item = (act: string, label: string, cat?: string) =>
    html`<button type="button" class="mnu" data-act=${act} data-cat=${cat || nothing}><span>${label}</span><span aria-hidden="true">›</span></button>`;
  return html`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="menuH"><div class="sheet-h">${photoHead()}<h3 id="menuH" class="u-f1">${ENV === 'preview' ? PREVIEW_NAME : APP_NAME}</h3>${
    photoUrl()
      ? html`<button type="button" class="linkbtn u-minh44" data-act="photoDel">Remove Photo</button>`
      : nothing
  }${closeX()}</div>
  <div class="panel" id="menuAcct">${acc}</div>${due}
  <div class="mnus">${item('fbOpen', 'Report a Problem', 'bug')}${acct.reader && FB() ? item('fbInbox', 'Reports Inbox') : nothing}${item('guideOpen', 'Guide')}${m.first ? nothing : html`${item('goLayout', 'Show, Hide, or Reorder Sections')}${item('goBackup', 'Your Data and Backups')}`}</div>
  <p class="small muted u-m12-0-0">Version ${DISPLAY_VERSION}</p></div>`;
}

/* ---------- problem reports ----------
   The menu (top right) and an exercise's ⋯ menu open one sheet. Report a
   problem comes first; a question or a suggestion is the same sheet with
   another kind chosen at its top (stored as bug, question, idea). One text
   box, an optional screenshot, and what a report needs to be acted on
   without asking the person anything technical (report.ts, fbContext).
   Signed in only (V's choice), to keep spam out. Signed out, the sheet
   asks to sign in, and can still copy the details for a message. Without a
   report service at all (the plain source file) it copies the report as
   text. */
/** A problem report, a question or a suggestion. */
export function fbSheet(m: FeedbackModal): TemplateResult {
  const head = (t: string) => html`<div class="sheet-h"><h3 id="fbH">${t}</h3>${closeX()}</div>`;
  const u = acct.user;
  if (m.sent)
    return html`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="fbH">${head(m.copied ? 'Copied' : 'Sent')}<p class="u-m0">${m.copied ? 'Paste it in a message to the app owner.' : u ? `Thanks. Any reply goes to ${u.email}.` : 'Thanks.'}</p><button type="button" class="btn primary fullw u-mt14" data-act="mCancel">Done</button></div>`;
  const F = FB();
  const cat = FB_TITLE[m.cat] ? m.cat : 'bug';
  const kinds = html`<div class="fbkind" role="group" aria-label="Kind">${FB_CATS.map(([k, l]) => html`<button type="button" class=${cat === k ? 'on' : ''} data-act="fbCat" data-v=${k} aria-pressed=${String(cat === k)}>${l}</button>`)}</div>`;
  // Signed out where reports exist: sign in first (the copy stays for a message).
  if (F && !u)
    return html`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="fbH">${head(FB_TITLE[cat] || '')}
    <p class="u-m0-0n12">Sign in to send a report, so a reply can reach you.</p>
    <div class="stack"><button type="button" class="btn primary fullw" data-act="acctOpen" data-mode="signin">Sign In</button><button type="button" class="btn fullw" data-act="acctOpen" data-mode="signup">Create Account</button><button type="button" class="btn fullw" data-act="mCancel">Cancel</button></div>
    <p class="small muted u-m12-0-0">No account? <button type="button" class="linkbtn" data-act="fbCopy">Copy the Details</button> and send them to the app owner.</p></div>`;
  // The count is the span's text, set whole (reportInput sets it as each letter is typed), so no part of it is lit-html's to keep.
  const n = String(m.msg || '').length;
  // Only the app's own JPEG data URL is ever shown (a security rule): m.shot comes from fbShrink's canvas, and the check keeps it so if that changes.
  const shot =
    m.shot && FB_SHOT_RE.test(m.shot)
      ? html`<div class="fbshot"><img src=${m.shot} alt="Screenshot to send"><button type="button" class="btn sm" data-act="fbShotDel">Remove</button></div>`
      : html`<label class="btn sm fbpick">Add a Screenshot<input type="file" accept="image/png,image/jpeg,image/heic,image/heif,image/webp" id="fbShot" hidden></label>`;
  return html`<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="fbH">${head(FB_TITLE[cat] || '')}<div class="stack">
  ${kinds}
  <label class="field">${FB_ASK[cat]}<textarea data-fbind="msg" maxlength=${FB_MAX} rows="5" placeholder=${FB_HINT[cat] || ''}>${m.msg || ''}</textarea><span class="fbcount small muted" id="fbCount" aria-live="polite" .textContent=${`${n} / ${FB_MAX}`}></span></label>
  <div><p class="small muted u-m0-0-6">Screenshot, optional. One image, up to ${FB_IMG_MB} MB.</p><div class="row">${shot}</div></div>
  <p class="small muted u-m0">${u ? `Replies go to ${u.email}. ` : ''}Device details are added, never your workouts. ${tipButton(FB_WHAT, 'What is attached')}</p>
  ${m.err ? html`<p class="small u-cred_m0" role="alert">${m.err}</p>` : nothing}
  <button type="button" class="btn primary fullw" data-act="fbSend" ?disabled=${!!m.busy}>${m.busy ? 'Sending' : F ? 'Send' : 'Copy Report'}</button>
  <button type="button" class="btn fullw" data-act="mCancel">Cancel</button></div></div>`;
}

/** The characters of a report's time shown in the inbox: its date and its time to the minute. */
const STAMP_CHARS = 16;
/** A report's tag colour by its kind. */
const TAG: Readonly<Record<string, string>> = { bug: 'red', idea: 'green' };
/** One report in the owner's inbox: its kind, when, who to reply to, the text, the screenshot, its ticket, and what the app attached. */
function fbItem(x: FbItem): TemplateResult {
  const shot =
    x.screenshot && FB_SHOT_RE.test(x.screenshot)
      ? html`<img class="fbthumb" src=${x.screenshot} alt="Screenshot">`
      : nothing;
  const ticket =
    x.issue_url && x.issue_url.startsWith(TICKETS_AT)
      ? html`<p class="small u-m4-0-0"><a href=${x.issue_url} target="_blank" rel="noopener">GitHub issue</a></p>`
      : nothing;
  return html`<li><div class="u-minw0_f1"><p class="small u-m0"><span class=${'tag ' + (TAG[String(x.category)] || 'blue')}>${String(x.category)}</span> <span class="muted">${String(
    x.created_at || ''
  )
    .slice(0, STAMP_CHARS)
    .replace(
      'T',
      ' '
    )}${x.reply_to ? ` · ${x.reply_to}` : ''}</span></p><p class="u-m4-0-0_wsprew_owany">${String(x.message)}</p>${shot}${ticket}<details class="small muted"><summary>Attached by the App</summary><pre class="fbctx">${JSON.stringify(x.context || {}, null, 1)}</pre></details></div></li>`;
}
/** The owner's inbox: the reports, newest first, read-only. */
export function fbInboxSheet(m: { items: FbItem[] | null; err?: string | undefined }): TemplateResult {
  const it = m.items;
  const body = m.err
    ? html`<p class="small u-cred" role="alert">${m.err}</p>`
    : !it
      ? html`<p class="muted">Loading</p>`
      : !it.length
        ? html`<p class="muted">No feedback yet.</p>`
        : html`<ul class="clist fbinbox">${it.map(fbItem)}</ul>`;
  return html`<div class="sheet fixed" role="dialog" aria-modal="true" aria-labelledby="fbiH"><div class="sheet-h"><h3 id="fbiH">Feedback Inbox</h3>${closeX()}</div><div class="sheet-scroll">${body}</div></div>`;
}

/* ---------- the account sheet ---------- */

/* The code from the confirmation email, on the waiting sheet and, after
   "Confirm your email first", on sign-in: the code needs only the email, so
   it still works after the wait gives up or the app was closed. Digits only
   are sent; the length is the project's (6 by default), so none is forced.
   A field's value follows the sheet's (live): a new code asked for empties
   the field even while it holds what was typed. */
function codeField(m: AccountModal): TemplateResult {
  return html`<label class="field">Code from the Email<input type="text" inputmode="numeric" autocomplete="one-time-code" data-abind="code" .value=${live(m.code || '')} enterkeyhint="go"></label><button type="button" class="btn primary fullw" data-act="acctCode" ?disabled=${!!m.busy}>Confirm with the Code</button><div class="row"><button type="button" class="linkbtn tall" data-act="acctResend" ?disabled=${!!m.busy}>Send a New Code</button></div>`;
}
/** What the button says while a request is out, by the page it is on (not "Working"). */
const BUSY: Partial<Record<AcctMode, string>> = {
  signin: 'Signing In',
  signup: 'Creating Your Account',
  forgot: 'Sending the Link',
  newpw: 'Saving'
};
/** On the preview, whose accounts are its own: the app's account is not one of them. */
function testAcctLine(mode: AcctMode): TemplateResult | typeof nothing {
  return ENV === 'preview' && (mode === 'signin' || mode === 'signup')
    ? html`<p class="small" id="testAcct"><b>Test version.</b> It has accounts of its own. Yours in ${APP_NAME} isn't one of them.</p>`
    : nothing;
}

/** The account sheet: sign in, create an account, a reset link, a new password, waiting for the confirmation, where the app is used, or a message. */
export function acctSheet(m: AccountModal): TemplateResult {
  const email = html`<label class="field">Email<input type="email" data-abind="email" .value=${live(m.email || '')} autocomplete="email" autocapitalize="off" autocorrect="off" spellcheck="false" inputmode="email" enterkeyhint="next"></label>`;
  const pw = (label: string, ac: string, min: boolean) =>
    html`<label class="field">${label}<input type="password" data-abind="pw" .value=${live(m.pw || '')} autocomplete=${ac} minlength=${min ? '8' : nothing} enterkeyhint="go"></label>`;
  // The error line is always there, hidden when empty, so the sheet keeps its shape when one is said.
  const err = html`<p class="small u-cred_m0" role="alert" ?hidden=${!m.err}>${m.err || ''}</p>`;
  /* The sign-up bot check's box (captcha.ts): on the pages whose requests the account server checks, only when
     config.ts has its key; drawn into by Turnstile once the sheet is drawn (screens.ts, afterSheet). */
  const check = captchaOn() ? html`<div data-captcha></div>` : nothing;
  const go = (label: string) =>
    html`<button type="submit" class="btn primary fullw" data-act="acctSubmit" ?disabled=${!!m.busy}>${m.busy ? BUSY[m.mode] || 'One Moment' : label}</button>`;
  const link = (mode: AcctMode, label: string) =>
    html`<button type="button" class="linkbtn tall" data-act="acctMode" data-mode=${mode}>${label}</button>`;
  const T: Record<AcctMode, string> = {
    signin: 'Sign In',
    signup: 'Create Account',
    forgot: 'Reset password',
    newpw: 'New password',
    sent: m.title || 'Check Your Email',
    wait: 'Check Your Email',
    where: m.title || 'Email Confirmed'
  };
  const b =
    m.mode === 'signin'
      ? html`${email}${pw('Password', 'current-password', false)}${err}${m.needCode ? codeField(m) : nothing}${check}${go('Sign In')}<div class="row spread">${link('forgot', 'Forgot password?')}${link('signup', 'Create an Account')}</div>`
      : m.mode === 'signup'
        ? html`${email}${pw('Password (8 or more characters)', 'new-password', true)}${err}${check}${go('Create Account')}<p class="small muted u-m0">An email confirms the address. It is only used for signing in.</p><div class="row">${link('signin', 'I Have an Account')}</div>`
        : m.mode === 'forgot'
          ? html`${email}${err}${check}${go('Email me a reset link')}<p class="small muted u-m0">Set the new password from the email's link, then sign in here.</p><div class="row">${link('signin', 'Back to Sign In')}</div>`
          : m.mode === 'newpw'
            ? html`${pw('New password (8 or more characters)', 'new-password', true)}${err}${go('Save new password')}`
            : m.mode === 'wait'
              ? html`<p class="u-m0">We sent a confirmation email to <b>${m.email || ''}</b>. Type its code here, or tap its link and come back: ${APP_NAME} signs you in by itself. The code and link last ${minutesSaid(EMAIL_LINK_MIN)}.</p>${codeField(m)}<p class="small muted waitline u-m0" aria-live="polite">${m.busy ? 'Checking' : 'Waiting for the confirmation'}</p>${err}${check}<button type="button" class="btn fullw" data-act="acctWaitNow" ?disabled=${!!m.busy}>I Have Confirmed</button><div class="row">${link('signup', 'Use a Different Email')}</div>`
              : m.mode === 'where'
                ? html`<p class="u-m0">Where do you use ${APP_NAME}?</p><button type="button" class="btn primary fullw" data-act="acctWhere" data-v="app">The Home-Screen App</button><button type="button" class="btn fullw" data-act="acctWhere" data-v="here">Here in This Browser</button>`
                : html`<p class="u-m0">${marked(m.msg || '')}</p><button type="button" class="btn primary fullw" data-act="mCancel">OK</button>`;
  // The pages with a field, whose text only Cancel lets go of; the message page's OK goes back as Cancel does, and Where do you use Ironlog? is answered or closed.
  const cancel =
    m.mode === 'sent' || m.mode === 'where'
      ? nothing
      : html`<button type="button" class="btn fullw" data-act="mCancel">Cancel</button>`;
  const title = T[m.mode] || 'Account';
  return html`<div class="sheet" role="dialog" aria-modal="true" aria-label=${title}><div class="sheet-h"><h3>${title}</h3>${closeX()}</div>${testAcctLine(m.mode)}<form class="stack" id="acctForm" novalidate>${b}${cancel}</form></div>`;
}
