// Data-integrity scenarios from the r14 review. Each script in tests/repro/
// reproduces one way data used to be lost, duplicated or injected, and prints
// what happened. This runner checks that output against the correct outcome.
const { execFile } = require('child_process');
const path = require('path');

const CASES = [
  ['flush_race', [/A after flush: \[ 's0', 's1', 's2', 'sB' \]/, /cloud chunk: \[ 's0', 's1', 's2', 'sB' \]/], 'edit logged during a sync read survives'],
  ['skew', [/A after pull: \[ 'sA', 'sB' \]/, /B after pull: \[ 'sA', 'sA2', 'sB' \]/], 'a device with a slow clock does not lose sessions'],
  ['unreadable_wipe', [/cloud after: \{"sessions":\["s1","s2"\],"routine":"My routine"\}/], 'unreadable local save never wipes the cloud copy'],
  ['undo_stale', [/after reload: \[ 'old@2026-09-18', '[^']+@2026-09-20' \]/], 'Undo keeps sessions logged after the delete'],
  ['multitab', [/after B edit: \[ 'sA' \]/, /fresh tab after A closed, sessions: \[ 'sA' \]/], 'two tabs merge instead of overwriting'],
  ['edit_deleted_local', [/after reload: \[ 'S:edited' \]/], 'saving an edit of a deleted session keeps it'],
  ['edit_vs_delete', [/"sessions":\["S:edited on B"\]/], 'edit on one device beats delete on another'],
  ['xss', [/errors \[\]/], 'no markup injected through ids', out => !/"nodes":\["/.test(out) && !/"fired":\[\d/.test(out)],
  ['xss_draft', [/\{ node: false, fired: 0 \}/], 'no markup injected through the draft'],
  ['proto', [/errors \[\]/], 'ids named after Object properties are safe', out => !/"crash":true/.test(out)],
  ['proto2', [/ctorOnly today:false dash:false history:false \[\]/, /ctorViaUI today:false dash:false history:false \[\]/], '"constructor" as an exercise id breaks nothing'],
  ['firstlink', [/B has myEx: true/], 'first sync keeps custom exercises from both sides'],
  ['dup_move', [/^A \[ 'S@2026-09-18:B note' \]$/m, /^B after reload \[ 'S@2026-09-18:B note' \]$/m], 'one id never shows as two sessions'],
  ['core_growth', [/session chunk in cloud: true/], 'an oversized document does not block the others'],
  ['bignum', [/stored bw: \[ 80, 400 \]/], 'absurd body numbers are capped', out => !/"crash":true/.test(out) && !/"bad":\["/.test(out)],
  ['undo_kinds', [/"afterEraseUndo":"a,b"/, /"afterImportUndo":"a,b"/, /"afterDeleteUndo":"a,b","bwKept":true,"trashA":false/, /errors \[\]/], 'Undo reverses erase, import and delete, and nothing else'],
  ['quota_once', [/stored done sets: 2/], 'saving resumes after a storage error'],
  ['unreadable_full', [/stored unchanged: true/, /menu: .*Not saving/], 'an unreadable save whose copy aside fails is never written over (r64, the r63 audit A-2)'],
  // The one review of 2.84 to 2.88 (REV49), its scripts (tests/repro/phone.js), each failing on the build it was found on.
  ['db_noopen', [/ALL PASS/], "the log's database failing to open at a start: the app opens on the older copy and says so (REV49-4, NEW-301)", null, ['-', 'fail']],
  ['db_noopen', [/ALL PASS/], "the same once the old save is let go: no Set Up screen as for a new phone (REV49-4)", null, ['-', 'fail-late']],
  ['db_noopen', [/ALL PASS/], "the log's database never answering: the app still starts, and says so (REV49-4)", null, ['-', 'hang']],
  ['ls_gone', [/ALL PASS/], 'localStorage cleared, the database kept: what is saved after is there after a reopen, twice (REV49-2)', null, ['-', 'twice']],
  ['ls_gone_account', [/ALL PASS/], 'the same signed in: the account keeps it too (REV49-2)'],
  ['tabs_dropped_write', [/ALL PASS/], "two tabs, one whose database write was dropped: the other tab's session stays (REV49-5)"],
  ['errlog_start', [/ALL PASS/], 'an error while the start waits for the database keeps the error log as it was (REV49-9)'],
  ['refused_then_named', [/ALL PASS/], 'a workout finished while the phone refused the save, then a setting saved: the workout is on the phone (REV49-1)'],
  ['refused_then_named', [/ALL PASS/], 'the same with the next workout started and a set ticked (REV49-1)', null, ['-', 'workout']],
  ['refused_then_named', [/ALL PASS/], 'the same with the phone full again as the page is hidden: Not saving, and the workout written once there is room (REV49-1)', null, ['-', 'hidefull']],
  ['refused_then_named_account', [/ALL PASS/], 'the same signed in: the account keeps the workout (REV49-1)'],
  ['check_says', [/ALL PASS/], 'a change that touches a document it did not name fails a suite that reads no page errors (REV49-10)'],
];

function run(name, args = []) {
  return new Promise(res => execFile('node', [path.join(__dirname, 'repro', name + '.js'), ...args], { timeout: 180000, cwd: path.join(__dirname, '..') },
    (err, stdout, stderr) => res({ err, out: stdout + stderr })));
}

(async () => {
  let fail = 0;
  // Two at a time keeps the whole suite quick without starving the timers the
  // sync scenarios depend on.
  for (let i = 0; i < CASES.length; i += 2) {
    const batch = CASES.slice(i, i + 2);
    const results = await Promise.all(batch.map(c => run(c[0], c[4])));
    batch.forEach(([name, pats, what, extra], k) => {
      const { err, out } = results[k];
      const good = !err && pats.every(p => p.test(out)) && (!extra || extra(out));
      if (good) console.log('ok  ', name, '-', what);
      // The script's last lines on the FAIL line itself, so the run's summary and GitHub's annotations carry them.
      else { fail++; console.log('FAIL', name, '-', what, '::', out.split('\n').filter(Boolean).slice(-8).join(' | ')); }
    });
  }
  console.log(fail ? `${fail} FAILED` : 'ALL PASS');
  process.exit(fail ? 1 : 0);
})();
