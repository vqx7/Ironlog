// The account the page scripts sign in to: its rows (tests/pageaccount.js), every page signed in as 'u1'.
const { pageAccount } = require('../pageaccount');
const account = pageAccount();
/** The account's reads held for `ms`, from now. */
const slowReads = ms => { account.holdReads(); setTimeout(account.releaseReads, ms); };
module.exports = { account, slowReads, cloudSetup: account.setup('u1'), wait: ms => new Promise(r => setTimeout(r, ms)) };
