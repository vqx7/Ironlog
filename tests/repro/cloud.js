// The account the page scripts sign in to: its rows (tests/pageaccount.js), every page signed in as 'u1'.
const { pageAccount } = require('../pageaccount');
const account = pageAccount();
/** The account's reads held for `ms`, from now. */
const slowReads = ms => { account.holdReads(); setTimeout(account.releaseReads, ms); };
/** Waits until each phone has finished its first sync, however slow the machine: an edit made before it is no edit on an account. */
const ready = (...phones) => Promise.all(phones.map(P => P.page.waitForFunction(() => { const c = window.__ironlog.cloudState(); return c.on && c.status === 'synced'; }, null, { timeout: 30000 })));
module.exports = { account, slowReads, ready, cloudSetup: account.setup('u1'), wait: ms => new Promise(r => setTimeout(r, ms)) };
