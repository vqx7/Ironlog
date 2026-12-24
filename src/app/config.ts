/* The values that name and identify the app, each defined once.
   Everything that shows the name, the version or the site reads them from
   here: the screens, the page title and heading (written by scripts/join.js),
   the installed app's manifest and home-screen label (scripts/build.js) and
   the account script's messages. tests/hygiene.js fails when any of them is
   typed anywhere else.

   STORAGE_ID is here too, but it is an identifier, not the name: every
   storage key, cache and backup mark is built from it, and it never changes
   when the name does (see below). */

declare global {
  interface Window {
    IRONLOG_APP?: boolean;
    IRONLOG_ENV?: string;
  }
}

/** The identifier in every storage key, cache name and backup file:
    "ironlog.v1", the undo database, the sign-in slot, the caches, and the
    backup's {app:"ironlog"} mark. NEVER change it, whatever the app is called:
    a phone looks for its log under this exact key, and a different one would
    leave every saved log behind. It is here so it is typed once. */
export const STORAGE_ID = 'ironlog';

/** The app's name, as people see it. */
export const APP_NAME = 'Ironlog';

/** The start of an exported file's name ("ironlog-backup-2026-10-16.json"),
    which a lifter sees in Files, so it follows the name. */
export const FILE_PREFIX = APP_NAME.toLowerCase().replace(/[^a-z0-9]+/g, '-');

/** The test build's name and its home-screen label. */
export const PREVIEW_NAME = `${APP_NAME} Preview`;
export const PREVIEW_LABEL = 'Preview';

/** The logo's wordmark: the dumbbell mark is the first letter, the rest
    is set as text. A new name needs a new wordmark, so tests/hygiene.js checks
    the three still spell APP_NAME. `strong` is set in the ink colour at full
    weight, `light` in the muted colour (.ob-logo in the styles). */
export const WORDMARK = { mark: 'I', strong: 'ron', light: 'log' } as const;

/** The dark theme's page colour, typed once: the style sheet's --bg in dark mode, the installed app's
    splash and status bar, and the status bar's when the page's cannot be read. */
export const DARK_BG = '#08090b';

/** The version people see (V, 2026-10-16): 2.0 from build r49, the minor
    number up by one for each release merged, the major number for a large change,
    and a third number for a small release put in before the next minor one. */
export const DISPLAY_VERSION = '2.95.7';

/** The build: shown beside the version in Diagnostics, problem reports and
    backups, so a report is matched to the exact code; also names the service
    worker's cache. Bump it for every published build (CLAUDE.md, Releasing).
    Problem reports and Copy diagnostics carry it as `build` and the version
    people see as `version`; a backup keeps it under `version`, as every
    build before r49 wrote backups, so old and new backups read the same. */
export const APP_VERSION = '2026.12.23-r151';

/** The copyright line, in Settings beside the version and in the README (item 94; V, 2026-12-21: "VS" until he gives
    his full legal name). */
export const COPYRIGHT = '© 2026 VS';

/** Version and build together, for Diagnostics and the recovery screen. */
export const VERSION_LINE = `${DISPLAY_VERSION} (build ${APP_VERSION})`;

/** Where the app is published, for the install steps when the page is opened
    from a file; a page on the web reads its own address instead. */
export const SITE_HOST = 'ironapp.org';
export const SITE_DIR_FALLBACK = '/Ironlog';
/** Where a pull request's preview is published: a repository and an address of its own, off the live site's, so code
    nobody has merged shares neither the live app's storage nor its name. The page left where the preview was links here. */
export const PREVIEW_AT = 'https://vqx7.github.io/ironlog-preview/';

/* Outside addresses and library versions (from the outside review V
   brought): each is defined here once. The page's library loader and fonts
   read them through scripts/join.js's placeholders, the style sheet's font
   names the same way, scripts/build.js for the installed app's own copies,
   its Content Security Policy and its license list, and the account script
   through the build's placeholders. tests/hygiene.js fails on any of them
   typed anywhere else, and on a version that differs from the one
   package.json pins. */

/** The public CDNs the page falls back to. */
const CDNJS = 'https://cdnjs.cloudflare.com/ajax/libs';
const JSDELIVR = 'https://cdn.jsdelivr.net/npm';
const UNPKG = 'https://unpkg.com';

/** The library versions, as package.json pins them; the installed app ships
    that package's own file. */
export const CHART_VERSION = '4.4.1';
export const SORTABLE_VERSION = '1.15.2';
export const THREE_VERSION = '0.159.0';

/** Where the page loads SortableJS (drag to reorder) and Chart.js from, tried
    in turn; the installed app tries its own copy first (scripts/build.js). */
export const SORTABLE_URLS: readonly string[] = [
  `${CDNJS}/Sortable/${SORTABLE_VERSION}/Sortable.min.js`,
  `${JSDELIVR}/sortablejs@${SORTABLE_VERSION}/Sortable.min.js`
];
export const CHART_URLS: readonly string[] = [
  `${CDNJS}/Chart.js/${CHART_VERSION}/chart.umd.min.js`,
  `${CDNJS}/Chart.js/${CHART_VERSION}/chart.umd.js`,
  `${JSDELIVR}/chart.js@${CHART_VERSION}/dist/chart.umd.js`
];

