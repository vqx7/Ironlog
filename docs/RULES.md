# The rules register

Every rule the app's code and its tests keep, moved from CLAUDE.md word for word in 2.92 (master plan, Change 1; item
73), each with where it comes from and the suites that hold it. Read it before changing anything it covers; change a
rule only in the same release as its tests, and say so here. `docs/ARCHIVE.md` holds the history behind each (the bug or
ruling that made it); `docs/EVIDENCE.md` the sources behind every number.

How to read an entry: the rule as it stands, then **Sources**, the rulings, releases and tracker rows its own text names
(a rule with none of V's rulings named is a convention or a fix of a bug, said in docs/ARCHIVE.md), then **Tests**, the
suites that hold it. `tests/hygiene.js` reads every Tests line: each suite named exists, and each check named in quotes
is in that suite. An entry still holds several rules in one paragraph as CLAUDE.md wrote them; the step right after 2.97 splits each into one
rule a line with the check that proves it (the register filled, item 73), and a rule no check holds then gets one.

The process rules (how a release is built, checked and merged) stay in CLAUDE.md.

## D. Data

never lose or overwrite what the lifter typed: loads, reps, targets, settings. A saved set never has an
empty load. What is stored is always RIR. Every load is kept in exact kilograms with the unit it was entered in
(a set's `u`; a lift's `incU`, `maxLoadU`, `barU`, `goalU`; the bar's `barU` in settings), and every screen quotes it
as entered, in that unit. A number typed or made in a unit lies on that unit's 0.05 steps and no other's, so it gives
its unit: the log is saved and sent with each such unit left out (`storedJson`, merge.ts), read back from the number
at load (`unitField`, normalize.ts), and compared as absent (`canon`), so a log saved before units were stored is the
same log, and a unit its number does not give is saved. A unit is also read from a number for a load the app made
(`unitOnGrid`, units.ts) and for a plan item's step, which has no unit field (`planStepUnit`); `tests/hygiene.js`
holds the modules that may. A migration only adds;
it never overwrites a value the lifter set. A new optional field stays absent when unset, so record hashes and
sync are unchanged. A change to stored shape needs a `normalize()` default, a migration if it changes meaning,
and cases in `tests/migration.js`.

**Sources:** the bugs and conventions docs/ARCHIVE.md lists.

**Tests:** `tests/hygiene.js`, `tests/migration.js`, `tests/dataflow.js`, `tests/unit-math.js`.

## P. The log on the phone (2.85, NEW-215)

kept in the phone's database (`logstore.ts`), one entry a document as the
account's are split, a save writing the documents it changed and nothing else, with no size limit but the phone's.
Every save is first written at once to a write-ahead copy in localStorage (the documents written recently, each with
its write's number), so a tap is on the phone the moment it is made and another tab hears it at once; the log on the
phone is the database with that copy on top, and the database takes a document only from a newer write. The sync's
notes are written after it, never ahead of it; a write localStorage refuses goes to the database alone, and every notes
write waits for it (`logOnPhone`). The first start moves the old one-text save in and leaves it where it was for Undo's days
(`UNDO_DAYS`), so an older build still reads the log; what an older build saves there after is joined in against it (`takeOlder`), against nothing
once it was let go. The sync's notes (the documents', the rows' and the rows' small key) are kept under keys of
this build's own (`SYNC_KEY`, `ROWS_KEY`, `NOW_KEY`), read from the old ones (`NOTES_BEFORE`, storage.ts) until first
written: the old ones stay as they stood with the old save, a pair an older build (a merge reverted) reads as a log and
notes that agree, so it takes in what is newer and never reads what it lacks as deleted, and they go with it.
Without a database the log stays one text in localStorage.
A tab that cannot reach its log, its database not opening at the start (`inDbHere`) or not read since (`logLost`),
runs no further: one line over its page, the rest of it inert, "Your log did not open: close and reopen the app"
(`LOST_LINE`, page.ts `lostShow`), nothing written or synced (`syncMayStart`), and the next start reads the log
(NEW-301, RC50, RC51); a change made as that read fails is not kept, and the line says so at once (NEW-303). A sync
decides and sends only on the log as stored: while another tab's documents are still being read, or where its tab
cannot reach its log, the rows' pass stops (`otherTab`, rowsync.ts; RC52-1). An open slow to answer is waited
for, the page saying so after 4 s and taking the line away once the log is read. A database gone with localStorage kept: the old text moves in again with the notes that pair with it
(`notesBack`; NEW-302). A write's number goes on from the newest the database or the copy holds (REV49-2). A tab's own
write that neither the database nor the copy holds is joined against its document as it stood before it, and written
again (`lose`, logstore.ts; RC50-3). A tab tidies the copy only as it last read or wrote it, and a write too large
for localStorage is published in the copy as its transaction begins (its documents in the database alone), so no
write is taken as heard where it was not and no two writes share a number (`tidyWal`, `bulkWrite`; RC53-1, NEW-305).
The log taken in from the account is written with another tab's unheard save joined first (`writeTakenIn`, save.ts;
NEW-306). While another tab's documents are read, a save waits and no note is written while it does (`logOnPhone`,
`saveWaits`; RC54-6), an edit made meanwhile keeps the moment it was made (`markEdit` in `saveNow`'s wait; NEW-308),
and that tab's notes are taken in with its log (`mergeIn`), not before (`onStorage`, as `notesCatchUp`; NEW-307,
RC54-1). A large write keeps in the copy what the database lacks, and is published again once in (`publishAgain`;
RC54-2, RC54-3). A read of the database whose copy changed meanwhile is taken as of the copy before it (`logFromDb`;
RC55-4). A tab's notes wait while the other tab's, for this log and account, are not yet taken in with its log, and go
over notes of an earlier log or another account at once (`saveMeta`; RC55-3, RC56-1). Notes of a later log (the other
tab signed out, or in) are taken whole with the log they describe, by a step before it reads or sends and by a
sign-in, and a sync whose account they no longer name stops (`notesMoved`, `readStored`; RC57-1).
A change names the documents it touches where it touches few (`act`): the workout's alone (`inProgress`), or the log's
core (settings, lifts, routines, injuries, breaks, Recently deleted) and the workout (`core`, 2.87), never a dated
record; its save makes only those into text (`docsIn`), the look for edits reads only those of every change since the
last look, each added as the change is made (`lookAt`, before its save), its failure copy covers only them, and the
suites check every
such change against the whole log as it was just before it (`IRONLOG_CHECK`, tests/h.js). As the page is hidden after
such a save the log is written whole once more (`wholeOnHide`). An Undo step keeps the documents its change changed,
before and after it: those before made from the log as the change begins (only those it names, where it names them),
compared as it ends with those it leaves (`stepDocs`), which its save then writes; Undo reads steps of either form, an
older build's whole copies of the log too (2.86).

**Sources:** the bugs and conventions docs/ARCHIVE.md lists; releases 2.85, 2.87, 2.86; tracker rows NEW-215, NEW-301, NEW-303, RC52-1, NEW-310, NEW-302, REV49-2, RC50-3, RC53-1, NEW-305, NEW-306, RC54-6, NEW-308, NEW-307, RC54-1, RC54-2.

**Tests:** `tests/h.js`, `tests/integrity.js`, `tests/storage-sync.js`, `tests/preview.js`.

## G. One copy's account work at a time (2.91, `gate.ts`)

