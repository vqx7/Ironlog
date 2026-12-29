/* The services the build's account script provides (scripts/cloud-supabase.js):
   accounts and sync (window.ironlogAuth) and problem reports
   (window.ironlogFeedback), which the Guide reads too. */

import { SECOND_MS } from './util';
import { log } from './storage';
import type { AcctUser, CloudDb } from './store';
import type { FbItem } from './modals';

/** The account service (window.ironlogAuth, scripts/cloud-supabase.js): who is signed in, the ways to sign in or out, the confirmation code, the password, deleting the account, and what an emailed link opened the page with. A request the account server checks for bots takes the bot check's token last (captcha.ts), absent when the check is off. */
interface AuthService {
  /** What an emailed link opened the page with: an error, or its kind (a sign-up's confirmation, a password reset). */
  landing?: { error?: string | undefined; type?: string | undefined } | null | undefined;
  user(): Promise<AcctUser | null>;
  signIn(email: string, password: string, captchaToken?: string): Promise<AcctUser | null>;
  /** confirm: the email must be confirmed before the account can sign in. */
  signUp(email: string, password: string, captchaToken?: string): Promise<{ confirm: boolean; user: AcctUser | null }>;
  verifyCode?: ((email: string, code: string) => Promise<AcctUser | null>) | undefined;
  resendCode?: ((email: string, captchaToken?: string) => Promise<unknown>) | undefined;
  signOut(): Promise<unknown>;
  resetPassword(email: string, captchaToken?: string): Promise<unknown>;
  updatePassword(password: string): Promise<unknown>;
  /** Absent in the preview, where the app offers no Delete my account. */
  deleteAccount?: (() => Promise<unknown>) | undefined;
  /** This browser is where the app is used: let it sync. */
  release?: (() => void) | undefined;
  /** Whether the sign-in this phone had is gone without the phone signing out: the server refused it. True once. */
  refused?: (() => boolean) | undefined;
  /** Calls back on every sign-in change: the event's name and who is signed in after it. */
  onChange(cb: (ev: string, user: AcctUser | null) => void): void;
}

/** A problem report as the report service sends it, with the key made on the phone that lets the table refuse it sent twice. */
export interface Report {
  category: string;
  message: string;
  reply_to: string | null;
  screenshot: string | null;
  context: unknown;
  client_id: string;
}

/** The report service (window.ironlogFeedback): sending a report, whether this account reads them, and the owner's inbox. */
interface ReportService {
  send(fb: Report): Promise<unknown>;
  isReader?: (() => Promise<boolean>) | undefined;
  inbox?: ((limit: number) => Promise<FbItem[]>) | undefined;
}

/* The codes the errors of the services carry and the app reads: the
   account's (scripts/cloud-supabase.js, its friendly() and its own throws,
   with Supabase's email_not_confirmed passed through as Supabase names it),
   and a request's own timeout. One list, so a code the app compares against
   is one a service gives. */
/** Every error code the app reads. */
const SERVICE_CODES = [
  'bad_code',
  'breached',
  'denied',
  'email_not_confirmed',
  'error',
  'gone',
  'limit',
  'no_code',
  'not_deployed',
  'not_set_up',
  'offline',
  'revoked',
  'signin',
  'timeout',
  'wait'
] as const;
/** An error code the app reads. */
type ServiceCode = (typeof SERVICE_CODES)[number];
const KNOWN: ReadonlySet<string> = new Set(SERVICE_CODES);
/** An error's code when it is one the app reads, else null (a code no service listed gives, or no code). */
export function codeOf(e: unknown): ServiceCode | null {
  const c = e && typeof e === 'object' && 'code' in e ? e.code : null;
  return typeof c === 'string' && KNOWN.has(c) ? SERVICE_CODES.find(k => k === c) || null : null;
}
/** A promise, or a timeout error after ms; a failure that comes after the timeout is logged under `area`, so a slow one keeps its own reason. */
export function withTimeout<T>(pr: Promise<T>, ms: number, area: string): Promise<T> {
  let t: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    pr.finally(() => {
      clearTimeout(t);
    }),
    new Promise<never>((_, rej) => {
      t = setTimeout(() => {
        /* What asked goes on as for a dropped connection, but the request may still fail with a reason of its own
           (refused, the copy full), which a timeout alone would hide. */
        pr.catch((e: unknown) => {
          log(area, e);
        });
        rej({ code: 'timeout', message: `Timed out: no answer in ${ms / SECOND_MS} s` });
      }, ms);
    })
  ]);
}
/** Whether an error says by itself that the network did not carry a request: no answer in time, or a request that
    could not be made (the account code's `offline`, the browser's own words). Read from the error alone, never from
    whether the phone says it is online, so a fault met while offline is still one. */
function noSignal(e: unknown): boolean {
  const c = codeOf(e);
  if (c === 'timeout' || c === 'offline') return true;
  return noSignalSaid(String(e && typeof e === 'object' && 'message' in e ? e.message : e));
}
/** Whether an error's words are the network's (the account code's, a timeout's, the browser's): how a line of the
    phone's error log, kept as words, is read. */
export function noSignalSaid(m: string): boolean {
  return /no answer in|unavailable|offline|No connection|Failed to fetch|NetworkError|Load failed/i.test(m);
}
/** Whether an error is the network's, not the app's: a request the network did not carry (above), the phone offline,
    or a sign-in refused or gone. The rows stop for this visit on any other error (rows.ts), and the app's error log
    sends only the others (errlog.ts). */
export function netFault(e: unknown): boolean {
  const c = codeOf(e);
  if (c === 'revoked' || c === 'gone') return true;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  return noSignal(e);
}
/** An error's message, or the words given when it has none. */
export function said(e: unknown, or: string): string {
  const m = e && typeof e === 'object' && 'message' in e ? e.message : null;
  return typeof m === 'string' && m ? m : or;
}

declare global {
  interface Window {
    /** The account service, where the build has one. */
    ironlogAuth?: AuthService | undefined;
    /** The report service, where the build has one. */
    ironlogFeedback?: ReportService | undefined;
    /** The account backend's handle for the sync (scripts/cloud-supabase.js): the account's store and who is signed in; null when signed out. */
    ironlogCloud?:
      | (() => Promise<{ db?: CloudDb | null | undefined; userId?: unknown } | null | undefined>)
      | undefined;
  }
}

/** What an account's email is for, said the same wherever it is asked for or explained. */
export const EMAIL_FOR = 'signs you in and gets the answer when you report a problem';
/** Who sends the account's emails, and so sees the address (SUPABASE.md, Sender). */
export const EMAIL_SENDER = 'Resend, an email service, sends the sign-in emails and sees the address.';
/** Where a problem report goes, the email with it (supabase/functions/feedback-to-issue). */
export const REPORT_KEPT = 'A report you send is kept, with your email, in a private GitHub repository.';

/* The build's cloud script defines window.ironlogAuth when a backend is
   configured; in the plain source file there is none, and nothing below
   shows. An account is optional: without one the app works
   on this device alone. */
/** The account service, or null where there is none. */
export const AUTH = () =>
  window.ironlogAuth && typeof window.ironlogAuth.user === 'function' ? window.ironlogAuth : null;

/** The report service, or null where there is none (the plain source file copies a report as text instead). */
export const FB = () =>
  window.ironlogFeedback && typeof window.ironlogFeedback.send === 'function' ? window.ironlogFeedback : null;