/** The two typefaces: the display face for headings and big numbers,
    the body face for everything else, and the weights the page uses of each.
    The page asks Google Fonts for them; the installed app ships the same
    weights from the @fontsource packages (scripts/build.js). */
export const FONT_DISPLAY = 'Big Shoulders Display';
export const FONT_DISPLAY_WEIGHTS = '600;700;800';
export const FONT_BODY = 'Hanken Grotesk';
export const FONT_BODY_WEIGHTS = '400;500;600;700';
/** Google Fonts: the style sheet's origin, the font files' origin, and the
    style sheet for the two faces above. */
export const FONTS_ORIGIN = 'https://fonts.googleapis.com';
export const FONT_FILES_ORIGIN = 'https://fonts.gstatic.com';
export const FONTS_CSS = `${FONTS_ORIGIN}/css2?family=${FONT_DISPLAY.replace(/ /g, '+')}:wght@${FONT_DISPLAY_WEIGHTS}&family=${FONT_BODY.replace(/ /g, '+')}:wght@${FONT_BODY_WEIGHTS}&display=swap`;

/** The How-to videos link of a lift: a YouTube search, to which only the
    lift's name is added (src/app/sheetslift.ts). */
export const HOWTO_SEARCH = 'https://www.youtube.com/results?search_query=';

/** Have I Been Pwned's password range service, which the account
    script asks before an account takes a password; the installed app's
    Content Security Policy allows it. */
export const HIBP_ORIGIN = 'https://api.pwnedpasswords.com';

/** three.js for the 3D body. The installed app ships its own copy and
    loads only that: its Content Security Policy allows script from this site
    alone (scripts/build.js), so the public CDNs could never load there and
    would only add failures to the error log. The source page loads from the
    CDNs. */
const THREE_CDN = [
  `${JSDELIVR}/three@${THREE_VERSION}/build/three.module.min.js`,
  `${UNPKG}/three@${THREE_VERSION}/build/three.module.min.js`
];
/** The addresses map3dLoad tries in turn: the installed app's own copy, or the CDNs. */
export const THREE_URLS: readonly string[] =
  typeof window !== 'undefined' && window.IRONLOG_APP ? ['./vendor/three.module.min.js'] : THREE_CDN;

/** How long a sign-in code, a confirmation link and a reset link from the account last, in minutes: Supabase's Email OTP
    Expiration, 3600 seconds unless changed (Authentication > Sign In / Providers > Email; OWNER.md E3 has V confirm
    it). The screens that send one say it (V, walkthrough item 90). */
export const EMAIL_LINK_MIN = 60;

/** How long a request to the account server may go without an answer
    before it is given up, in milliseconds. One limit for every such request:
    the sync's, the sign-in's and a problem report's, and every request the
    account library makes itself, whose token refresh every later call waits
    behind (scripts/cloud-supabase.js reads it through the build's
    placeholder). */
export const NET_MS = 20000;

/** The clean daily checks every device of an account needs, each on a day of its own, before the account switches by
    itself to letting its rows decide (V, 2026-11-25 and 2026-11-27): three on the live app; none on the preview, so the
    switch and Switch back can be tried there in one sitting with a copy of a log. */
export const CLEAN_DAYS: Readonly<Record<'live' | 'preview', number>> = { live: 3, preview: 0 };

/** The display modes only an installed copy of the app opens in, as one line of words: the app's (env.ts isStandalone)
    and the account script's reading of where it runs (scripts/cloud-supabase.js, through the build's placeholder),
    so the two never disagree on whether this copy is the installed app. */
export const INSTALLED_MODES = 'standalone minimal-ui window-controls-overlay';

/** Where a report's ticket lives: the Inbox links a report to its ticket
    only when the address starts here (a report's fields are written by
    whoever sent it, so any other address is not linked; FEEDBACK.md). */
export const TICKETS_AT = 'https://github.com/';

/** GitHub's API, read by the daily operations check (scripts/operations.js) for the runs, backups and pull requests;
    never by the app. */
export const GITHUB_API = 'https://api.github.com/';

/** The sign-up bot check: the public site key of a Cloudflare Turnstile widget made for the
    site, which Supabase Auth checks once its CAPTCHA protection is on (OWNER.md, E1). It is public by design, like
    the Supabase publishable key; the widget's secret key goes only into Supabase. Empty, the check is off: nothing
    loads, the account sheet draws no check, and its requests carry no token. Set, the account sheet draws the check
    and sends its token, and the installed app's Content Security Policy allows Turnstile's site (scripts/build.js). */
export const TURNSTILE_SITE_KEY = '';

/** Turnstile's site: the installed app's policy allows script and frames from it only when the key is set. */
export const TURNSTILE_ORIGIN = 'https://challenges.cloudflare.com';

/** Turnstile's script, loaded by the account sheet the first time it opens with the key set, drawn by the app. */
export const TURNSTILE_URL = `${TURNSTILE_ORIGIN}/turnstile/v0/api.js?render=explicit`;