every step of account work (a rows pass, a move, a
sign-in's first read, Sign Out) runs under one Web Lock across a phone's copies
of the app (`accountWork`), a copy frozen holding it given up after `LOCK_MS`; taps never wait for it. Every step reads
the gate mark as it begins, checks it before each request and after each answer (`gated`, inside `storeOf`, so no
request goes round it), and commits (the sync's notes, the rows' notes and small key, the log taken in) only while it
holds (`gateHolds`); each commit, and each change of the log the notes describe (a sign-in, a sign-out, notes
forgotten), writes a new mark (`gateMove`). A step whose mark another copy moved stops (`Moved`), writing and taking in
nothing it read, and starts again from the log and the notes as stored (`step`, `freshRead`), at most `MOVED_TRIES`
times. This one rule replaced the checks RC55 to RC62 added one by one (docs/ARCHIVE.md lists them and the scripts that
still hold each: `tests/rows.js`, with the gate turned off in a copy that must fail, and `tests/integrity.js`). A row
read before the copy its note holds is still left to a later read (`heldLater`; RC60-5).

**Sources:** the bugs and conventions docs/ARCHIVE.md lists; releases 2.91; tracker rows RC60-5.

**Tests:** `tests/rows.js`, `tests/integrity.js`.

## X. Sync across builds

settings keys keep one order across builds; records keep unknown fields in the order they
came (`keepExtra`); a new field is relied on only once every device runs a build that keeps it. **Anything new is a new
field or a new kind of row, never a new word in a field an older build reads** (2.96): an older build reads a word it
doesn't know as its default and sends that back, and the word is gone on every phone. `tests/saving.js` gives every word
this build stores to the build before it. `normalize` writes
nothing that depends on the device or the date it is read on: it also runs in the sync comparison, Undo and imports.
A first sign-in keeps everything the phone made (sessions, weigh-ins, cardio, a workout in progress, routines, custom
exercises, injuries, breaks, eased areas and the plans weeks ended with; every list core holds, `CORE_ARR`, joined
record by record, `firstJoin`, and a setting absent unless set and set only on the phone, `joinSettings`) beside the
account's, with no Undo, but the phone's starter routine left as it came with no session or workout on it (`dropStarter`; RC57-3, RC58-3);
Sign Out takes the log off the phone only as it reached the account, a change made while its request is on its way
keeping the log there (RC57-2); whether anything is not in the account yet is read from what the phone holds, another
tab's unread save included, never from how the last sync ended (2.97, `hasUnsent`; NEW-472), and a record is saved with every field
the next open writes on it, so opening the app changes nothing; what the lifter makes is a record of the log's
own, never a value inside the settings, so two devices each making one keep both (2.83, V 2026-12-08); of two workouts in progress, the other device's ticked sets are saved;
demo data never goes into an account (r55). A lift both logs hold, there or when a log kept aside is joined, is joined
field by field: a setting made on one side only is kept (`joinExercises`, normalize.ts). A record changed on two
phones or in two tabs keeps the later edit by that record's own edit time, kept in its row and in the sync notes
(`recAt`), never in the record; between tabs, where either copy has none (an older build), the other tab's copy (2.76). A session two tabs both changed is joined set by set and
field by field against the last save both shared (`tabsJoin`, sync.ts), where its sets carry row ids. Every time a phone writes is later than every time it
has seen (`laterThanSeen`). These times move only for the lifter's change: what the app writes on its own (a fix
made at start, its own bookkeeping, a name it keeps, a newer build's reading of an old log) is sent, but moves none
(`app` in act.ts, `editsNoted` and `seenAsIs` in edits.ts). The moment a record was deleted (`at` in Recently deleted)
is the app's own too: saved and sent, read as absent wherever two copies are compared (`deletedAt` in merge.ts).

**Sources:** V's rulings of 2026-12-08; releases 2.83, r55, 2.76; tracker rows RC57-3, RC58-3, RC57-2.

**Tests:** `tests/saving.js`, `tests/seams.js`, `tests/mixed.js`, `tests/wayback.js`, `tests/storage-sync.js`, `tests/sync-race.js`, `tests/inflight.js`.

## R. One way of saving: the account's rows (2.96; `rowsmove.ts`, `rowsync.ts`, with `rowsnotes.ts`, `rowslog.ts`, `rowsread.ts`, `rowsrule.ts` and `rowsapply.ts`; `SUPABASE.md` Parts 8 and 9)

the account holds one row per record, and its rows are the log. The account alone says so, in its layout row
(`meta/layout`), asked before anything of it is read or written (`settled`, rowsmove.ts). No answer, or one that can't
be read, is asked again: nothing is written meanwhile, and the log stays on the phone. An account that holds nothing
starts on its rows, by one write refused if another phone wrote first, and takes the phone's log as it is, less its demo
data: its settings too, with nothing logged yet. An account still in documents, the way before, is moved once, from its own documents, whole or not at all: every document is read, each record written as its row with the
document's own time and writer, every row read back and compared, and one last guarded write has the rows decide. The
log on the phone takes no part; it joins after, as any phone does. A document that can't be read, a row that reads back
different, documents the server would still take from an old phone (`docs_guarded`), or rows with nothing that says how
they are read: the account stays as it was, the phone says so or tries again, and the error log says which, so the owner
sees it. The documents are never written, and are deleted by two taps alone (V, 2026-12-24; NEW-463; `oldCopyOut`, rowsync.ts):
**Erase Everything** takes them all, with the copies the account keeps of them, and **Remove Photo** the photo, since both say it
leaves the account. A tap made with no signal, or cut off, is carried out by the next sync; Undo brings the log back as rows,
never the documents. What reads them stays until no account is on them or V says so
(V, 2026-12-22).

A layout names the level of build it asks for: a build that doesn't know it stops syncing, keeps its log and says to
update (kept on the phone, so the next app open knows before its first request; what can't be read in it is read as
more than the build knows). An account a phone syncs asks for that phone's level before anything is written
(`levelRaised`), so a phone on a build that would drop what a newer one keeps stops, and syncs once updated. 3.0 keeps two
things a build before it would drop: a set's partials and its two sides' reps (level 6), and the day a goal was set,
the goals reached before it and the day an injury was cleared (level 7). 3.1 keeps the order of Plan's sections and the sections
hidden since it (level 8, `laidOutSince31`). The account asks for each only from the first
record that needs it (`levelNeeded`, rowsnotes.ts), so a phone still on an older build is asked to update only once there is
something it would lose (`tests/mixed.js` 8 to 10).

**A deletion is noted when it is made, and only a noted one is sent.** A record that leaves the log while the app runs (a
tap, an Undo, a limit) is noted with the save that takes it out (`cloud.gone`, edits.ts). A record the notes hold that
the log simply lacks (a damaged entry, a lost database, an older copy) is one the phone lost: its note goes and it is
read again from the account (`fetchMissing`). An entry that can't be read is kept aside, never thrown away.

**The log, its notes and its photo have one owner and move together.** Set aside for its account, they are kept and
brought back as one (`syncnotes.ts`, `park.ts`), and nothing is sent to an account that isn't its owner's. The notes
describe one account: where it is behind what the phone last read (a backup put back) or was begun again (`made`), they
are let go and the account is read from its start (`anotherAccount`).

A sync works out what this phone changed from the log's content against the rows as last agreed, never from a note that a
change happened, a deletion apart; reads what changed in the account; and sends what is left. The account joins every
write itself (the trigger in Part 8): a phone never decides a row's version by arrival. Wherever two copies of a record
meet (a row read in, a write's answer, the move, a phone's crossing from the documents) one rule decides, `decide` in
rowsrule.ts, the only module that does (`tests/hygiene.js`), and a copy it keeps or joins is timed just past the copies
it met, never as now; two copies in Recently deleted are ordered as the account orders them, the copy by its version and
the deletion by its mark. Two different workouts each stay on their own phone (decision 3). A write with no answer is
never forgotten: one the next read does not bring is superseded, the record sent again as the log holds it, so a write
that lands late never undoes what came after. Two tabs of one phone that change one session in the same moment join it
set by set against the last save both shared (`tabsJoin`). Once a day the account's checksum is compared with the notes;
different, the account is read again from its start, nothing deleted, and the difference is counted in Settings > "More".

The SQL is one text in `SUPABASE.md` (the preview's is the live tables' with the names changed); every suite reaches it
through `tests/rowsdb.js`, a real Postgres engine, so no suite keeps a copy of the account's rules in JavaScript. A rule
added to these modules or to the SQL gets a copy with that rule broken that must fail (`tests/saving.js`,
`tests/rows.js`, `tests/sql-rows.js`, `tests/sql-docs.js`, `tests/sql-errors.js`).

**Sources:** V's rulings of 2026-12-08, 2026-12-22 and 2026-12-24; releases 2.78, 2.79, 2.83, 2.84, 2.96.

**Tests:** `tests/saving.js`, `tests/old-accounts.js`, `tests/rows.js`, `tests/rowsdb.js`, `tests/storage-sync-account.js`, `tests/sql-rows.js`, `tests/sql-docs.js`, `tests/sql-errors.js`, `tests/sql-two.js`, `tests/supabase-real.js`, `tests/hygiene.js`, `tests/set-extras.js` "the account asks the other phones for a build that keeps them, only once a set has one", `tests/rewards.js` "8. the account asks other phones to update once a goal has its day or an injury is cleared, and not before".

## E. The app's error log (2.79, `errlog.ts`, SUPABASE.md Part 9)

only faults, cut to a fixed shape with nothing of
the log, a field, a name or an email; once a visit each, ten at most, signed in and online, never waited for. The
phone's own log (Settings > More) keeps faults too: a request the network did not carry is not one, by the error's
own code or words, never by whether the phone says it is online (2.81, NEW-270; `noSignal`, providers.ts). What it
keeps, "Copy Diagnostics" copies and a problem report sends is cleaned by the same function as what the account takes
(`logClean`, storage.ts): what an error quotes, an email address and an address's query are taken out, and of a stack
only the places in the code are kept (2.97, NEW-464).

**Sources:** the bugs and conventions docs/ARCHIVE.md lists; releases 2.79, 2.81, 2.97; tracker rows NEW-270, NEW-464.

**Tests:** `tests/errlog.js`, `tests/sql-errors.js`, `tests/supabase-real.js`.

## N. Numbers

no number without a source in `docs/EVIDENCE.md`; a convention is labelled as one there and as a rule of thumb on screen. Studies are named in the Guide's Sources, not in tips (V, 2026-11-08).
Trends are never shown as a 1RM; weight lifted is never a percentage against last week; no projections. Deloads and lighter loads are whole steps, never under the bar on a
barbell lift typed as the total. One rule for every session (V, 2026-10-18): a lift sets its next target only at
its usual load and reps for the sets it is held to: its plan's, saved with the session, once it has done them, else
its usual, never more than the plan (`setsHeldTo` in usual.ts; each case a row of `tests/usual.js`, the history in
docs/ARCHIVE.md, CL-2); with fewer sets or a
clearly weaker reading the target repeats and the session
still counts for the trend and PRs, a set left out read, for the trend, at what it usually is (V, 2026-11-15, NEW-165); done lighter it sets no target or trend, and done in full on a
lighter or deload day it is a full session (a day's label never overrides what a lift did). A break of more than
four weeks restarts a lift's readings, and the weeks counted (averages and adherence) start after it. So does more than four
weeks away from one of its rep ranges, for that range alone: 5s after six weeks of 8s are eased once, as after any break,
and go on from there (`markIdle`, logindex.ts; NEW-548). More than
six months off, a lift starts fresh: nothing from before the break is asked of it, while its records and PRs read
every session and All-time bests shows the best since you came back beside an older best ever (V, 2026-11-10,
NEW-110, `sinceLongBreak`). Up, down, no gain and a muscle's strength are said only of a lift being trained now, which one
taken out of the routine is not, outside Freestyle (V, 2026-11-15, NEW-166, `ExStat.current`). A session
on a machine or equipment added in it (marked `nw`; New machine or gym before 2.95) restarts them too, its PRs, bests
and dumbbell steps with them, and keeps every session shown (`liftReadIn`, r61). Every other lift is read per
Equipment the same way, by the word lifters use (2.95, item 171; V 2026-12-21): its ⋯ menu says Equipment where a
machine lift's says Machine, one sheet and one behavior; the pencil names the one in use and keeps its numbers, and
only Add Equipment or Add a Machine starts one new, said "First time on [name]" (or on new equipment, a new machine,
unnamed). Its sessions name their equipment from the workout that first picks or adds one (`machineToSaveIn`), and
before that read by their marks as before; its kg or lb and how it is loaded stay the lift's own, and only a machine
lift's note sheet asks its name. A variation (item 147; V 2026-12-21) is made from a lift by the lifter, never
by the app's reading of names: Separate is a lift of its own (`from`), its first load a guess from the lift it was
made from on the same equipment, loaded the same way, in the last 120 days ("A guess from Barbell Bench Press: ...",
the words every related lift's start now uses); Counts with (`of`) is that lift under another name, held in a workout,
a plan and a file as the lift (`exId`) named by the variation (`vr`, `liftOfIn`, `itemNameIn`), so every reading of the
lift reads it and none needs to know, and a card of it never joins the lift's own. What is said of an exercise of a
workout or a plan is named from it, never from the lift it counts with, and a workout's record goes to the exercise
whose set made it (`itemOfSet`); a record across workouts and a lift's own settings are named by the lift (NEW-377;
`tests/session.js` L-62 and L-67, `tests/hygiene.js` 15). A machine, cable or Smith lift is read per machine (V, 2026-11-14, 390 C): its ⋯ Machine
sheet lists the machines it was done on, by the names the lifter gives them (one with none by its last session's
date and weight; V, 2026-11-15, NEW-168), the one in use said on its card once named, with how it is set (`machineSet`, kept with the machine and asked first in a machine lift's note sheet; 2.78.2, NEW-222); its target, PRs, bests and readings come from the machine
it is on, the one last done on unless another is picked; its sets and volume count as one exercise. Its kg or lb
and, on a machine or cable lift, whether it is loaded with a stack or plates are the machine's own (the full review's
L4-5; 2.80): the unit picked while the lift is on a machine (`machineU`) and Stack or Plates picked in its
lb sheet (`machineKind`) are kept for that machine as its name is, whether or not a session is on it now, and read
wherever the machine is in use (`EXIn`, model.ts, the machine in use worked out on each read by `machineInUseIn`,
the one rule the sessions a target comes from and the machine a session is saved on ask too),
never copied onto the lift, so a pick, a workout begun, a lift added, a date moved, Undo, a workout set aside, a past
workout, an edit and another phone all read the same (REV42, NEW-257); the record as stored is `exStoredIn`'s, and
what a sheet shows of the lift is what its Save keeps. On a lift with a unit picked on a machine, one with none picked
reads the unit its last session was typed in, a new one the unit of the machine it was added from; a lift with none
picked follows its own unit, the app's, on every machine. A machine with no kind picked reads the lift's own. Edit exercise
shows the lift as on the machine in use, and how it is loaded, changed there, is set for every machine. Stack reads as the library's pin machines, Plates as its Leg Press; the
number typed is what is on the machine either way, so no set logged changes, and a lift read as a stack steps as
one. A machine lift's session names the machine it was done on
(`mc`) when it is saved or a machine is picked for it, and an import of the app's own file by the machine's name,
joining the lift's machine of that name (L4-14). A session that names none (saved before sessions named their
machine, or by a build or a file that names none) is read on the machine its New machine marks give: that of the
last session before it that began one, as every build since 2.70 reads it. Nothing is named as a log is read: naming
those sessions as the log opened made each one read as edited against the copies the sync, the other tab and Undo
hold, which brought deleted sessions back and lost corrections (REV24-1, REV24-2). A change that would move a session it does not touch to another machine names
that session where it was, as part of the change, and a session the change puts in Recently deleted keeps the
machine it was on (`keepMachines`, act.ts; V 2026-11-15, REV22; 2026-11-16): a session moves to another machine only
by a pick, never by another deleted, moved, restored or logged before it. A name
the app keeps is marked kept and is no one's edit: every comparison of two copies (sync, Undo, a first sign-in,
Recently deleted, duplicates) reads it as absent and keeps it where the copy kept names none, so it never beats a
lifter's correction or pick; an edit in which no machine is picked keeps it one the app kept (L4-12); and only
`machines.ts` writes a machine's name (V, 2026-11-16, REV26; `tests/hygiene.js`). A name is one machine's of a lift:
typed again, whatever its capitals, for one being added or renamed, it is asked about, "Use It"
or "Join Them", or one with a name of its own. Two the lifter says are one ("Join with Another Machine"; V, 2026-12-22)
count as one everywhere: the lift keeps which counts as which (`machineIs`), every reading asks `machineOf` (model.ts),
and no saved workout changes, so "Separate" and Undo give every number back. The app never joins two by itself (V,
2026-11-14). An exercise's name is one exercise's in the same way: a new one, or one renamed, can't take the name of
another in use (NEW-402, NEW-403, NEW-406; `tests/machine-join.js`). A log brought in reads on every screen as the same
log written here (V's items 8 and 60; `tests/importing.js`): a workout that matches a day of the routine in use, by its
name, else by at least half its lifts, joins that day as one logged on it does, unless the lifter keeps them as
Freestyle on the check screen, and weigh-ins come in with it, one a day, never over one the lifter has. **The sets and reps such a log
was done for are read from it** (3.1; `doneFor`, plans.ts; `tests/sense.js` 6, 24 logs with what a coach would accept written by hand): from the lift's last six full
workouts, one number where all but one came to it, else the narrowest range lifters write that holds them; its sets, those of the latest of them, without the
warm-ups nobody marked: a set under 60% of the day's heaviest, and one on the way up to sets at one weight. What each
kind of set counts toward is one table (`SET_COUNTS`, setkinds.ts; item 24): a working set, a whole one in a week's sets,
the weight lifted, PRs, the trend and the next target; a drop set, half of one and the weight lifted; a missed set, the
next target alone; a warm-up, nothing. Every reading asks it, the Guide's table is written from it, and a week's sets are
one count under one name, "hard sets", on Today, Plan, Stats and "History" (`tests/coherence.js`). A ticked set
of 0 reps is a missed set: kept and shown, counted toward no volume, PR, estimate or trend, read by the next target
as a set short of the range and as 0 reps, so its session reads below its usual and the target repeats (V, 2026-11-04,
387-B3), and sets missed never earn a step up (r56.2), and asked about first when its load is well
under the session's working load (r55.1). What the app asks of a lift is numbers with their reason (`Ask`, `Why`, model.ts), settled on loads the lifter can make
before a word is written, and worded once, last (`wordedIn`, askwords.ts): no code edits a finished sentence or reads a
number out of one (2.97, NEW-468; `tests/askwords.js`). A row's grey load is always one a tick takes with no question: a load or
reps the tick would ask about, typed and not yet ticked, stays in its own row until fixed or logged as typed (2.80, NEW-263, NEW-264; `greyWIn`,
oddloads.ts). A load the lifter typed, stepped or confirmed is theirs whatever its number, never moved as the app's
(`appMade`, worksets.ts), and Mark them done and save keeps what each row showed (2.81, REV43). A row's
gray load and its gray reps always belong together, since one tap saves both (V, 2026-12-25; 2.97; `greyRIn`, rowask.ts;
`tests/gray.js`): the reps are last time's for that set only at last time's load for it. At a load the app raised or
lowered to they are the set above's there, else the target's own; at any other load, typed, the set above's at that load,
else what the last set done says it allows at the same effort (last time's 205 x 5 and 175 x 10 never read as 205 x 10).
A load moved only because the gym or the unit has no such one keeps last time's effort (`onOwnLoadIn`, loadsteps.ts). A plan
of one number (5 x 5) shows that number, or last time's past it at the same load. A deload, a lighter day, a return and an
injury show the reps asked at whatever load is typed; a hold on a deload or a lighter day, two thirds of last time's
seconds, as its words say. Reps typed that the app would ask about are not copied to the rows under them (`oddRepsIn`).
A tap on any number of a set, its load, reps, partials or a side, selects what is there, so the next key replaces it and
never joins it (3.0, NEW-572; `armField`, workfields.ts). A gray load is put in as it is selected, gray reps are not: a load
is stepped from, reps are what was done. Reps far past the lift's range are asked about when the set is checked off,
and again when they are typed into a set already done or into one side of it (`mostReps`; `tests/set-extras.js`).
The sets done in the workout count as logged there, so a number confirmed once isn't asked about again on that lift, nor one
a few reps higher: only one past twice it (3.0, item 28; `oddRepsIn`; `tests/session.js` L-59).
What the checkmark saves is what the row shows; the rep a target asks past it is marked beside the grey number
of the set with the fewest, "+1" (a hold's step, "+5"), only while it reaches the target, and is saved only by plus or by
typing, so a lifter who checks sets without looking never logs a rep nobody did (V, 2026-12-23, NEW-413; `extraRepAt`,
worksets.ts). The mark and the count under the target add reps with one function (`judge`, judge.ts). Once the app raises the
next sets, the target names their load and every rep at its own load or heavier counts, past the top of the range too.
Whether a target was beaten is decided once (V, 2026-12-25; 2.97, NEW-438; `judge`, judge.ts; `tests/beaten.js`): what the
app asked is saved with the exercise at Finish (`goal`), and the card, the recap and the next workout's target read one
answer. A target beaten is never asked again unchanged, nor followed by a lower one; one with fewer sets than it counts is
not beaten, whether it asks reps in total or reps in every set, and stays for next time. Sets the app raised count toward
it and toward the next total, never toward a step up, and the trend, PRs and volume keep the load really lifted; when the
raise was too much, the next target is read at the goal's own load. A load the app itself asked for is never "done lighter", nor is a
day it was missed and the sets left were lowered (NEW-530).
A workout saved before 2.97 holds no goal and is read as it was. More load is said to be due only where the lift's target
is at more load (`raisesLoad`, engine.ts): "Room to add load", on a lift's page, and the coach
read it, and Today, Stats, the coach and the workout ask a lift one way, on a deload day and easing back in too (`askForIn`; NEW-476).
**The next load** (V's yes of 2026-12-24 to one rule; the calculation review of 2026-12-26, whose page is the rule; 2.97;
NEW-500; `nextload.ts`, asked by engine.ts; `tests/nextload.js`, its answers worked out outside the app). What was ruled
before stands and comes first: an injury, the same lift twice in a day, the way back after a break, a lift held at its
weight. Then one question decides: what would last time's reps be at the next load, by the rep formula?
- **The floor** is two thirds of the plan's bottom, 3 at least (8 to 12: 5; 5 x 5: 3). A load that gives fewer is too heavy,
  and none is ever asked for that would.
- **Every set at the top:** the lift's step (below) where it lands within a rep of the plan; else the next size down, then the
  next (225 for 5 x 5 goes to 230). Where the smallest lands under the floor, the load stays, for the top or more, and
  the target says how many reps in every set bring the next load, five past the top at most (`PAST`). No target asks for more
  reps than the top of the plan (V, 2026-12-26).
- **Nothing is asked a fourth time** (V, 2026-12-27; 2.98; `STUCK_RUN`; `tests/nextload.js` 2 and 8). Three workouts in a row
  that end the same at one load, and the fourth asks for something else, on every lift, plan and kind of equipment: every set
  at the top, the next load, however few reps it may give; the same reps inside a range, a rep more on
  every set (One rep more, below); missed or under the range, a lighter load (below). Until then the target counts down ("or after 2 more
  workouts like this"), and on the third it says to expect only a few reps and what happens if it is too heavy: the sets left go
  back. A load that came back down is asked again after 28 days, not sooner, and the target names the day.
- **On a bar, plates or a dumbbell a jump of over 10 lb or 5 kg** is asked only where the reps say it reaches the floor
  (`FREE_JUMP`): under a load that can fall, a lost set can hurt. The target says the next load is too far and that any
  load between can be typed.
- **At a load that gives fewer than the plan at first**, the target says so ("3 or more at first"). A rep range is then asked for
  the floor in every set, with the reps to expect in gray. A plan of one number is asked for that number, in gray and to count
  as beaten (V, 2026-12-25): the floor says only what is fine, never what a 5 x 5 asks (NEW-508).
- **Two reps or more past the top in every set:** the heaviest load that fits the middle of the plan, a quarter more at most.
- **Too heavy:** no set at the floor, down at once to the heaviest load that fits the plan's bottom, never under one done in the
  plan the workout before; one bad day at a load where a set was in the plan the time before leaves it there once more, unless it is the
  third miss in a row of one number of reps. It counts whatever came after it, lighter sets or leaving (NEW-529). Every set under a
  rep range, by less, three workouts running with the reps not rising, against as many sets of the first: down the same way.
- **One number of reps missed three workouts running at a load:** about 10% off, the load nearest it, and back by the usual steps.
- **A day under the lift's usual that missed the plan** sets no target, but takes back the step up the day before it brought: that day's
  load is asked again, or the one missed where it is heavier, never more (2.98, NEW-546; `sgNextIn`; `tests/nextload.js` 2).
- **What counts as a miss** (V, 2026-12-27; NEW-529, NEW-530; `triesOf`; `tests/nextload.js` 2): a set under the plan at the
  load asked for, whatever came after it, the same load, lighter sets or leaving. 225 lb for 5, 4 and stop, three workouts in a
  row, goes to 200 (2.98; it narrows the ruling of 2026-12-16, which keeps the load once and twice). Not a miss: lighter sets
  by choice after sets that made the plan; one heavy set beyond what was asked; sets that made the reps the plan asked for
  then, where it asks for more now: 365 x 5s and a plan made 6s asks 350, for what 365 was done for (NEW-549). A missed day is
  never read as one done lighter on purpose (`atAsked`, logindex.ts).
- **Leaving early with every rep made** (V, 2026-12-27; 2.98): once or twice asks the same again; three workouts in a row, with
  at least half the planned sets done, count like any other three. Fewer than half say nothing, however often (`endedAlike`).
- **Lighter sets by choice after the ones asked for** (2.98; NEW-539; `triesOf` and `heard`, nextload.ts; `tests/nextload.js` 2 and 13): where every
  set at the load asked for is in the plan, the workout is never read at the lighter load, nor marked done lighter. Asked for
  185 lb on 8 to 12, 185 x 9, then 170 x 10, 10 asks 185 again. It says what leaving early after those sets does: 55 x 12, then
  50 x 12, 12, asks 55 once and twice, and 60 after the third in a row. It counts with at least half the planned sets at the
  load asked for, or half of them done in all with none under the plan; fewer say nothing. A load typed for every set in place
  of the one asked is where the lift is.
- **One rep more** (V, 2026-12-27; every set, 3.0; `oneMore`; `tests/nextload.js` 11, `tests/sense.js` 3): gray is last time's reps, so a tap
  saves nothing that wasn't done. It asks a rep more of every set short of the plan's top at the first workout up at a weight that gave
  fewer reps than the plan, and after the same reps three workouts in a row; then each workout for as long as they come. One that
  doesn't come, and gray is last time's reps again. So whoever does what is shown keeps moving up. Only reps done at the weight asked
  are raised: one heavy single between two workouts at 225 lb changes nothing. The card counts all it asks: "+1 a set" is beaten
  once every set gave its own (`blockProgress`; `tests/nextload.js` 4).
- **Coming down** asks for the reps the weight that was too heavy says of the lighter one, inside the plan (3.0; `comeDown`): 25 lb for 5 asks
  20 lb for 11, not for 8.
- **A step that came back down** is out for 28 days, and anything heavier with it from any load under it, unless one more rep a
  set is done than before it, or a set was in the plan there since; a smaller step is taken. So is a heavier load the lifter
  tried without being asked for, where it gave under the floor and the reps at the usual load said it would (`failsOf`, 2.98).
- **Anything else:** the same load, last time's total and one more.
- **The sets left** follow the same rule from the set just done: down after no reps, 2 under what the load is known to give,
  or under the floor the first time at a new one; up from 2 past the top. Never under a lighter load still good that day: the one asked for, or one a set reached the plan at.
- **A rating is never needed** (V, 2026-12-26). It counts only where it is clearly easy, 3 or more over the plan's reserve or 5 in
  all (`CLEARLY_EASY`): less is within the error of a rating.
- **One load step a lift** (V, 2026-12-27: "No laughable increments please"; 2.98; `stepUp` and `stepDown`, nextload.ts;
  `sizesIn`, loadsteps.ts; `tests/nextload.js` 5, `tests/engine.js`). How far a lift goes up from its load today is one answer,
  read by the target, the plus and minus buttons and the words. In this order: the loads "Your Gym" or the lift's own rack
  has; the step a lifter typed, exactly (with a "Load Jump %" too, that share in whole steps); else by how the lift is loaded
  and how heavy it is (`STEPS`, units.ts; docs/EVIDENCE.md has the table). Too far for the plan, or just come back down: the
  next size down. Leg machines loaded with plates never go up by less than 10 lb or 5 kg from 100 lb or 50 kg. Minus goes to
  the load whose plus comes back.
A load under the first pin, or under one step of anything that takes a load, is never asked for, 0 among them (NEW-496). A load
the app asks for is always one the lift has: on its rack, plates, stack or step in the unit on screen, counted from the load
done, or from the bar where that load is in neither unit (a log kept in kilograms and saved in pounds). Done past the top of its
rack, its loads go on by the rack's last gap, never past the heaviest typed; done under the bar set, it is on a lighter bar, and they
are its steps with no bar under them (NEW-541). Last time's load where it is none of these is asked for as the nearest that is, the
lighter of two as near, and the words say so (NEW-542; `loadsIn`, `ownLoadIn`, loadsteps.ts). A lift on its way back to a load it was
taken down from has its workouts on the way left out of its trend (`to`), and a lift with no gain or going down, on a rep range, is offered
the 10% on its card before its first set, "Back Off", with Undo, never by itself. A hold follows the same rule in seconds. The spacing of a stack's plates is read from
the loads logged on it where they are closer than the usual step (NEW-422), once two workouts stand on a place between them
(NEW-480).
**A tenth off is one rule** (NEW-481, NEW-497; `nearestTo`): for a lighter day, a deload, a first session back and "Back Off",
the load the lift has nearest nine tenths, the lighter of two as near, and the same load where nothing lighter is as near.
225 goes to 200 and 25 lb dumbbells to 20, but 20 lb ones, whose next pair down is a quarter lighter, stay 20, and the day is
lighter by half the sets and 3 or more reps in reserve; the line then says "same weight, half the sets", and never a
percentage beside a weight. A first session back never goes past the load from before the break in its next sets either.
**Plans with more than one kind of set** (V, 2026-12-27: "Yes, all of it" to the training rules, "Good" to the one design; 2.98;
NEW-544; `lines.ts`, the rules alone; `planmax.ts`, the week and the plan max; `lineasks.ts`, what each set is asked;
`setplan.ts` and `planlines.ts`, Plan's part of the screen; `tests/lines.js`, its answers worked out outside the app;
`tests/setplans.js`, `tests/set-style.js` and `tests/set-cards.js`). One model for every plan; nothing in it knows the name of a style.
- **A plan is lines of sets**: how many, the reps, whether the last is all-out, and where its load comes from. A plain exercise is
  one line and is stored as it always was (`SetPlan`, types.ts, is there only where there is more).
- **A load comes from one of three places** (`sourceOf`): the line's own reps, by the next-load rule above; a share of the heaviest
  line's load; or a share of the lift's plan max. Only a line on its own reps, and the plan max, have a number that moves.
- **The heaviest line** (`leadOf`, formulas.ts) is the one marked "Heaviest Set"; else the highest percent; else the fewest reps, the first
  on a tie. A line before it is on the way up: a tenth lighter for each line away, a step more where its reps would still be out of reach.
  A line after it goes by its own reps and is never heavier than it. "Lighter by %" is a share of it, typed.
- **One number for one ask** (`sameAsked`, formulas.ts): lines of a day that ask the same reps share a load and its history. The same lift on
  another day shares it only where that day asks the same number of sets too, so 5 x 5 and 1 x 5 each keep their own, and each day its own
  week. A day's exercise is asked for only as a plan that says its day (`planOn`, routines.ts), however the workout starts. A set on
  the way up, "Lighter by" or a percent, and every set of a lighter week, say nothing of the number, the lift's first workout
  included, when there was no load to take a share of yet.
- **The sets left follow the sets done** (`leadToday`, `heldTo`): the heaviest set too heavy brings the sets that go by it down with it; a set
  short on the way up is never followed by one its reps say can't be done. The card says why, in the lifter's numbers, once.
- **An all-out last set** speaks for its line once every set before it made the plan: 225 x 5, 5, 10 asks 240. It counts for records,
  estimates and weekly sets like any set. Where it is on percentages, a lift's trend reads its all-out sets alone.
- **The plan max** is 90% of the estimate, typed over freely, on every day the lift has a percent, body weight counted in its share. It is
  read once a round, when each of those days has done its last week. Beaten or made: up about 2.5% in whole steps. Short: the same
  again; the second short round at one max, or one where no all-out set reached its floor, 10% off. One all-out set a round just
  made: the same, and up after the third in a row. Its all-out sets far over it (10%) offer the higher one in one tap, never by itself.
- **The week and the max are read from the log** (`planNowIn`), counted nowhere else, so a workout edited, deleted or logged on another
  phone is right by itself. A workout does its week with half its sets or more; a missed week is still the next one; after 28 days away the
  plan starts at week 1 with 10% off the max.
- **Nothing logged yet:** the first set's load is the lifter's; the others are guessed from it, on the light side (`firstGuess`). Percentages with
  no max: three heavier sets of five find it (`findMax`), and nothing is found unless all three are done.
- **A style fills in the lines and is no mode** (`fillStyle`): every line can be changed, and one added or taken out makes the plan "Custom".
  Picking one is one step for Undo, and over a plan built by hand it asks first. "Straight Sets" brings back the lift's own sets and reps.
- **Held** ("Hold the Weight"), an injury, a deload, a lighter day and the way back after a break stand over all of it, as on any lift.
- **The reason says what was done** (NEW-550): of a plan of one set, that set and never "every set"; a load that can't be the share named,
  "The nearest to 10% lighter than set 1." or "Nothing lighter here, so the same as set 1."; reps missed, by their date once the lift was
  done again since.
- **An account asks for this build only once a plan needs it** (`levelNeeded`, rowsnotes.ts; `tests/mixed.js` 8): an older build would drop the
  lines of an open workout, so from the first such plan it stops saving, keeps its log and says to update. Never before.
**The muscles that matter most are one list** (V's yes of 2026-12-25; 2.97, NEW-498; `priorityIn`, profile.ts;
`tests/priority.js`). "Priority Muscles", in Settings under "You": every muscle, any number. It decides what is kept
and said first: "Short on Time" cuts their sets last, "Pick for Me" ranks their days and lifts higher, the coach and the one
thing Stats' Muscles says to do name them first when they are below target (`shortMusclesIn`),
and their bars come first there. It moves no weekly target. "Raise Weekly Targets", for two of them at most, is a tap of its
own (`FOCUS_UP`, `MAINT_SHARE`): theirs about 30% up, the other major muscles' at maintenance, a typed one never moved. Taken
off the list, a muscle's raised target goes back too. A focus muscle or a priority from an older build is in the list.
**A lift stays at its weight when the lifter says so** (item 148; V's yes of 2026-12-26 to the plan; 2.97; `holdsIn`, model.ts;
`tests/hold-weight.js`). One rule, set on a lift ("Hold the Weight", in "Weight and Equipment" and under "More" on a lift in Plan; the lift's
own, so on every day and routine) or for every lift ("Push Me to Progress" off, Settings, "You"; on for everyone until
turned off). A lift held is asked last time's sets at last time's load, "185 lb, same as last time", with nothing to beat and
no "+1"; its next sets aren't moved, no RIR check is offered on it, and nothing calls it down, without gain or a weak spot. An
injury, a lighter day, a deload and the way back after a break come first, as on any lift. PRs, bests, trends and the streak
count as ever. With the setting off the coach says one thing, "Your weights are on hold", no lighter week is offered, and no screen
says what was missed: the streak is named only while there is one (3.0; `streakWhyIn`, `streakSaid`; `tests/hold-weight.js` 9). Nor does
the plan score anything then (3.1; `targetOnIn`, targets.ts; `tests/hold-weight.js` 10): each muscle has its sets with no target beside them,
the workouts done have none asked, and only a target the lifter typed still counts.
Stats' Progress calls no trend, too early or not, over lifts that are held.
Held once a workout is under way, the sets to come go back to where the workout began. Let go, the target is what it would
have been: nothing else is kept.
One rule for the loads of a workout (V, 2026-12-24): **the rows say them**. The target's line, the next sets' line, Keep,
the count and Finish read the rows and what each set was asked for (`sg`), never what is pending (`raisedByApp`,
`loadAhead`, worksets.ts). So rating or correcting a set later, unticking and ticking it, or a later set bringing the load
down takes back no rep counted at a raised load; a raise the lifter typed the old load over, and a load the lifter raised
alone, count as before (NEW-414). Keep puts every set still to come at the load it names, until the lifter types another
(NEW-439; `nx`, on the set done the rows take theirs from). Whose a load is, is kept with the row (`ap`, the load
the app put there; `appMade`), so a reload, an Undo or a workout set aside changes nothing: a working set
still to come holds none of the app's, which shows in gray and follows anything that changes it (`toGray`; NEW-441; there is
no setting to fill them in since 2.97, item 87), and a load the lifter typed, emptied or lifted is never moved. Once the app has brought the next sets down, the target says the load they are at
("Today: down to 180 lb") and counts nothing toward the one it left, until Keep (`loweredTo`; NEW-484). The next sets follow
the last set that moved them, and Finish asks about ramp-ups only of sets the app neither asked for nor raised the next
from (NEW-440). A lift's first set, with nothing today and nothing on the lift, is read against its Heaviest available,
else ten times the heaviest set logged on any exercise (2.81, NEW-269; `ODD_FIRST`). With Your gym's plates set, a bar lift's loads are ones the bar and those
plates make (r55.1). A week is the seven days from the day the lifter's week starts (Settings > You, **Week
Starts On**, Monday unset; `weekStartIn`, model.ts; 2.84, V 2026-12-08), everywhere a week is read; a fixed-weekday
routine keeps its weekdays. A week is read against the plan it ended with (V, 2026-12-08), the same on its last day and
every day after: this week the plan in use; a past week the plan kept with it (`weekPlans`, by the week holding its
middle day: a change of routine, days or Freestyle keeps the new plan with this week once trained in, and the plan in
use until then with every past week that recorded none, `keepWeekPlan` in act.ts), else what its routine's workouts
recorded (`pw`), else the plan in use; and a lift's session by the sets its plan gave it then (`ps`, r58). **A plan judges only what it was there for**
(3.1, NEW-579; `plansBegunIn`, `begunOn`, `wasDueIn`, due.ts; `tests/week.js` 13): the weeks up to the first workout on a plan are read as Freestyle's are, one
workout enough, workouts brought in from another app among them; so is the week a plan is first followed in, where the log is older; and the days of a week
before its plan was begun are never left over, missed or planned, before that first workout or after it. A PR is a PR on any day, and a change of units or gyms is never one.
A break set with Take a Break is dated days, a day in one break at most (where two cross, the later start takes its
days, `cleanBreaks`; REV48-3), and an area has one injury, two flagged on two phones being one (REV48-5) (`breaks`, the log's own list, each named by its first day or its
workout and day, breaks.ts; 2.83, NEW-283); the rest weeks and deload week older builds kept in the settings and beside
them are read into that list on the days no break of the lifter's own holds and kept nowhere else (V, 2026-12-08: "all
such patterns must be rectified properly"): a rest day asks for nothing and its
week that much less (`weekNeedIn`), so a week all rest neither joins nor breaks the streak, and adherence and the
averages pass it; a session on a deload day is a deload, marked before or after it was saved; a workout let go with
**Skip It** is not owed that week; a lift's chart draws its deload and lighter sessions off the line and one held for
an injury on it, ringed in red. Which lifts a sore joint holds, and what kind of movement a lift is, each library lift
states for itself (`LIB`, library.ts); a name is read only for a lifter's own exercise, and a variation reads as the
lift it was made from (NEW-469; `tests/breaks.js` 15).
One reading says what kind of week it was (V, 2026-12-22, NEW-396; `weekReadIn`, weeks.ts), in this order: **rest**, all
seven days marked as rest; **lighter**, more than half its sessions done lighter, two or more deload sessions done lighter
at its end, or one done lighter in a deload of 2 days or more the lifter set (NEW-400; one Lighter Day by itself leaves
its week as it is); **eased**, a workout skipped, or a rest day where one was planned; **empty**, nothing trained;
**ordinary**, the rest, a missed workout included. The weekly averages, This Block vs Last, the word under a week on the
charts, Consistency's last lighter week and the offer of one all read it, and none tests a week
itself. The averages and the block leave out rest, lighter and eased weeks and say so (NEW-399), and average the lighter
and eased ones when there is no other. A past week stays what it was: a lift that settles at a new, lighter level counts
again for itself, and its week changes only if most of the lifts lighter that week stayed there (NEW-398). Whether a week
met its plan is asked in one place too (`weekDoneIn`), by the streak and adherence: last week waits, neither met nor
short, while a workout of it is open and finishing it is all it lacks, until this week ends (NEW-397). A streak of 0
says what the week that ended it lacked, with a tap to mark the day of a missed workout as rest (NEW-416).
A PR is a set stronger than every earlier one, this session's earlier sets included, the same PR on every screen
and said at the gym as the list counts it (prs.ts `prOfSet`, one rule for the row, its message and the list; V,
2026-11-17, decision 1), by weight and reps alone: a rating never makes one nor takes one away (V, 2026-12-26; the full rule under Looking
back, below). A heavier set that is not one is Heaviest yet (r58): 102.5 x 8 after 100 x 10. A lift's load step is its own, set by any of its three editors, 0 a fixed load on every day (2.75). An
exercise any record still names (a routine, a session, the workout open or set aside, Recently deleted) is hidden
from the library, never removed, and a lift the log does not hold counts to no muscle. A muscle lifters train directly for size
(`TARGETED`) has a weekly target from the plan; any other is counted with none until the lifter gives it one, which then counts
everywhere (`hasTargetIn`, r58).

**Looking back** (the calculation review of 2026-12-26, whose page is the rule; V's go of 2026-12-26; 2.97; `tests/lookback.js`, its
answers worked out outside the app). Every rule here works for a lifter who never rates a set.
- **One score for a set** (`scoreOf`, formulas.ts): the rep formula with no limit on reps, from weight and reps alone. A lift's trend, best
  sets, charts and PRs all read it; it is stated as an estimated 1RM only to 12 reps, and past that the set itself is shown.
- **PRs** (V, 2026-12-26): a Weight PR is the heaviest load yet; a rep PR is a set no earlier one matched on both weight and reps. A
  set longer than 12 reps beside one of 12 or fewer is read as if it stopped at 12, so 80 x 10 after 75 x 15 is a PR and 100 x 18 after
  120 x 8 is not (V's two answers of 2026-11-04); two longer sets rep for rep. A bodyweight lift's record is judged at the bodyweight of
  its day, and no weigh-in since changes it.
- **Weight lifted on a bodyweight lift counts the body at that day's weigh-in, and before the first one, at the first** (3.1; V, 2026-12-20; `tonnageIn`,
  setread.ts; `tests/bodyweight.js` 15): 23 pull-ups at 180 lb are 4,140 lb, whenever they were done. The weeks before it rise once, the day it is logged, and the
  message says so; no later weigh-in changes a week already counted. No PR is made or lost by it.
- **One line, one word** (trend.ts): one straight line through a lift's last 12 weeks, each rep range and machine at its own level,
  restarted only by a break; then one word that Stats, the muscle, the coach, the workout, "Pick for Me" and "Swap" all read:
  up, down (3% or more), no gain (8 weeks or more, and the line rules out a gain of 3%), no clear change, or too early to tell (under 6
  workouts or 4 weeks). Up and down last only while the last 8 weeks go on at half the line's pace or more, else those weeks are read
  alone: a lift that climbed and has stood still since is not still up. One good or bad day never makes a lift up or down, and one
  far off the others doesn't take a word away: a workout 7% or more off the one before it and the one after, the same way, isn't on the line (`steady`; a bad latest one waits for the
  next, a good one counts at once, so a lift never reads down on the day of its PR; two in a row count; not where a lift is read by its reps or seconds alone). What is said is a mark and the sets, "▲ 185 x 8 to 195 x 9", or on a lift with no gain the set it has stayed around, "▬ Around 235 x 7 for 12 weeks" (V, 2026-12-28), never
  pounds of 1RM. A PR is a gain, so none is said to be missing until 8 weeks have gone by without another, on a lift or on a muscle it works, and the weeks said
  are never more than those since the last one (3.1; `sincePR`; `tests/lookback.js` 9). No gain is a fact, not a fault: beside it goes what comes next, and never another lift or rep range to try.
  Down says the same, but sleep and recovery first where more than one muscle falls and no more rise: tiredness shows in every muscle, not in one,
  however many of that one's lifts are down (`allSlowIn`). While losing weight one muscle is enough, and food comes first.
- **A muscle's strength** counts its lifts' words: any up and none down, rising; any down and none up, falling; both, named. Else no gain only
  where a lift says it and its lifts read as one line rule a real gain out as one lift's does, or all say it (`wordOfLifts`; 2026-12-28), so
  one helper lift standing still never says "No gain" beside a lift that may be gaining; otherwise no clear change.
- **What the scale may explain is not put down to strength** (`mayBeWeightIn`, 2026-12-28). A bodyweight lift that falls with weigh-ins over under
  half the weeks of its line (never weighed, or once at the start) counts toward no sleep-and-recovery line and no deload, and says that weight
  gained may be why. Beside other lifts a bodyweight lift is read without the scale's part (`Trend.beside`), so pull-ups that go up as the lifter gets
  lighter leave no muscle "behind". Under half the weeks is a choice, tried on made-up lifters. Known limit: gaining 1% a week for 16 weeks
  can still read as falling.
- **Weekly sets follow the plan** (`targetOnIn`, targets.ts): the number to reach is what the plan holds for the muscle, the bottom of its usual
  range at most, worked out live, each past week against the plan it had, and on a cycle at the pace trained. A number the lifter typed
  or a raised muscle's wins. With no routine and none typed there is a count and no number. So a lifter who does their
  routine is never told a muscle is short, whichever way the routine was made active. Below target starts at one whole set short.
- **One piece of advice for a muscle that is short** (`setsAdviceIn`, coach.ts), on every screen: the workouts first, then the
  planned sets, then, only for a number typed or raised, one or two sets a week more, never past the per-workout line.
  "Your plan has N" is Plan's own number. On a cycle trained less often than its average it is what the plan gives at that pace, and says so: Strength 5 x 5
  on Monday, Wednesday and Friday reads "At 3 workouts a week your plan has 7.5", where Plan's average of every other day is 8.8 (`slowerPaceIn`).
- **A hard set** is one left unrated, or rated 4 in reserve or fewer (`HARD_RIR`).
- **A lighter week is offered, never due** (`lighterOfferIn`): three or more main lifts down, of more than one muscle, with no more muscles rising than falling
  (`allSlowIn`) and the scale not going down (food comes first there), or six full weeks in a
  row with fewer than half the main lifts up; never within 4 weeks of one, and never for lifts that hold still.
- **After two weeks or more with nothing trained**, none marked as rest, weekly counts are judged from the return.
- **Bodyweight** says a rate once 5 weigh-ins over 2 weeks give one with a small margin, "give or take" and all (`bodyRate`);
  while that range still holds zero it is "No clear change", never up or down (`bwRateSaid`).

**Sources:** V's rulings of 2026-10-18, 2026-11-04, 2026-11-08, 2026-11-10, 2026-11-14, 2026-11-15, 2026-11-16, 2026-12-08, 2026-12-22, 2026-12-26; releases r61, 2.78.2, 2.80, 2.70, r56.2, r55.1, 2.81, 2.84, r58, 2.83, 2.75; tracker rows CL-2, NEW-165, NEW-110, NEW-166, 390 C, NEW-168, NEW-222, L4-5, NEW-257, L4-14, REV24-1, REV24-2, L4-12, NEW-263, NEW-264, NEW-269, NEW-396, NEW-397, NEW-398, NEW-399, NEW-400, NEW-416, NEW-438, NEW-473, NEW-474, NEW-475, NEW-476.

**Tests:** `tests/lookback.js`, `tests/nextload.js`, `tests/usual.js`, `tests/beaten.js`, `tests/hygiene.js`, `tests/progression.js`, `tests/bests.js`, `tests/longbreak.js`, `tests/breaks.js`, `tests/week-kinds.js`, `tests/one-ask.js`, `tests/week.js`, `tests/loadrules.js`, `tests/unit-analytics.js`, `tests/coherence.js`, `tests/session.js`, `tests/realism.js`.

## V. V's rulings on screen

3.0 redrew every screen. Its rules are sections A, B, L and I, below; where a sentence of this entry and one of those
disagree about a 3.0 screen, that one is the newer. Read again against 3.0's screens on 2026-12-28 and put right where
they changed: Today's card and its message, Stats' opening, the workout's menu, a lift's strip and where effort is
switched on.

Today's card has two buttons under its start, each with a dropdown triangle: **Change**
(another way to train today, **Skip It** among them) and **Take a Break** (a Deload, Rest or Injury, a start and a
length, ending by itself; Lighter Day is its one-day deload). A break on today is said in the card's small line
("Deload Day 2 of 7", "Resting"), with **Take a Break** outlined in its colour; a rest day has no start of its own, only the
next workout with a small **Start Now**. One message at a time shows in the card, over its start, in its kind's
colour and icon, each declared once in `notices.ts` with what has to be true, its words, its buttons and how it is put off:
a log not being saved first, then the demo for as long as any of it is in the log (3.0, NEW-573), weeks since the last workout, a workout moved from earlier in the week (**Skip It**,
**Do** and its name), never with nothing logged yet, when it is simply the first, a workout not done in full for weeks, the offer of a deload
(`lighterOfferIn`; V, 2026-12-07, NEW-283, and Looking back, above), and last what is only an offer. An injury has a section of its own, one line until it is opened, "Knee, since Dec 9", open by itself on
the day it starts and once it is time to ask how it feels (3.1; `injuryCard`, today.ts; `tests/breaks.js` 8). Stats answers first (V,
2026-12-13, NEW-322), and from 3.0 by results before attendance (V, 2026-12-27; section A, below): it opens on
**Progress** and **Where to Focus**, which took the place of the three tiles (this week's workouts, the streak, the
lifts with a PR in 4 weeks, a lift counted once: `liftsWithPR`, as Today counts them; NEW-559), then a
section a question, Work Toward (goals, and the PRs the next workout can set at the weight it asks: with a rep or two
more where that is last time's weight, with the reps asked at any other; `withinReachIn`), Strength, Records, Muscles,
Body and, last, Consistency, whose fold says this week and the streak. No word or count is read from the lifts up, stuck and down, on Stats, Today's Coach or the
title of Today's Workout Preview (V,
2026-12-13: a lifter is not expected to beat every lift every month, and a count of stuck lifts only discourages):
Strength shows wins, the lifts moving up, and weak spots by muscle (falling, then no gain), the muscles rising,
weaker, going both ways and with no gain in a line each, each with its mark, and one the app can't tell about left out, its lifts'
own sets standing there (V, 2026-12-28); no line says that nothing is up; a lift with no gain is said on its
own card and in its workout; a time window or a change over time is never cut as clutter (V,
2026-12-13): Muscles averages 2, 4 or 8 weeks, 4 unless picked, its radar, bars and one action on the same weeks
(`regionWk`), an average saying its number and how many weeks it is of, the weeks themselves and any left out in its i
(2.94, walkthrough item 170 b, `tests/r69.js` section 7), Records gives the 4 weeks before once the log covers them, This Block vs Last keeps its block length
(Auto, 4, 5, 6 or 8 weeks), the day grid reaches back 6 months or all of it, and Weight Lifted shows load times reps
week by week, Today's lifted line opening it; the radar on
Muscles is drawn from what was logged, never the routine's plan, and always draws, with muscles on target counted as
the map's key counts them, one on plan or above it by its own word (`onTarget`); no Planned chip on Stats; the plan's usual-range note is a quiet line on Plan, never a flag and never on
Stats; no other app is named anywhere a lifter reads, a tip or the Guide included: a number from one keeps its source in docs/EVIDENCE.md (V, 2026-12-05, NEW-280; tests/wording.js 8); no wording about shared phones, someone else or another person; no
Comeback (former bests); no restyle without V's direction; a style another build added is kept in the log and Standard drawn
(`styleKept`; NEW-485); Sunset Coast (2.77.1) is a style beside Standard, chosen in
Appearance, changing colours and Today's art only, never a layout, flow or number, with nothing from a game or another
app on screen (V, 2026-11-21); "on target", the 1RM display and mid-workout
adjustments on by default are V's calls; each pill of the step strip is plain minus and plus around one number, what a
tap adds or takes off: on the load what the lift goes up by from there, the same as its target (`stepLoadIn`), with both
numbers where plus and minus differ (2.98), 1 on reps, said with its unit in one even line, "10 lb", "1 rep" (V, 2026-11-30, NEW-266); above a
workout's first lift only its name and its menu, whose sheet holds **Short on Time**, **Limited Equipment**, **How Do You Feel?**,
**Same as Last Time**, the date, bodyweight, effort, the rest timer, **Save for Later** and **Discard** (Discard also at the workout's foot; a past workout or an edit keeps its date
and minutes in sight), and the lift that is open one strip: the target, last time and the heaviest set (V, 2026-12-02, UAT-6, `wkmenuSheet`;
3.0, `workstrip.ts`); under a lift's name its
sets and range, effort where it is on, and what today asks of it, on one line, with no
rest seconds, which the rest timer says as it starts (V, 2026-12-02, UAT-15); a rest belongs to the set it follows,
however that set was logged, and goes when the set is unticked (`restAfter`, worksets.ts; NEW-482, NEW-483); a new install starts with reps in reserve
off and auto-mark on, a phone already in use keeping what it has, and with RIR off nothing a lifter reads names it but
Settings' **Reps in Reserve**, what turns it on and the Guide, a saved set's own rating kept with it and not shown (`calledStr`,
display.ts, NEW-512; `tests/whole-log.js` 4): effort is said as reps to spare (`effScaleOf`, format.ts, the
one scale the screens and the engine's lines read; tests/wording.js 6, NEW-276); where a lifter meets it, it is
switched either way by its name, **Reps in Reserve**, with Undo: a switch in the workout's menu, Settings' page **Workout**, and the recap after the next workout says so once on the phone, a line where it applies
and not a message (Messages, below; V, 2026-12-03, NEW-275, NEW-277, NEW-278); the top bar sits at the top of every tab and scrolls away with the page, its
pull-down opening the calendar only with the page at its top (V, 2026-11-12, NEW-138), out of the bar's bottom edge with the bar in view above it (V, 2026-11-12, NEW-142).

A load column's heading never states a unit, since one column can hold two: it is one word for what the number is
(`loadColWord`), and in All-Time Bests every row names the unit its set was entered in (`listLabel`; V, 2026-12-23, NEW-407).

One rule says which set a lifter is on (V, 2026-12-23, NEW-420). The set last typed in, touched, stepped or unticked is
held (`heldAt`) until the checkmark, a set added to the lift, or another set done once that one is; then it is the set to
do next (`nextSet`): the first not done below the last one done, else the first not done. Minus and plus, the rest card,
the scroll to the next set, a superset's next lift, Type Sets and a calibration set all ask it, so a skipped set or
warm-up is gone back to only when nothing below it is left.

In a superset the rest comes once the round is done, in whichever order its lifts are (3.0, NEW-574, `restAfter`): none
starts while another lift of it has fewer sets done and one left to do. How many sets a workout or a lift holds is one
count on every screen (3.0, NEW-575, `setsDoneOf`): its own sets, with a drop set said beside them and a warm-up not
counted; the week's sets are another number, where a drop set has its share.

One rule says which row a new set goes in (V, 2026-12-23, NEW-434): the next one free (`newSetAt`), a set of the lift's
own, not a warm-up or a drop set, not done, with no reps typed; with none free, a row added at the end. Type Sets and a
calibration set ask it for each set (`rowForNew`), so nothing done, typed or planned is written over; the message says
how many were added; and reps typed alone, and the calibration sheet, take the load that row shows (`newSetLoad`). A load
a lifter gives, in a set's field or either sheet, is stored by one function (`loadOut`): the help on an assisted lift
below 0, any other load never under 0 (NEW-436).

What is typed in a sheet goes only by its **Cancel** (V, 2026-12-23, NEW-421). The ✕, a tap outside, Escape, Back, the
update bar and a tap inside that opens another sheet all ask `sheetHeld`: with something typed there, or in a sheet kept
under it, the sheet stays and says "Save or cancel first." Cancel goes back to the sheet it was opened from, as that was
left. Every kind of sheet says whether it holds typing (`typed` in `screens.ts`), and one that does has the one tap that
lets go in every state it can change to, signed out partway included: Cancel, or Done or OK once nothing in it waits
(V, 2026-12-23).

**A ready-made routine asks one thing, when it is trained** (item 49; 2.97, NEW-419; `whenTrainSheet`, `onWeekdays`;
`tests/set-days.js`). All were made as rotations, so one workout done a day late moved every week after it. Each one a week
long now asks "When Do You Train?" as it is picked: weekdays, as many as it has workouts, its usual ones on, and each workout
keeps its day (**Set Weekdays**); or "No Set Days", and it is the rotation it was, the next workout waiting. One that isn't a
week long (every other day) can't keep weekdays and doesn't ask. Plan's Schedule changes it later.

**Sources:** V's rulings of 2026-11-12, 2026-11-21, 2026-11-30, 2026-12-02, 2026-12-03, 2026-12-05, 2026-12-07, 2026-12-23; releases 2.77.1, 2.95.6, 2.95.7; tracker rows NEW-283, NEW-322, NEW-280, NEW-266, UAT-6, NEW-272, UAT-15, NEW-276, NEW-275, NEW-277, NEW-278, NEW-138, NEW-142, NEW-407, NEW-420, NEW-421, NEW-434, NEW-436.

**Tests:** `tests/wording.js`, `tests/rulings.js`, `tests/session.js`, `tests/frame.js`, `tests/breaks.js`, `tests/bests.js` B-16, `tests/r84.js` sections 4 and 5, `tests/r73.js` section 9, `tests/typed-sets.js`, `tests/set-days.js`.

## C. Copy

short, plain, specific; the number and the action on screen, the reasons in a tip or How this works; no
em dashes, hype or exclamation marks; the serial comma in any list of three; estimated minutes only through
`estMin` ("~N min"). Code comments
explain why, not what, in full sentences, and tell no history: no tracker row, and a build only where the code reads
what it saved or does (CA-4, `tests/hygiene.js`); the history is docs/ARCHIVE.md's.

**Sources:** the bugs and conventions docs/ARCHIVE.md lists; tracker rows CA-4.

**Tests:** `tests/hygiene.js`, `tests/wording.js`.

## M. Messages (V, 2026-11-10, 2.48)

a toast says what the tap just did (with Undo when it can be undone), an error,
news about the log from storage and sync, or a one-time tip shown when nothing else is; an ask or advice lives
where it applies (a card, a line on the item, a tip), never in a message, and nothing repeats what is on screen.
One tap is one message: what one tap says is joined, never one over another, and news about the log is never lost
(`toast.ts`; `tests/messages.js`). A sheet is the lifter busy with something else: news and the app's one-time notes
never show over one, and what a tap in the sheet says stands clear of everything pressed there, its Close included, so a
tap meant for the sheet never meets Undo (3.0, `tests/messages.js` section 9, every sheet at 390 and 320 px); a one-time note goes through `noteOnce`, never its own wait for the toast (2.78.1). Today
carries one message in its card, never two (V, 2026-11-25). Only `toast.ts` looks at the toast
(`tests/hygiene.js`).

With reps in reserve on and left blank on nearly every set of the last three workouts, the recap says once that it
can be turned off (2.94, `tests/session.js` L-60); a new install, where it starts off, is told once on its first recap
that it can be turned on.

Every message is declared once, in the registry (`messages.ts`, 2.94; master plan, Change 7): its words, whose it is
(a tap's answer, news about the log, a note said once, a PR), when it is raised, its Undo and how long it stays.
Nothing raises one outside it (`tests/hygiene.js` section 11), its words follow docs/GLOSSARY.md and the wording checks
read each one, a PR's among them, which says the set, then what it beat, in sentences of their own and no brackets ("Weight PR: Barbell Bench Press, 195×8. Heaviest before 185 lb"), and refresh, reopening, a tab switch and a sign-in never repeat one (`tests/messages.js` section 8).

**Sources:** V's rulings of 2026-11-10, 2026-11-25; releases 2.48, 2.78.1; walkthrough items 2, 9, 22, 77 (2.94).

**Tests:** `tests/messages.js`, `tests/hygiene.js`, `tests/wording.js`.

## U. Undo (2.93; V, 2026-12-20, walkthrough items 130 and 132)

Every action that deletes, discards or changes many things at once offers Undo in its message, and Undo takes back that
action alone (`act` with an Undo step, `toast(…, true)`). A change of one value that the same control changes back (a
field, a switch, a setting, a reorder) is an edit and keeps none. A set removed with nothing in it says nothing and
keeps none: nothing is lost. **− Set** takes an empty row first, then the last set not done, and a logged one only when no
other is left, with Undo and no question (V, 2026-12-25). The last set of an exercise takes the exercise with it, as
**Remove from Today** does, asking first if the set holds anything, with Undo (item 130), so no exercise is left with no sets.

The exceptions, each with its reason:
- "Photo removed": the profile photo is not part of the log Undo keeps. It asks first.
- "Forgotten": a save kept aside from another account or an older build, not the log. It asks first and says it is
  deleted for good.
- "Log cleared": the app's own error log under Diagnostics, not the lifter's data.
- "Account deleted": the account is deleted on the server, which keeps no copy. It asks first, and the log stays on
  this phone.
- "Demo data cleared. It never goes into an account.": the app's own step at a sign-in.
- "The workout you set aside is gone": the app's own step once the day it was kept until has passed, said as it goes.
- "Workout discarded" with nothing entered: nothing is lost.
- An edit discarded ("Edits discarded"), and an edit replaced by **Discard and Start** or **Discard and Edit**: its
  saved session stays as it was.
- **Complete Workout** and saving an edit: what is saved is in History, where it can be edited again, or deleted with Undo.
- **Sign Out**: the log stays in the account.
- **Erase Everything** keeps Undo for the log; pictures go at once, and its question says so. In an account it takes the log's
  rows and any documents left from before its move.

`tests/hygiene.js` section 10 reads every message in the code that says something was removed, deleted, discarded,
cleared, erased, filled, loaded, skipped, trimmed or forgotten, and fails on one without Undo that is not an exception
above, or an exception that has gone. An action that changes the log and says nothing is outside what it reads: those
were audited by reading, on 2.92, with every one of the 41 questions the app asks. Five actions had no Undo and now
have it: "Same as Last Time" (rows filled with last time's reps, then), sets typed in the quick entry, **Discard and Start** or **Discard and
Edit** over a new workout, a cardio entry deleted from History, and demo data loaded.

**Sources:** V's ruling of 2026-12-20 (walkthrough items 130, 132); release 2.93.

**Tests:** `tests/session.js` "L-57: a cardio entry deleted from History offers Undo", `tests/session.js` "one blank set removes the exercise at once", `tests/hygiene.js` "every message that says something was removed".

## S. The workout on screen (2.97, NEW-467)

The workout open, its exercises, their sets and its cardio entries are each one thing for as long as they are in it. A
question, an Undo, a fold and a wait to move up hold the one they were asked on, and a save, another tab, another phone,
an Undo and a restore each bring the whole log again: so the copy brought is written into the workout already open, each
part found by its id (`sameWorkout`, store.ts, inside `setState` and `putWorkout`, the only two ways the workout is
replaced by another copy of itself). Reading a workout never writes it (`cleanDraft`, normalize.ts). An answer acts on the
exercise and the set it was asked about, wherever they are now; where they are gone, or no longer what the question named,
nothing is changed and the message says so. A message never says a thing was done that was not. The rest bar, which can
come up under a finger, takes no tap for its first third of a second, so one already on its way lands where it was made
(NEW-580; `tests/r83.js` 7).

**Sources:** V's phone, 2026-12-25 ("Done" had to be answered twice); release 2.97.

**Tests:** `tests/held.js`, `tests/saving.js` (the rule `same1` of tests/simlib.js on every random history).

## A. What the app answers first: results before attendance (3.0; V, 2026-12-27)

The questions a lifter opens the app with are answered in this order: is the training working, then what to change,
then how steady it has been. Growth is shown by results (a lift going up, a PR) before attendance (workouts done, the
streak), on Stats, on Today's Coach and in the recap.

- **Stats opens on Progress, then Where to Focus** (`liftsMovingIn`, `weakSpotsIn`, coach.ts). Progress lists the lifts
  going up, each from its first best set to its latest, those done longer first, then the fastest, and the lifts with a
  PR in the last 4 weeks, the count Today gives. With none up, it names the lifts of the last 4 weeks whose latest best
  set is furthest past their first, from their third workout on (`gainShown`, liftview.ts), and beside each that is too new for an arrow what it
  still waits for, "3 of 7 workouts" (3.0, NEW-573; `waitSaid`, stats.ts; `tests/stats-page.js`). No line says that nothing is up (V, 2026-12-28). Neither card says attendance or counts the lifts up or down. Each is
  left out when the log can't support it: a first week says what was done, with no 0 anywhere. Consistency is the last
  section.
- **Where to Focus is a comparison** (`weakSpotsIn`). A dozen muscles read at once always hold a few with no gain to
  see, so "no gain" names a muscle only where its lifts, read as one line (`together`, trend.ts), are clearly behind the
  lifter's other lifts read as another, and "falling" only where the whole of its line is clear under zero, both by
  `STANDS_OUT` margins (1.5; a choice, docs/EVIDENCE.md). Read beside others, a lift's line never has a margin under
  `MARGIN_LEAST` (0.2% a week). A lift in its first 12 weeks, or one that loads an open injury, is in neither line. Falling muscles come
  first, then those behind, each the longest first; a muscle short of its weekly target is where to focus too.
- **What to do is one answer, the same on Stats, Today's Coach and the muscle's own page.** Where the coach names one lift
  going down and no muscle is behind, Where to Focus says "One lift to look at" and names it with its button: it never
  says there is nothing to fix beside it (3.0, NEW-578; `focusCard`, change.ts). With no muscle to name it claims nothing: it
  asks "Want to bring up a muscle?" with "Pick a Muscle", or says to keep going with the one raised (V, 2026-12-28). Workouts being missed come
  first: the sets come with them. A muscle with no gain, behind the others: more weekly sets, by raising its target; what
  that costs is said before the tap, one tap puts it first with its target raised and says what else moved, and Undo
  puts the muscle and every target back. A target the lifter typed is never raised for them. Sets are added `SETS_ADDED` (2) a week
  at a time, to the lift of that muscle with the fewest sets, in a workout with room for them. A muscle whose lift loads
  an open injury is not where to focus.
- **A muscle falling.** One muscle falling by itself is its own lift to see to, never sleep, however many of its lifts
  show it. Sleep and recovery come first only where more than one muscle falls and no more rise (`allSlowIn`); whether a
  deload is offered then is N's rule, above.
- **While losing weight** (`losingIn`: by the scale alone, `LOSING_PCT` 0.25% of bodyweight a week or more and clear of
  the scale's own swing, never by a goal typed, and not for a lifter who set out to gain): holding a lift is the result
  to want, so no gain is no weak spot, Strength says holding, nothing backs off, and the one muscle behind is not named.
  A muscle falling is still said; food comes first in what is said, and no deload is offered.

The numbers `STANDS_OUT`, `MARGIN_LEAST`, `LOSING_PCT`, `SETS_ADDED` and the 12 weeks are choices with no study behind
the exact value, labelled so in docs/EVIDENCE.md.

**Sources:** V's rulings of 2026-12-13 and 2026-12-27; release 3.0; the review of every calculation, 2026-12-26 and 3.0's; tracker rows item 126, NEW-559.

**Tests:** `tests/stats-page.js` "then Where to Focus", `tests/stats-page.js` "neither card says attendance or counts the lifts up or down", `tests/stats-page.js` "Consistency is the last section, after strength, records, muscles and body", `tests/stats-page.js` "a target the lifter typed is not raised for them", `tests/stats-page.js` "sets to add go to the lift with the fewest sets", `tests/stats-page.js` "at a steady weight, one muscle falling alone is its own lift to see to, never sleep", `tests/stats-page.js` "two muscles falling: sleep and recovery", `tests/stats-page.js` "losing weight: no gain is no weak spot, and nothing backs off", `tests/stats-page.js` "while losing weight it is food first, and no deload", `tests/stats-page.js` "a muscle whose lift loads an open injury is not where to focus", `tests/said.js` "a first week opens Stats on what was done, and no 0 anywhere on its top or its folds".

## B. Rewards (3.0, `rewards.ts`)

Rewards is one page of what a lifter's own training has earned and what is close. All of it is counted from the log
each time it is asked, so an edit, a deletion or an import changes it and two phones always agree; the only things
saved are the day a goal was set and a goal reached and since replaced.

- **Only what a lifter controls is rewarded:** weeks trained to plan, PRs, a lift's own gain, plates on the bar, goals
  reached. Never the weight lifted in all or the number of workouts. Reached stays reached: a lift's percent and plates
  are its best ever, its start never moves, and nothing is earned twice.
- **The streak** is weeks in a row trained to plan, with steps at 4, 8, 12, 26 and 52 weeks, then every 52
  (`STREAK_STEPS`). A week one workout short ends it; a week with a day set as lighter, or one covered by an injury
  being looked after, neither adds nor ends, and stays so once the injury is cleared. The best run is kept however old.
- **PRs** are counted at 1, 10, 25, 50 and 100, then every 100 (`PR_STEPS`); a first workout's sets are none.
- **A lift's gain** is its best estimate over its start's by the same reps, at 10, 25, 50 and 100% (`UP_STEPS`), and
  starts after the lift's first 12 weeks. More reps at a lighter weight earn nothing. A bodyweight lift counts the body
  with what is added, and has no percent with no weigh-in.
- **Plates** are counted a side, by the 45 lb or 20 kg plate, on the bar the lift is set to, by the heaviest set of the
  last 12 weeks; a Smith machine, a leg press and a cable earn none; what a lift held in its first workout is no crossing.
- **A goal** set when it is already done earns nothing; a set on or after the day it was set reaches it, and a reached
  goal stays earned when the next one is set or the goal is removed.
- **A title** goes by the weeks trained to plan in all, not in a row, so a gap never takes one away: Regular at 4,
  Seasoned at 12, Dedicated at 52, Veteran at 156 (`TITLES`).
- **In sight:** three rewards at most, one of each kind, the closest first, results alone: a streak is never among
  them, nor a reward nothing was done toward, nor one on a lift that loads an open injury.
- **The page** is in this order: Earned, Next, Streak, Title, So Far; what the lifts earned comes first and the
  streak's medals are with the streak. Today's streak, Stats' Records and the recap open it.

The steps and the titles are choices (docs/EVIDENCE.md).

**Sources:** release 3.0; V's notes walkthrough, items 11 and 21; V's ruling of 2026-12-26 that only weight and reps make a PR.

**Tests:** `tests/rewards.js` "1. a week one workout short, with nothing set, ends the streak", `tests/rewards.js` "2. the count is the counted PRs, the first workout none", `tests/rewards.js` "3. a lift that goes up 50% inside its first 12 weeks has earned nothing yet", `tests/rewards.js` "4. a Smith machine, a leg press and a cable earn no plates", `tests/rewards.js` "5. a goal already done when it is set says so, and earns nothing", `tests/rewards.js` "6. three in sight, one of each kind, the closest first", `tests/rewards.js` "7. in this order: Earned, Next, Streak, Title, So Far".

## L. Logging a workout: taps, one lift open, partials and two sides (3.0)

- **No common gym action takes more taps than in 2.98** (V, 2026-12-27). `tests/taps.js` does each of 54 actions of a
  workout and of a training day by its real buttons, on 3.0 and on 2.98's page (`baselines/r157.html`), and compares
  the counts; a tap is a button, or a field tapped to type in it, and scrolling is not one. Four actions are allowed one
  tap more, all on a later lift with nothing logged that isn't the one the lifter is on, which opens first: its every
  set read, a set added to it, its muscles, its rest started by hand. That is the drawing's call, named to V with the
  preview. A new action is added to the suite with the screen that brings it.
- **One lift is open at a time**; the others are a line each with their next set and what was done last time, in any
  order: a set of a later lift is logged from its line in one tap, and a superset opens both its lifts. A lift dragged by
  its handle stays under the finger from anywhere on the page (3.1). Scrolled into an open lift, its name stays at the top of the
  screen, and no message covers it or the workout's title (3.1; `tests/lift-order.js` 6 and 7).
- **Warm-ups are the lifter's own and come back by themselves** (3.1; V, item 64, and 2026-12-29; `lastWarmsIn`, engine.ts; `warmLineOn`,
  worksets.ts; `tests/warm-ups.js`). A lift has those of its last workout on that day of the plan, the weights and reps as they were:
  no share of today's weight is worked out, since nothing found says one way is better at usual reps. They are one line over the lift that
  is open, checked off in one tap; they never push set 1 down or take room from a lift ahead, and are no set of the workout: not counted,
  not owed, never asked about at "Complete Workout". Only those lighter than today's first set show, in a deload too, and all of them the
  week after. Skipped, they come back; taken out ("− Warm-Up Set", with Undo), they don't. A lift that had none gets none, a lift
  swapped in brings its own, the same lift twice in a workout has them once, and an edit or a past workout adds none. A set of the plan marked a
  warm-up, one tap on its number, leaves as many sets to do as before.
- **"Swap For" is first in a lift's menu** (3.1; `tests/workout-menu.js` 7): its three closest lifts by name, so a swap is two taps, for that
  workout alone, with Undo; "Another Lift" opens the whole list. With sets logged, the lift swapped in takes the sets left. It is in sight after, wherever
  the page was; a lift left with its warm-ups alone has nothing to mark done, and no line in the recap.
- **The set that would be a PR is said beside "Heaviest", never in its place** (3.1; `forPR`, workstrip.ts, by the rule Stats' "Work Toward" goes by;
  `tests/one-ask.js` 10): "185×9 is a PR", only while one of the lift's heaviest sets is left at the weight they were asked at, no more
  than one rep past last time's, and none is made yet. Nothing is said on a day with none in reach. The set is named in the unit its row is saved
  in, so changing between lb and kg promises no PR for the nearest weight.
- **"Mark All Done"** logs every set left of a lift as its row shows. On a lift ahead of ones not started, it moves the lift up as its first checkmark does, in the same change, so one Undo takes back both (3.0, item 164; `orderUp`; `tests/lift-order.js` 1). **"Complete Workout"** saves at once with every
  set done, and opens one sheet only where sets are left or something needs an answer.
- **Partials are their own count on a set** (`setextras.ts`). They never count toward a target, a PR, an estimate,
  the weight lifted or the reps. A set of partials alone is logged, never as missed: it is one set of its week, leaves
  the next weight as it was, and no best estimate, load or trend is read from it.
- **Left and right, on a lift done one side at a time:** the weaker side's reps are the set's, the weight lifted counts
  each side's own reps, and the two sides are one set of the week. Both sides the same are a plain set. A lift done
  with both hands asks for no sides, nor does a warm-up or a hold.
- Both are typed from a bar over the keypad and from the lift's menu, show in History in words, are kept in the
  spreadsheet and read back, and the account asks other phones for a build that keeps them only once a set has one.

**Sources:** V's rulings of 2026-12-25, 2026-12-27 and 2026-12-29; releases 3.0 and 3.1; V's notes walkthrough, items 10, 13, 29, 64, 138, 159 and 160.

**Tests:** `tests/taps.js`, `tests/lift-order.js` "a superset you are on is open, both lifts", `tests/warm-ups.js`, `tests/workout-menu.js` "7. the plan keeps its own lift", `tests/complete.js` "with every set done it saves at once, with no question", `tests/set-extras.js` "partials after full reps change no estimate, weight lifted or reps", `tests/set-extras.js` "0 full reps with partials is logged, never as missed", `tests/set-extras.js` "two sides are one set of the week", `tests/set-extras.js` "a lift done with both hands asks for no sides".

## I. The first page, the recap and the pages (3.0)

- **The first page asks one thing** (`firstpage.ts`): how to start. It shows two example lifts as Today asks them and
  the ways in ("Pick a Routine", "Build Your Own", "Import", "Log a Workout Now", the demo), and asks for nothing first:
  an account, a bodyweight and a photo are asked for later, once there is a reason to. The unit starts as the phone's
  region has it, and one tap changes it. A start that fails says so, with "Try Again" and "Save My Log", and nothing else
  to tap.
- **The recap's first line is the sets, as the lifter's own ratings say** (`recap.ts`; V, 2026-12-25): "16 sets, all
  hard, 1 missed" where every set was rated and every one counts; "12 sets, 10 hard" where some do not, or "toward the
  week" while sets far from failure count as half; the sets alone where none was rated, and on a deload or a lighter
  workout, where nothing is meant to be hard. A set never rated counts as hard by rule, which is no claim that it was,
  so nothing is said of it. A drop set is counted beside them, never among them. What was done comes before the week
  and the streak. A first workout has its own words; "New PR" and "No PRs this time." are never both said; a PR for fewer
  reps than the plan says so, with what is asked next. Each change made in the workout is its own question for the plan.
- **A day has one state and one set of words**, read by the week bar, This Week and the calendar (`days.ts`), and
  every workout still to do falls once, on or after its own day. In a week with no day left for it, today's own or a later
  day's stays on its day, beside the one that moved there, so a lift's page and Today never skip it (`dueThisWeek`).
- **Settings is a search and seven pages** (You, Your Gym, Workout, Look, Your Data, Help, More), each setting changed
  where it stands; a setting is found by the name it had before. No setting was cut in 3.0.
- **Plan is one page**, the week and its days, then "Schedule", "Weekly Sets", the "Exercise Library" and "Other Routines".
  The library comes up the screen with its list in view as it opens, as its search is tapped and as a filter is chosen, and typing never moves the
  search (3.1; `libraryUp`; `tests/plan-week.js` 6). A name with the words typed, or a muscle of that name, comes first, then names with the letters inside a word, then
  what takes a name and a muscle together; the common lifts first within each (`matchRank`).
- **Every page is the lifter's to lay out** (3.1; V, 2026-12-29, taking back his yes of 2026-12-28 to 3.0 without it, NEW-557, NEW-560, NEW-564;
  `layout.ts`, `editsections.ts`, `pagedrag.ts`; `tests/layout.js`). One way everywhere: hold a title on Today, Plan or Stats and drag it, or
  "Edit Sections" at the foot of a tab, or in Settings, "Look", where every section has its up and down buttons and its switch.
  History's two only hide. What keeps the way back always shows: Plan's routine and days, and Settings' "Look". "Default Layout"
  puts back the tab it is tapped on alone, with Undo. Hidden, a section is still tracked, and a row whose section is put away opens
  where it is switched on.
  - A tap on a title folds it, a swipe scrolls, and a title held and let go where it was does nothing (`holdStart`). What is
    held stays under the finger, whatever closes above it, and let go within a finger's width the page is where it was.
  - On Plan a day is held by its head and an exercise by its row; a lift of the library is dragged into the day where it is let
    go. Days moved take the places workouts have, in the order they were dropped; rest days stay where they are (`orderDays`).
  - **A layout from an older build opens as it was.** What such a log holds without the lifter having chosen it, the
    order a new install started with and the two rows of Plan it hid, is drawn as new until they lay out anything (`lay`),
    and from then on what stands is theirs, that old order included. Nothing is written when a log is only opened.
- **Sections start folded, and stay as they were left on this phone** (3.1; V was told, 2026-12-29: before, every start folded them; `folds.ts`).
  Only a tap on a title is kept, never what the app opens to show something, never in the account, and nothing of the demo's.
- **A lift has a page, and so has a muscle** (`liftpage.ts`, `musclepage.ts`): its chart, bests, every workout and what
  to do. A lift's page shows one machine at a time, its chart and its records that machine's alone, and says which.
- **An edit opened from History comes back to its card**, open and in view.

**Sources:** V's rulings of 2026-12-25 and 2026-12-27; release 3.0; tracker rows item 128, REV16-I4, NEW-404, NEW-423, NEW-424, NEW-488, NEW-490, NEW-493, NEW-557, NEW-558, NEW-560, NEW-562, NEW-564, item 29.

**Tests:** `tests/first-open.js` "one tap on the next page changes it", `tests/first-open.js` "a working copy of the app restores it", `tests/complete.js` "the first line: the sets, a drop set not counted among them, and nothing said of effort nobody rated", `tests/complete.js` "a first workout has its own words: each lift, done for the first time, with its sets", `tests/complete.js` "a swap and an added lift are two questions, the plan as it is until answered", `tests/days.js`, `tests/settings-page.js` "the seven pages, in their order", `tests/settings-page.js` "a setting is found by the name it had before", `tests/settings-page.js` "History's sections only hide: no grips", `tests/stats-page.js` "a row whose section is put away opens where it is switched on", `tests/lift-page.js` "its chart is that machine alone", `tests/history-page.js` "an edit saved comes back to its card, open and in view", `tests/plan-week.js`, `tests/layout.js`.

## W. Words (V, 2026-11-25, 2.78.2)

few words, plain ones. A screen says a thing once (no row of buttons over sections of
the same names, no count or name said twice in a header; V, 2026-12-08, 2.88), and help reads as a person talks:
contractions, one point a sentence. No paragraph a screen or sheet shows on its own past 22
words (more goes behind an i, a fold or into the Guide; a question in paragraphs, a blank line starting one), no
message past 15, a routine's line who it is for in 5 (`tests/wording.js`; a name, number or list from the log counts
as one word, so app words a placeholder picks are counted when written). A cut keeps the fact, the condition or the
next step: a refusal says nothing was done. Nothing a lifter reads says "sync" or "cloud": the account is "your account" and a log is
saved to it; a logged error's own words are diagnostics. A button's or a screen's name in the app's words is bold: `**Name**` in a string (drawn by `marks.ts`),
`<b>` in markup and the Guide; never in a heading; emphasis that is not a name is `<strong>`. Every name is in Apple's
title style (V, 2026-12-03, NEW-279): a tab, a section's or a sheet's title, a button, a chip, a tag, a setting's label,
a muscle, a library lift and a name in bold in a sentence, every word capitalized but articles, coordinating
conjunctions and prepositions of four letters or fewer, unless first, last, after a colon or a bracket, or a verb's
particle (**Reps in Reserve**, **Save for Later**, **Turn On**); a heading or a sheet's title that is a sentence keeps
sentence style and ends with its stop (tests/wording.js 7, which reads the names drawn and those written in the
source, confirm sheets included). A library lift renamed keeps its old name in `LIB_NAMES_BEFORE`; one renamed to the
title style is saved by its old name (`LIB_NAMES_SAVED`, merge.ts `savedAs`), so no log is rewritten.

lb and kg only, never "lbs" or "kgs", and none of the words that make text read as written by an AI or an advert
(seamless, leverage, journey, unleash and the like), each held by `tests/wording.js` section 11 (2.93).

3.0 went through every screen's words, the Guide and What's New as one author. No words in brackets around an aside
(V, 2026-12-19 and 2026-12-20): 47 are left in what the source holds, nearly all in names of exercises, counted as `tests/wording.js` 11
counts them (254 at 2.94), and the number may only fall. A list of three has its last comma, and a week's count is "weekly sets",
each held there too. The suite reads all 167 screens, sheets and pages (`tests/sheetstates.js`), not the main ones alone.
What the email is for and who sees it is one sentence, read by every place that says it (`providers.ts`). The names 3.0 changed, one word for one thing (docs/GLOSSARY.md): **Complete Workout** (was Finish),
**Freestyle** (was Blank Session), **Deload** for a planned lighter week or a day of one, **Straight Sets** and
**Top Set + Back-Offs** (were Same Every Set and Heavy, Then Lighter), **Training Max** (was Plan Max), **You** (was
Your Training), **Reps in Reserve** as the section's name, **Weekly Sets** (was Weekly Volume), **Progress**,
**Where to Focus**, **Rewards**. "Working set" is what counts toward the numbers; "hard" is said only where a rating
says a set was not one. A setting is still found by the name it had before.

**Sources:** V's rulings of 2026-11-25, 2026-12-03, 2026-12-08, 2026-12-19, 2026-12-20; releases 2.78.2, 2.88, 3.0; tracker rows NEW-279, NEW-371, NEW-561.

**Tests:** `tests/wording.js`, `tests/settings-page.js` "a setting is found by the name it had before".

## F. Screen frame (2.78.1, NEW-218)

the page scrolls inside `#page`; the document never scrolls, so nothing an
iPhone does to the visible area can carry the bars along the bottom up the screen. The page is scrolled by
`frame.ts` or by an element's `scrollIntoView` (which scrolls the frame), never through the document, and the frame
adds no second status bar: it begins under it (`tests/hygiene.js`, `tests/frame.js`). The keyboard is the frame's
too (2.78.2, NEW-224): while one is up for a field in the page, `frame.ts` ends the page where the keyboard begins,
the bars along the bottom step aside, and the page's own scroll shows the field above the keyboard, so iOS has
nothing to move; the height is learned the first time and fitted for as a field takes focus after that. An
iPhone's keyboard and pickers are checked on the preview on an iPhone before a merge (OWNER.md F2, F3), since no
engine here has them. Each screen keeps its place for the visit (2.93, item 53): the tab bar and Back show a screen
where it was left, a tap on the tab already open scrolls it to its top, and an app opened afresh starts each screen at
its top (`screenPlace`). A tap on a set's tick within 300 ms of the lifter's own scroll is part of the scroll and ticks
nothing (2.93, item 67; `justScrolled`, conventions, docs/EVIDENCE.md); a scroll is the lifter's when a finger moved
or a wheel turned just before it, a fling included for as long as it lasts, so the app's own scrolls hold no tick back.

**Sources:** the bugs and conventions docs/ARCHIVE.md lists; releases 2.78.1, 2.78.2, 2.93; tracker rows NEW-218, NEW-224; V's ruling of 2026-12-20 (walkthrough items 53, 67).

**Tests:** `tests/hygiene.js`, `tests/frame.js` "7. a tap on the tab already open scrolls it to its top", `tests/frame.js` "8. a tap on a tick just after the lifter scrolls ticks nothing".

## H. Phone

44 px touch targets, no sideways scroll at 320 px, light and dark both checked. A title marked `data-fit` keeps to
its lines by stepping its size down (`fitLines`, view.ts): an exercise's name two lines beside its card's buttons from
375 px up (NEW-274). A number and its unit never split across lines (`keepUnits`, view.ts, where text is drawn, across
the text a template splits; NEW-273): a suite reads that space as `\s` or builds the line `asDrawn` (tests/h.js). Rows of seven (the
week bar, the calendar, Consistency, Plan's week) reach 44 px from 375 px phones up; at 320 px seven cannot. What else may be
narrower is named one by one in `tests/screens.js`, which holds size, reach, the 8 px between buttons and legibility on every screen. No code moves a sheet
with the on-screen keyboard (Safari does not shrink the page for it, and code that did fought iOS): a sheet you
type in opens tall, its fields at the top, so they are never under it (PENDING 322). The page's fields are fitted
by `frame.ts` (the screen frame, above), which moves nothing iOS moves. No browser here has an on-screen
keyboard, so a change to how sheets meet it is tried on V's phone before a release carries it.

**Sources:** the bugs and conventions docs/ARCHIVE.md lists; tracker rows NEW-274, NEW-273, 322.

**Tests:** `tests/screens.js`, `tests/h.js`, `tests/charts-layout.js`, `tests/gym-ux.js`, `tests/design.js`.

## O. One source (V, r49)

a value that names, identifies or configures the app is defined once, in
`src/app/config.ts`. Every storage key, cache name and backup mark is built from `STORAGE_ID` ("ironlog"), which
never changes: a phone finds its log only under those keys (`tests/r49.js` holds them). Outside addresses and
library versions come from config too; any other outside address must be listed in `ARCHITECTURE.md`.

**Sources:** the bugs and conventions docs/ARCHIVE.md lists; releases r49.

**Tests:** `tests/r49.js`, `tests/hygiene.js`.

**What the app says is read from the log the phone holds now** (2.97.1, NEW-536). What is read from the log (the week's count, the
records, trends, the next weight) is kept until it no longer holds, and there is one place that knows when: `live.ts`,
which drops it once the log is another one than it was read from, or the day has changed. A log is replaced whole
(`setState`) by whatever takes one in: another phone, another tab, a sign-in, a backup, Undo, "Erase Everything", the demo
taken out. Only a change made inside the log drops it itself, through `act`. Nothing else has to remember to.

**Tests:** `tests/storage-sync-account.js` S-37, on the packaged app.

## K. Modules

new code goes in `src/app/` as strict TypeScript: no `any`, every cast and `!` with a comment saying
why, every export with a comment saying what it is for, every `catch` logging the error or saying why it is
expected, formatted by Prettier. A raw value (a save, a document, a note) is read through `rec`, `arr` and
`parseJson` in `records.ts`, never cast in place. `src/app/` imports only `src/app/` and lit-html (pinned exactly
in package.json, bundled into the page by `scripts/join.js`, never loaded from an address), each module only from
its own layer or below (`ARCHITECTURE.md`), never in a circle. A moved screen draws with lit-html and writes to the
log only inside `act` (the check, the Undo step, the change, the caches dropped, the save and the sync, in that
order). A function of the
model reads nothing but the model and its arguments: no clock, randomness, store, page or changing module value
(new engine or analytics code takes `M` first; the screens reach it through an adapter in `live.ts`).
`tests/hygiene.js` checks these.

**Sources:** the bugs and conventions docs/ARCHIVE.md lists.

**Tests:** `tests/hygiene.js`.

## Q. Code

edit `src/`, then `npm run join`. Never reuse a class name the app has (`.tv`). A style attribute carries only
a value worked out as the page is drawn; a fixed one is a `u-` class in the stylesheet (r65). Image tags in the
script are written `\x3cimg`. Any new inline script, outside host or `eval` needs the Content Security Policy in
`scripts/build.js` changed with it. Keep `window.__ironlog`: it is how the tests reach in.

**Sources:** the bugs and conventions docs/ARCHIVE.md lists; releases r65.

**Tests:** `tests/hygiene.js`, `tests/security.js`.

## T. Tests

a new check goes in the suite of the feature it checks, never in a suite named for a release (V, 2026-11-10, CA-1; `tests/hygiene.js` refuses a new one). A feature's rules (its spec) are built from the code, V's rulings decide, and where neither does, what a knowledgeable lifter expects; where the code and that disagree, the code is fixed with a test. V is asked only a real decision of taste, never to approve a spec (V, 2026-11-11, CA-1). Never weaken or delete an assertion to make it pass. Suites reach no outside service, but for `tests/supabase-real.js`, which runs only in its own job against the test project (OWNER.md G1). A suite left out
of the WebKit run is in `WEBKIT_SKIP` in `tests/run.js`, with the reason.

**Sources:** V's rulings of 2026-11-10, 2026-11-11; tracker rows CA-1.

**Tests:** `tests/hygiene.js`, `tests/supabase-real.js`, `tests/run.js`.

