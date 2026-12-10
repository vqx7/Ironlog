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
  ['db_noopen', [/ALL PASS/], "the log's database never answering: the page says the log is opening, and to close and reopen the app if that stays; the next visit opens it (REV49-4, RC50-1)", null, ['-', 'hang']],
  ['ls_gone', [/ALL PASS/], 'localStorage cleared, the database kept: what is saved after is there after a reopen, twice (REV49-2)', null, ['-', 'twice']],
  ['ls_gone_account', [/ALL PASS/], 'the same signed in: the account keeps it too (REV49-2)'],
  ['tabs_dropped_write', [/ALL PASS/], "two tabs, one whose database write was dropped: the other tab's session stays (REV49-5)"],
  ['errlog_start', [/ALL PASS/], 'an error while the start waits for the database keeps the error log as it was (REV49-9)'],
  ['refused_then_named', [/ALL PASS/], 'a workout finished while the phone refused the save, then a setting saved: the workout is on the phone (REV49-1)'],
  ['refused_then_named', [/ALL PASS/], 'the same with the next workout started and a set ticked (REV49-1)', null, ['-', 'workout']],
  ['refused_then_named', [/ALL PASS/], 'the same with the phone full again as the page is hidden: Not saving, and the workout written once there is room (REV49-1)', null, ['-', 'hidefull']],
  ['refused_then_named_account', [/ALL PASS/], 'the same signed in: the account keeps the workout (REV49-1)'],
  ['check_says', [/ALL PASS/], 'a change that touches a document it did not name fails a suite that reads no page errors (REV49-10)'],
  // The recheck of the fixes (RC50), its scripts (tests/repro/fault.js, tests/sim.js), each failing on the build it was found on.
  ['slow_open_workout', [/ALL PASS/], "the log's database slow to open with a workout in progress: the page waits for it, and the workout is whole (RC50-1)", null, ['-', '6000', 'later']],
  ['slow_open_workout', [/ALL PASS/], "the log's database never answering with a workout in progress: closed and reopened, the workout is whole (RC50-1)", null, ['-', 'hang', 'week1']],
  ['slow_open_finished', [/ALL PASS/], "the database not opening after a workout was finished: the session is in History at the next start (RC50-1)", null, ['-', 'fail', 'later']],
  ['away_empty_start', [/ALL PASS/], 'a visit whose log did not open, a workout begun there: nothing of it stands for the log at the next start (RC50-2)', null, ['-', 'fail', 'workout']],
  ['away_two_tabs', [/ALL PASS/], 'a visit whose log did not open beside a tab whose log did: the other tab loses nothing (RC50-2)', null, ['-', 'fail']],
  ['tabs_same_number', [/ALL PASS/], "two tabs writing at one moment, one's database write dropped: its corrections are written again and kept (RC50-3)", null, ['-', 'edit']],
  ['away_no_wal', [/ALL PASS/], 'a visit whose log did not open, with no write-ahead copy: it is read as one, and writes nothing (RC50-4)'],
  ['away_unsent', [/ALL PASS/], 'changes made with no signal, then a visit whose log did not open: kept, and sent once the log opens, the rows deciding (RC50-1)', null, ['-', 'rows', 'later']],
  ['away_unsent2', [/ALL PASS/], 'a session deleted, a setting and a routine changed with no signal, then a visit whose log did not open: all kept (RC50-1)', null, ['-', 'documents', 'later']],
  ['away_workout', [/ALL PASS/], 'sets ticked with no signal, then a visit whose log did not open: the sets are in the workout at the next start (RC50-1)', null, ['-', 'documents', 'week1', 'none']],
  ['away_finished', [/ALL PASS/], 'a workout finished with no signal, then a visit whose log did not open: the session is kept, the rows deciding (RC50-1)', null, ['-', 'rows', 'later']],
  ['away_phantom_device', [/ALL PASS/], 'a visit whose log did not open adds no device to the account (RC50-4)', null, ['-', 'away']],
  ['menu_after_hide', [/ALL PASS/], 'a refused save written whole as the page is hidden: the menu no longer says Not saving (RC50-5)'],
  ['lookscope', [/ALL PASS/], "a correction made as another tab's save is joined, after a change that named its documents: it keeps its own edit time and beats an earlier edit on another phone (RC50-6)", null, ['-', 'named', 'documents', 'unheard']],
  ['lookscope', [/ALL PASS/], 'the same, the rows deciding (RC50-6)', null, ['-', 'named', 'rows', 'unheard']],
  ['rows_typed', [/ALL PASS/], 'the rows deciding, a number typed as the rows are read keeps its own edit time and beats an earlier edit on another phone (RC51-4)', null, ['-', 'typed', 'rows']],
  // The last recheck (RC51), its scripts, each failing on 9f6e948 (the stack it checked).
  ['away_park', [/ALL PASS/], 'updated mid-workout, a visit whose log did not open: nothing can be set aside there, and the workout finished later keeps its sets (RC51-1)', null, ['-', 'finish2']],
  ['slow_text', [/ALL PASS/], "a slow open that then works: the waiting line goes once the page is drawn (RC51-2)", null, ['-', '6000']],
  ['tab_dbgone', [/ALL PASS/], "two tabs, one whose database connection is lost: it says its log did not open, and the phone keeps what was saved (RC51-3)"],
  ['tab_dbgone_acct', [/ALL PASS/], 'the same signed in: the log and the account agree, no older copy sent over a newer one (RC51-3)'],
  ['away_undo', [/ALL PASS/], "a visit whose log did not open takes no Undo: the next start still offers the step made before it (RC51-5)"],
  ['away_words', [/ALL PASS/], 'a visit whose log did not open says so, with no screen saying it is saved and no backup of an older copy (RC51-6)', null, ['-', 'acct']],
  // The recheck of the third round (RC52), its scripts, each failing on 260d313 (the stack it checked).
  ['lost_pass', [/ALL PASS/], "the rows deciding, a tab coming back whose log cannot be read sends nothing: the other tab's correction and session stay everywhere (RC52-1)"],
  ['lost_workout', [/ALL PASS/], "the same with a workout ticked in the other tab: its sets stay (RC52-1)"],
  ['lost_inflight', [/ALL PASS/], 'the same with 30 sessions logged in the other tab: none deleted (RC52-1)', null, ['-', 'lost']],
  ['lost_pass_read', [/ALL PASS/], "a tab coming back whose read of the other tab's documents succeeds sends nothing decided before it is in (RC52-3)", null, ['-', 'control']],
  ['lost_keys', [/ALL PASS/], 'under the line, the keyboard reaches nothing: no workout is set aside there (RC52-2)'],
  // The recheck of RC52's fixes (RC53), its script, failing on 82f107b (the stack it checked).
  ['tidy_consumes', [/ALL PASS/], "two tabs, one tidying the write-ahead copy before it hears the other's save: the session logged there stays in both tabs and on the phone (RC53-1)", null, ['-', 'local']],
  ['tidy_consumes', [/ALL PASS/], 'the same with the rows deciding: the account keeps it too (RC53-1)', null, ['-', 'rows']],
  ['tidy_consumes', [/ALL PASS/], 'the same with the documents deciding (RC53-1)', null, ['-', 'docs']],
  ['tidy_consumes', [/ALL PASS/], 'the same with the session already in the account: never deleted there (RC53-1)', null, ['-', 'rows', 'sent']],
  // Found building RC53-1's fix (NEW-305), failing on 8ccd38a.
  ['bulk_consumes', [/ALL PASS/], "two tabs, one's write too long for localStorage going to the database alone while the other logs a session: both kept (NEW-305)", null, ['-', 'local']],
  ['bulk_consumes', [/ALL PASS/], 'the same with the rows deciding: the account keeps both (NEW-305)', null, ['-', 'rows']],
  ['bulk_consumes', [/ALL PASS/], 'the same with the documents deciding (NEW-305)', null, ['-', 'docs']],
  ['bulk_consumes', [/ALL PASS/], 'with no room even for the smaller copy: the save says it is not saving, and nothing is lost (NEW-305)', null, ['-', 'local', 'noroom']],
  // Found reading RC53's report (NEW-306), failing on 8ccd38a and on the live app's build, r130.
  ['flush_unheard', [/ALL PASS/], "two tabs, the documents deciding: what a send took in from the account is written with the other tab's session joined, never over it (NEW-306)", null, ['-', 'docs']],
  ['flush_unheard', [/ALL PASS/], 'the same with the log one text in localStorage, as the live app keeps it (NEW-306)', null, ['-', 'docs', 'nodb']],
  ['flush_unheard', [/ALL PASS/], "the same with the rows deciding, the account answering the send with another phone's later copy (NEW-306, a control: it held before)", null, ['-', 'rows']],
  // Found by the recheck's walk, seed 30 (NEW-307), failing on 8ccd38a with the rows deciding.
  ['notes_before_log', [/ALL PASS/], "a tab coming back behind the other tab's saves, corrected there before its read is in: the later correction is kept, and the other tab's session (NEW-307)", null, ['-', 'rows']],
  ['notes_before_log', [/ALL PASS/], "the same with the documents deciding (NEW-307; held on 8ccd38a, failed with NEW-306's join alone)", null, ['-', 'docs']],
  // Found by the same walks once NEW-307 was fixed (NEW-308), failing on 8ccd38a and with markEdit taken out of saveNow's wait.
  ['notes_before_log', [/ALL PASS/], 'the same, tab A hidden again before its read is in and s1 corrected after in tab B: the later correction is kept (NEW-308)', null, ['-', 'rows', 'hide']],
  ['notes_before_log', [/ALL PASS/], 'the same with the documents deciding (NEW-308)', null, ['-', 'docs', 'hide']],
  // The recheck's walks of two tabs, one going to the background and back, the write-ahead copy small (RC53-2): 9 of seeds 1 to 60 fail on 8ccd38a, and seeds 135, 136, 161 and 167 before NEW-308.
  ['tabs_walk', [/ALL PASS/], 'sixty walks of two tabs, one hidden and shown, the copy tidied often: every session and the last note typed kept (RC53-2)', null, ['-', '1', '60']],
  ['tabs_walk', [/ALL PASS/], 'forty more, seeds 130 to 169 (RC53-2, NEW-308)', null, ['-', '130', '40']],
  // The recheck of those fixes (RC54), its scripts, each failing on 411a35d.
  ['stale_pass', [/ALL PASS/], "the rows deciding, a tab coming back behind with its send on its way: the other tab's last correction, not yet sent, is kept everywhere (RC54-1)", null, ['-', 'hears', 'inflight', 'filled']],
  ['stale_pass', [/ALL PASS/], 'the same with another phone correcting it in between, the last correction made with no signal (RC54-1)', null, ['-', 'hears', 'phone', 'filled']],
  ['stale_pass', [/ALL PASS/], 'the same with the coming-back tab hearing none of the storage events it missed (RC54-4)', null, ['-', 'deaf', 'inflight', 'filled']],
  ['bulk_refused', [/ALL PASS/], 'a write too long for localStorage that the database refuses keeps the saves before it (RC54-2)', null, ['-', 'one']],
  ['bulk_refused', [/ALL PASS/], 'the same with the page closed while that write is on its way (RC54-2)', null, ['-', 'kill']],
  ['bulk_early', [/ALL PASS/], "a read begun as a tab comes back, the other tab's long write made at that moment: its sessions stay in both tabs (RC54-3)"],
  ['join_stamp', [/ALL PASS/], "the documents deciding: what a send took in is no edit made here, so the other tab's later correction is kept (RC54-5)", null, ['-', 'phone']],
  ['join_stamp', [/ALL PASS/], "the same with a send on its way across a switch between tabs (RC54-5)", null, ['-', 'tabs']],
  ['tabs_walk', [/ALL PASS/], 'the walk of seed 1173: saves made while a read is under way have their notes written (RC54-6)', null, ['-', '1173', '1']],
  ['pingpong', [/ALL PASS/], 'two running tabs that hold the same sessions in another order stop saving (RC54-7)', null, ['-', 'local']],
  ['pingpong', [/ALL PASS/], 'the same signed in with the rows deciding: what is done reaches the account (RC54-7)', null, ['-', 'rows']],
  ['pingpong', [/ALL PASS/], 'the same with the documents deciding (RC54-7)', null, ['-', 'docs']],
  ['stale_pull', [/ALL PASS/], "the documents deciding, a pull slow to answer while the other tab saves to the account: nothing of that tab's undone (RC54-8)", null, ['-', 'slow']],
  // The recheck of those fixes (RC55), its scripts, each failing on 0e3a7e4.
  ['flush_stale_frozen', [/ALL PASS/], "the documents deciding, a send's read answered before the other tab saved and delivered after: both tabs' corrections stay (RC55-1)", null, ['-', 'hears', 'vis', 'toA']],
  ['flush_stale_frozen', [/ALL PASS/], 'the same with the tab hearing none of the events it missed (RC55-1)', null, ['-', 'deaf', 'vis', 'toA']],
  ['flush_stale', [/ALL PASS/], 'the same with both tabs running (RC55-1)'],
  ['pull_thrice', [/ALL PASS/], "a pull overtaken three times by the other tab's saves takes nothing in (RC55-2)", null, ['-', '3']],
  ['notes_clobber', [/ALL PASS/], "a send's answer arriving before the tab is shown leaves the other tab's notes as they were (RC55-3)", null, ['-', 'answer', 'deaf=1']],
  ['bulk_early_tap', [/ALL PASS/], 'a correction made while a read is under way never goes over a long write the other tab made (RC55-4)', null, ['-', 'tap']],
  // The same read where a workout finished on another phone is read in (sessionFromCloud): it holds on every build.
  ['session_stale', [/ALL PASS/], "a workout finished on another phone, read in while the other tab saves: that tab's correction and every set stay (RC55-1)", null, ['-', 'hears']],
  ['session_stale', [/ALL PASS/], 'the same with the tab hearing none of the events it missed (RC55-1)', null, ['-', 'deaf']],
  // The paced walks (tests/repro/paced_walk.js), with requests slower than a database read: these seeds fail on 0e3a7e4.
  ['paced_walk', [/ALL PASS/], 'the documents deciding, walk seed 1: the setting given last stays (RC55-5)', null, ['-', 'docs', '1', '1', 'lat=60']],
  ['paced_walk', [/ALL PASS/], 'the documents deciding, walk seed 8: the note typed last stays (RC55-1)', null, ['-', 'docs', '8', '1', 'lat=60']],
  ['paced_walk', [/ALL PASS/], 'the rows deciding, walk seeds 80 and 137: a session restored after the other tab deleted it stays (NEW-309)', null, ['-', 'rows', '80', '1', 'lat=60']],
  ['paced_walk', [/ALL PASS/], 'the same, walk seed 137 (NEW-309)', null, ['-', 'rows', '137', '1', 'lat=60']],
  // lat=0: each request answered before a read of the other tab's documents from the database ends, as a large log's
  // whole read can take longer than a request. These seeds fail on 0e3a7e4 (and on c690a20), and pass on the live 2.81,
  // whose log is read at once: a send or a pull made while that read was under way worked on a log behind (NEW-310).
  ['paced_walk', [/ALL PASS/], 'the documents deciding, a session restored in one tab after the other deleted it stays restored (NEW-310)', null, ['-', 'docs', '28', '1']],
  ['paced_walk', [/ALL PASS/], 'the same, walk seed 100 (NEW-310)', null, ['-', 'docs', '100', '1']],
  ['paced_walk', [/ALL PASS/], 'the documents deciding, a session deleted stays deleted (NEW-310)', null, ['-', 'docs', '95', '1']],
  ['paced_walk', [/ALL PASS/], 'the documents deciding, a workout finished in one tab is closed in both, its sets once (NEW-310)', null, ['-', 'docs', '82', '1']],
  ['paced_walk', [/ALL PASS/], 'the same, walk seed 127 (NEW-310)', null, ['-', 'docs', '127', '1']],
  ['paced_walk', [/ALL PASS/], 'forty paced walks with the rows deciding (RC55)', null, ['-', 'rows', '1', '40', 'lat=60']],
  // The recheck of those fixes (RC56): Sign Out in one tab, answered as it comes back, the other tab having saved
  // meanwhile. Each fails on fa26bd4 (RC55-3's wait held the notes forgotten at the sign-out back) and passes before it.
  ['signout_answer', [/ALL PASS/], 'Sign Out answered as the tab comes back, hearing none of what it missed: signing in again deletes nothing (RC56-1)', null, ['-', 'deaf', 'cap=262144']],
  ['signout_answer', [/ALL PASS/], 'the same with the tab reading the other tab\'s documents from the database (RC56-1)', null, ['-']],
  ['signout_answer', [/ALL PASS/], 'the same with the rows deciding (RC56-1)', null, ['-', 'rows']],
  ['signout_race', [/ALL PASS/], 'Sign Out in one of two running windows as the other saves: signing in again deletes nothing (RC56-1)'],
  // The recheck of RC56-1's fix (RC57), on the sign-in as tests/repro/signlib.js models it: Sign Out and Sign In again in
  // one tab while the other, in the background, hears none of it. Each fails on 41e55e9.
  ['signout_signin', [/ALL PASS/], "Sign Out and Sign In again in one tab, the other's sync on all along, shown as the first read goes: nothing deleted (RC57-1)", null, ['-', 'h1']],
  ['signout_signin', [/ALL PASS/], 'the same with the other tab shown once while signed out (RC57-1)', null, ['-', 'h2']],
  ['signout_signin', [/ALL PASS/], 'the same with the first read unanswered (RC57-1)', null, ['-', 'h1', 'fail']],
  ['signout_signin', [/ALL PASS/], 'the same with the rows deciding (RC57-1)', null, ['-', 'h1', 'rows']],
  ['signout_starter', [/ALL PASS/], 'Sign Out, a weigh-in, Sign In again, twice: no second copy of the starter routine (RC57-3; fails on 41e55e9 and 2.81)'],
  ['sign_walk', [/ALL PASS/], 'forty sign walks of two tabs, one hearing none of what it missed (RC57)', null, ['-', 'docs', '1', '40', 'steps=30', 'lat=30', 'deaf=1']],
  // The recheck of those fixes (RC58). Each fails on a7e2609.
  ['signout_midwrite', [/ALL PASS/], "a tab's write answered after the other tab signed out and in: noted in no log's notes, nothing deleted (RC58-1)"],
  ['signin_moved', [/ALL PASS/], 'a tab taking the notes the other tab moved to a new sign-in: a first join, no second routine, nothing said of two devices (RC58-2)', null, ['-', 'reading']],
  ['signin_moved', [/ALL PASS/], 'the same with demo data loaded while signed out: none of it goes into the account (RC58-2)', null, ['-', 'demo']],
  ['signin_workout', [/ALL PASS/], "a first sign-in mid-workout on the starter routine: the workout's routine stays in the log (RC58-3)"],
  // The recheck of those fixes (RC59). Each fails on 7df4d1a.
  ['signout_lateread', [/ALL PASS/], "a sign-in's first read answered after the other tab signed out: nothing of the account's log is taken in signed out (RC59-1)"],
  ['signout_lateread', [/ALL PASS/], 'the same with a session edited and deleted while signed out: it stays deleted (RC59-1)', null, ['-', 'editdel']],
  ['sign_walk', [/ALL PASS/], 'sign walks 5039 and 5326, the tab behind hearing: nothing deleted comes back (RC59-1)', null, ['-', 'docs', '5039', '1', 'steps=30', 'lat=30']],
  ['sign_walk', [/ALL PASS/], 'the same, walk 5326 (RC59-1)', null, ['-', 'docs', '5326', '1', 'steps=30', 'lat=30']],
  ['switchback_moved', [/ALL PASS/], 'Switch Back answered after the other tab signed out and in: nothing it wrote is noted in the later log (RC59-3)'],
  ['switchback_moved', [/ALL PASS/], 'the same with the tab that switched back deaf to the other (RC59-3)', null, ['-', 'deaf']],
  ['rows_pass_moved', [/ALL PASS/], "a rows pass whose push is answered after the other tab signed out and in, the tab deaf to it: no notes of the log before are written (RC59-2)", null, ['-', 'deaf']],
  // The recheck of those fixes (RC60). Each fails on 508d52e.
  ['pull_photo', [/ALL PASS/], "a pull whose photo write is answered after the other tab signed out: nothing read is taken in (RC60-1)"],
  ['pull_photo', [/ALL PASS/], 'the same with a session edited and deleted while signed out: it stays deleted (RC60-1)', null, ['-', 'editdel']],
  ['crossback_moved', [/ALL PASS/], "the crossing back after Switch Back, its read answered after the other tab signed out: nothing read is taken in (RC60-3)"],
  ['crossback_moved', [/ALL PASS/], 'the same with the tab deaf to the other: nothing said of two devices (RC60-3)', null, ['-', 'deaf']],
  ['crossback_moved', [/ALL PASS/], 'the same with a session edited and deleted while signed out: it stays deleted (RC60-3)', null, ['-', 'editdel']],
  // A send overtaken on every one of its tries gives up for now and sends again at its retry, undoing nothing (RC55-1; fails on 0e3a7e4).
  ['flush_thrice', [/ALL PASS/], "a send whose read the other tab's save overtakes three times: every correction stays (RC55-1)"],
  ['paced_walk', [/ALL PASS/], 'forty paced walks with the documents deciding (RC55)', null, ['-', 'docs', '41', '40', 'lat=60']],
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
