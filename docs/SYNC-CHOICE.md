# Our saving and sync, or an off-the-shelf sync tool?

One page for V before Stack 2 (2.96) starts (PENDING.md NEW-356, decided yes on 2026-12-21). Written 2026-12-21 from
the code, the live plan and the tools' own pages (sources at the end).

**Decided by V, 2026-12-22: ours stays, and Stack 2 goes ahead as planned.**

## The question

Stack 2 takes out the old way of saving (the documents) and leaves one: one row per record, decided by one rule.
Before it does, is it cheaper and safer to replace our saving and sync with a tool built for it?

## What we have

- About 8,800 lines across saving and sync today (`sync.ts` 2,665, `normalize.ts` 1,861, `storage.ts` 1,275,
  `logstore.ts` 1,035, and seven smaller modules). Stack 2 deletes the documents' engine, its merge, crossing back and
  "Switch Back"; 2.96 measures what is left.
- Every account in use already saves as rows (the live query of 2026-12-20; eight unused accounts are still on the
  documents). The log on the phone is in the phone's database with a write-ahead copy
  (2.85). Changes made offline wait and go up when the phone is back online.
- Every lost or doubled record from 2.72 to 2.77 came from the old documents, not from the rows (SUPABASE.md Part 8).
  With the rows deciding from the start, about 1,000 generated histories of two and three phones found nothing; the
  two faults found were at the moment an account switched, and both are fixed (claude/HANDOFF-ironlog-2.79-to-merge.md,
  section 3).

## The two tools worth weighing

**PowerSync** (works with Supabase). The app keeps a SQLite database in the browser, and PowerSync streams the
account's rows into it from Postgres.

- Writes don't go through PowerSync. They go through an upload function we write, to our own backend, so the rule for
  two phones that changed the same thing is still ours.
- Free plan: 2 GB synced and 500 MB stored a month, 50 phones connected at once, turned off after a week unused. Paid
  plans from $49 a month. A free self-hosted edition exists, on a server we would run.
- A new company would hold a copy of every lifter's log. The privacy note and the terms would have to name it.
- On iPhones, sharing one connection between tabs is off by default.

**RxDB with its Supabase plugin.** A database in the browser that syncs straight to Supabase tables, with no server
of ours or theirs in between.

- When an offline change meets a newer one, its default keeps the account's copy and drops the phone's change. Not
  losing it needs a rule we write, which is our rule again.

## What changing would cost

- Rewriting where the log lives on the phone and in the account, then moving every account's log once more. That
  move is the riskiest thing an app like this does, and ending such moves is the point of Stack 2.
- The tests built for our rule (`tests/rows.js`, the generated histories, the migration of every build since r11)
  would have to be rebuilt against the tool.
- Either way, the hardest part stays ours: what wins when two phones changed one record.

## Recommendation

Keep ours and finish Stack 2 as planned. The offline queue, the retries and the two-phone rule that these tools offer
are already built and tested here. Neither tool would take the two-phone rule off us. Switching would mean one more
move of every log, the risk Stack 2 exists to end.

What argues the other way: one AI wrote and holds about 8,800 lines of saving code, which is hard to hand over. Stack
2 deleting the old half, the rules register and these tests are how that is answered, not a tool.

Look again if any of these happens:

- After 2.96, a saving or sync fault reaches a lifter through ordinary use.
- Lifters start sharing records with each other (a routine edited by two people), which is what these tools do well.
- Ironlog becomes an app from the App Store rather than a web app.

## Sources

- PowerSync's plans: https://powersync.com/pricing
- PowerSync's web SDK (uploads through our own backend; tabs on iPhones): https://docs.powersync.com/client-sdks/reference/javascript-web
- PowerSync on Supabase: https://supabase.com/partners/integrations/powersync
- RxDB's Supabase plugin: https://rxdb.info/replication-supabase.html
- RxDB's default rule for an offline change: https://rxdb.info/articles/tanstack-db/tanstack-db-conflict-resolution.html
