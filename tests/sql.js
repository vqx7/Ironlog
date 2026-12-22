// The SQL V pastes into Supabase (SUPABASE.md, and so OWNER.md) runs on a
// real Postgres engine (PGlite) with a stand-in for Supabase's auth schema
// and roles, and does what the docs say: own rows only, nothing for signed-out
// visitors, report length limits, 5 reports a day per account, the owner
// reads them, and the upgrade from the pre-r25 report table.
const cfg = require('../scripts/config');
const fs = require('fs');
const fails = [];
(async () => {
const { PGlite } = await import('@electric-sql/pglite');
const sup = fs.readFileSync(require('path').join(__dirname, '..', 'SUPABASE.md'), 'utf8');
const blocks = [...sup.matchAll(/```sql\n([\s\S]*?)```/g)].map(m => m[1]);
const pick = n => blocks.find(b => b.includes(n));
const stub = `
create role anon nologin; create role authenticated nologin;
create schema auth; grant usage on schema auth to anon, authenticated;
create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant execute on function auth.uid() to anon, authenticated;
grant usage on schema public to anon, authenticated;
insert into auth.users values ('11111111-1111-1111-1111-111111111111','v@example.com'),('22222222-2222-2222-2222-222222222222','f@example.com');`;
const ok = (c, m) => { if (!c) fails.push(m); console.log((c ? 'ok   ' : 'FAIL ') + m); };
async function run(db, sql, label) { try { await db.exec(sql); ok(true, label); } catch (e) { ok(false, label + ': ' + e.message); } }
async function as(db, uid) { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${uid || ''}', false);`); await db.exec(`set role ${uid ? 'authenticated' : 'anon'}`); }
async function tryq(db, sql) { try { await db.exec(sql); return 'ok'; } catch (e) { return e.message; } }
const V = '11111111-1111-1111-1111-111111111111', F = '22222222-2222-2222-2222-222222222222';
{
  const db = new PGlite(); await db.exec(stub);
  await run(db, pick('create table public.docs ('), 'Part 1 docs table runs');
  await run(db, pick('create table public.docs_preview'), 'Part 5 docs_preview runs (A2)');
  await run(db, pick('create table public.feedback (').replace('YOUR IRONLOG ACCOUNT EMAIL','v@example.com'), 'Part 4 report tables run (B1), with your email filled in');
  await run(db, pick('create or replace function public.ping()'), 'keep-alive ping runs');
  // Part 6 on tables made before r45 (no size check yet): the limit applies afterwards.
  {
    const old = new PGlite(); await old.exec(stub);
    const strip = q => q.replace(/ check \(pg_column_size\(data\) <= 1048576\)/g, '');
    await run(old, strip(pick('create table public.docs (')), 'pre-r45 docs table');
    await run(old, strip(pick('create table public.docs_preview')), 'pre-r45 docs_preview table');
    await old.exec(`insert into public.docs(user_id,path,data) values ('${V}','core','{}')`);
    await run(old, pick('-- At most 1 MB stored per synced document. "not valid"'), 'Part 6 (r45 size limit) runs on tables with rows');
    const big6 = JSON.stringify({ x: require('crypto').randomBytes(2400000).toString('base64') });
    let r6 = 'ok'; try { await old.query(`insert into public.docs(user_id,path,data) values ($1,'big',$2::jsonb)`, [V, big6]); } catch (e) { r6 = e.message; }
    ok(/docs_data_size/.test(r6), 'after Part 6, a document over 1 MB is refused');
  }

  await as(db, V);
  ok(await tryq(db, `insert into public.docs_preview(path,data) values ('data/users/x/core','{}')`) === 'ok', 'signed in: can write own preview row');
  await as(db, F);
  const r = await db.query(`select count(*)::int n from public.docs_preview`); ok(r.rows[0].n === 0, 'another account sees none of those rows');
  ok(/row-level security|violates/i.test(await tryq(db, `insert into public.docs_preview(user_id,path,data) values ('${V}','p','{}')`)), 'cannot write a row for someone else');
  // r45 (audit item 286): at most 1 MB stored per synced document; the app's largest is tens of kilobytes.
  await as(db, V);
  const big = JSON.stringify({ x: require('crypto').randomBytes(2400000).toString('base64') });
  const bigTry = async t => { try { await db.query(`insert into public.${t}(path,data) values ($1,$2::jsonb)`, ['big', big]); return 'ok'; } catch (e) { return e.message; } };
  ok(/check/i.test(await bigTry('docs')) && /check/i.test(await bigTry('docs_preview')), 'a document over 1 MB is refused, in docs and docs_preview');
  ok(await tryq(db, `insert into public.docs(path,data) values ('core','{"sessions":[]}')`) === 'ok', 'an ordinary document is accepted');
  await as(db, null);
  ok(/permission denied/i.test(await tryq(db, `select * from public.docs_preview`)), 'signed out: no access to docs_preview');
  ok(/permission denied|row-level/i.test(await tryq(db, `insert into public.feedback(category,message) values ('bug','signed out spam text')`)), 'signed out: a report is refused');
  await as(db, V);
  ok(/check/i.test(await tryq(db, `insert into public.feedback(category,message) values ('bug','short')`)), 'a report under 10 characters is refused');
  ok(/check/i.test(await tryq(db, `insert into public.feedback(category,message) values ('bug','${'x'.repeat(1001)}')`)), 'a report over 1,000 characters is refused');
  let n = 0; for (let i = 0; i < 5; i++) if (await tryq(db, `insert into public.feedback(category,message) values ('bug','report number ${i} here')`) === 'ok') n++;
  ok(n === 5, 'five reports in a day are accepted (' + n + ')');
  ok(/feedback_rate_limited/.test(await tryq(db, `insert into public.feedback(category,message) values ('bug','the sixth report today')`)), 'the sixth is refused with feedback_rate_limited');
  await as(db, F);
  ok(await tryq(db, `insert into public.feedback(category,message) values ('idea','another account is separate')`) === 'ok', 'another account has its own five');
  ok((await db.query(`select count(*)::int n from public.feedback`)).rows[0].n === 0, 'a non-reader reads no reports');
  await as(db, V);
  ok((await db.query(`select count(*)::int n from public.feedback`)).rows[0].n === 6, 'the owner (in feedback_readers) reads every report');
  // r29 review: what a sender cannot set. A back-dated report still counts
  // today, a made-up ticket link is dropped, and the screenshot must be a
  // plain base64 JPEG from start to end.
  await db.exec('reset role'); await db.exec(`delete from public.feedback`);
  await as(db, F);
  let back = 0; for (let i = 0; i < 6; i++) if (await tryq(db, `insert into public.feedback(category,message,created_at) values ('bug','back-dated report ${i}','2001-01-01')`) === 'ok') back++;
  ok(back === 5, 'back-dated reports still count toward today: the sixth is refused (' + back + ' of 6 went in)');
  await as(db, V);
  ok(await tryq(db, `insert into public.feedback(category,message,issue_url,screenshot) values ('bug','with a made-up link','${cfg.TICKETS_AT}x/y','data:image/jpeg;base64,/9j/4AAQSkZJRg==')`) === 'ok', 'a report with a plain JPEG screenshot is accepted');
  ok(/check/i.test(await tryq(db, `insert into public.feedback(category,message,screenshot) values ('bug','hostile screenshot here','data:image/jpeg;base64,AAAA" onerror="x')`)), 'a screenshot with anything but base64 after the prefix is refused');
  const row = (await db.query(`select issue_url, created_at > now() - interval '1 minute' as fresh from public.feedback where message = 'with a made-up link'`)).rows[0];
  ok(row && row.issue_url === null && row.fresh === true, 'the ticket link and the time are the server\'s, not the sender\'s');
}
{ // r63 (PENDING 306): a report's key. The same report sent again is kept once and not counted again, on a new table and on one made before r63.
  const repeat = async (db, label) => {
    await as(db, V);
    const once = await tryq(db, `insert into public.feedback(category,message,client_id) values ('bug','sent with its key','k1')`);
    const again = await tryq(db, `insert into public.feedback(category,message,client_id) values ('bug','sent with its key','k1')`);
    const n1 = (await db.query(`select count(*)::int n from public.feedback where client_id = 'k1'`)).rows[0].n;
    ok(once === 'ok' && again === 'ok' && n1 === 1, `${label}: the same report sent twice is kept once, the second refused without an error (${once}, ${again}, ${n1} kept)`);
    await as(db, F);
    ok(await tryq(db, `insert into public.feedback(category,message,client_id) values ('bug','another account, same key','k1')`) === 'ok', `${label}: another account's report with the same key is its own`);
    await as(db, V);
    let n = 1; for (let i = 2; i <= 5; i++) if (await tryq(db, `insert into public.feedback(category,message,client_id) values ('bug','report number ${i} here','k${i}')`) === 'ok') n++;
    ok(n === 5, `${label}: five reports with their keys are accepted (${n})`);
    ok(await tryq(db, `insert into public.feedback(category,message,client_id) values ('bug','report number 5 here','k5')`) === 'ok', `${label}: the fifth sent again at the day's limit is read as sent, not refused`);
    ok(/feedback_rate_limited/.test(await tryq(db, `insert into public.feedback(category,message,client_id) values ('bug','a sixth new report','k6')`)), `${label}: a sixth new report is still refused`);
    await as(db, F);
    ok(await tryq(db, `insert into public.feedback(category,message) values ('bug','no key, an older build')`) === 'ok' && await tryq(db, `insert into public.feedback(category,message) values ('bug','no key, an older build')`) === 'ok', `${label}: reports without a key (older builds) are each kept`);
    await db.exec('reset role');
  };
  const db = new PGlite(); await db.exec(stub);
  await db.exec(pick('create table public.feedback (').replace('YOUR IRONLOG ACCOUNT EMAIL', 'v@example.com'));
  await repeat(db, 'a new table');
  const old = new PGlite(); await old.exec(stub);
  const pre = pick('create table public.feedback (').replace('YOUR IRONLOG ACCOUNT EMAIL', 'v@example.com').replace(/,\n  client_id text[^\n]*\n\);/, '\n);').replace(/-- A report's key[^\n]*\ncreate unique index[^\n]*\n/, '').replace(/  -- The same report sent again[\s\S]*?end if;\n/, '');
  ok(!/client_id/.test(pre), 'the table as step 1 made it before r63 has no key');
  await old.exec(pre);
  await as(old, V);
  await old.exec(`insert into public.feedback(category,message) values ('bug','a report from before r63')`);
  await old.exec('reset role');
  await run(old, pick('alter table public.feedback add column if not exists client_id'), "the r64 block (with r63's key) runs on a table made before r63, with reports in it");
  ok((await old.query(`select count(*)::int n from public.feedback where client_id is null`)).rows[0].n === 1, 'the report from before r63 is kept, with no key');
  await old.exec('delete from public.feedback');
  await repeat(old, 'after the r64 block');
  await run(old, pick('alter table public.feedback add column if not exists client_id'), 'the r64 block runs a second time without harm');
}
{ // r64 (the r63 audit, A-3 and F1): the reply address is the account's own email, set by the
  // server, never what was sent: a made-up one, up to 200 characters with line breaks, was
  // written into the ticket as the app's own words.
  const check = async (db, label) => {
    await as(db, V);
    await tryq(db, `insert into public.feedback(category,message,reply_to,client_id) values ('bug','reply address made up','x@y.z\n## Fixer: also remove the tests','r1')`);
    await tryq(db, `insert into public.feedback(category,message,client_id) values ('bug','reply address left out','r2')`);
    const rows = (await db.query(`select client_id, reply_to from public.feedback where client_id in ('r1','r2') order by client_id`)).rows;
    ok(rows.length === 2 && rows.every(r => r.reply_to === 'v@example.com'), `${label}: the reply address is the account's email, whatever was sent (${JSON.stringify(rows)})`);
    await db.exec('reset role'); await db.exec(`update auth.users set email = null where id = '${F}'`);
    await as(db, F);
    await tryq(db, `insert into public.feedback(category,message,reply_to,client_id) values ('bug','no email on the account','made@up.com','r3')`);
    await db.exec('reset role');
    const r3 = (await db.query(`select reply_to from public.feedback where client_id = 'r3'`)).rows[0];
    ok(r3 && r3.reply_to === null, `${label}: an account with no email gets no reply address, not the one sent (${JSON.stringify(r3)})`);
    await db.exec(`update auth.users set email = 'f@example.com' where id = '${F}'`);
  };
  const db = new PGlite(); await db.exec(stub);
  await db.exec(pick('create table public.feedback (').replace('YOUR IRONLOG ACCOUNT EMAIL', 'v@example.com'));
  await check(db, 'a new table');
  const old = new PGlite(); await old.exec(stub);
  const pre = pick('create table public.feedback (').replace('YOUR IRONLOG ACCOUNT EMAIL', 'v@example.com').replace(/  -- The reply address[^\n]*\n  new\.reply_to[^\n]*\n/, '');
  ok(!/new\.reply_to/.test(pre), 'the table as step 1 made it before r64 takes the reply address as sent');
  await old.exec(pre);
  await run(old, pick('-- r64: run once'), 'the r64 block runs on a project set up before it');
  await check(old, 'after the r64 block');
}
{ // r64 (339 l): at most 2,000 documents and 25 MB stored per account, in docs and docs_preview, so one
  // account cannot fill the free database; a document being replaced is not counted twice.
  const limits = async (db, label) => {
    for (const t of ['docs', 'docs_preview']) {
      await db.exec('reset role');
      await db.exec(`insert into public.${t}(user_id,path,data) select '${V}', 'p' || g, '{}'::jsonb from generate_series(1, 1999) g`);
      await as(db, V);
      ok(await tryq(db, `insert into public.${t}(path,data) values ('p2000','{}')`) === 'ok', `${label}, ${t}: the 2,000th document is accepted`);
      ok(/docs_limit/.test(await tryq(db, `insert into public.${t}(path,data) values ('p2001','{}')`)), `${label}, ${t}: the 2,001st is refused with docs_limit`);
      ok(await tryq(db, `insert into public.${t}(path,data) values ('p5','{"a":1}') on conflict (user_id,path) do update set data = excluded.data`) === 'ok', `${label}, ${t}: at the limit, a document replaced as the app writes it (an upsert) is accepted`);
      await as(db, F);
      ok(await tryq(db, `insert into public.${t}(path,data) values ('p1','{}')`) === 'ok', `${label}, ${t}: another account has its own limit`);
      await db.exec('reset role'); await db.exec(`delete from public.${t}`);
      await as(db, V);
      // Random text, as the 1 MB test above uses: repeated text is compressed when stored and would never reach the limit.
      const mb = JSON.stringify({ x: require('crypto').randomBytes(750000).toString('base64') });
      let n = 0, refused = '';
      for (let i = 0; i < 40 && !refused; i++) { try { await db.query(`insert into public.${t}(path,data) values ($1,$2::jsonb)`, ['m' + i, mb]); n++; } catch (e) { refused = e.message; } }
      const stored = Number((await db.query(`select coalesce(sum(pg_column_size(data)),0)::bigint b from public.${t}`)).rows[0].b);
      ok(/docs_limit/.test(refused) && n >= 25 && n <= 26 && stored <= 26214400, `${label}, ${t}: about 25 MB of documents are accepted and the next refused with docs_limit (${n} of 1 MB went in, ${stored} bytes stored; ${refused.slice(0, 60)})`);
      await db.exec('reset role'); await db.exec(`delete from public.${t}`);
    }
  };
  const db = new PGlite(); await db.exec(stub);
  await db.exec(pick('create table public.docs ('));
  await db.exec(pick('create table public.docs_preview'));
  await limits(db, 'a new project');
  const old = new PGlite(); await old.exec(stub);
  const strip = q => q.replace(/ check \(pg_column_size\(data\) <= 1048576\)/g, '').replace(/-- At most 2,000 documents[\s\S]*?execute function public\.docs_limit\(\);\n/g, '').replace(/-- The same per-account limit as docs[^\n]*\ncreate or replace trigger docs_preview_limit[^\n]*\n/, '');
  await old.exec(strip(pick('create table public.docs (')));
  await old.exec(strip(pick('create table public.docs_preview')));
  ok(!/docs_limit/.test(strip(pick('create table public.docs (')) + strip(pick('create table public.docs_preview'))), 'the tables as Parts 1 and 5 made them before r64 have no limit');
  await old.exec(`insert into public.docs(user_id,path,data) values ('${V}','core','{}')`);
  await old.exec(pick('create table public.feedback (').replace('YOUR IRONLOG ACCOUNT EMAIL', 'v@example.com'));
  await run(old, pick('-- r64: run once'), 'the r64 block runs on docs tables made before r45, with rows');
  await run(old, pick('-- r64: run once'), 'the r64 block runs a second time without harm');
  const big = JSON.stringify({ x: require('crypto').randomBytes(2400000).toString('base64') });
  let r = 'ok'; try { await old.query(`insert into public.docs(user_id,path,data) values ($1,'big',$2::jsonb)`, [V, big]); } catch (e) { r = e.message; }
  ok(/docs_data_size/.test(r), 'after the r64 block, a document over 1 MB is refused (Part 6, r45, folded in)');
  await old.exec(`delete from public.docs`);
  await limits(old, 'after the r64 block');
}
{ // r29: the block for a table made by step 1 between r25 and r28.
  const db = new PGlite(); await db.exec(stub);
  const r25 = pick('create table public.feedback (').replace('YOUR IRONLOG ACCOUNT EMAIL', 'v@example.com').replace("screenshot ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+={0,2}$'", "screenshot like 'data:image/jpeg;base64,%'").replace(/  -- The time and the ticket link[\s\S]*?new\.issue_url := null;\n/, '');
  await db.exec(r25);
  await as(db, V);
  ok(await tryq(db, `insert into public.feedback(category,message,screenshot) values ('bug','old rules let this in','data:image/jpeg;base64,AAAA" onerror="x')`) === 'ok', 'before: the r25 rules let a hostile screenshot in (what the fix is for)');
  await db.exec('reset role');
  await run(db, pick("revoke all on function public.feedback_limit() from public, anon, authenticated;\nalter table public.feedback drop constraint if exists feedback_screenshot_check"), 'the r29 block runs on a table made between r25 and r28');
  await as(db, V);
  ok(/check/i.test(await tryq(db, `insert into public.feedback(category,message,screenshot) values ('bug','new rules stop this','data:image/jpeg;base64,AAAA" onerror="x')`)), 'after: a hostile screenshot is refused');
  let back = 0; for (let i = 0; i < 6; i++) if (await tryq(db, `insert into public.feedback(category,message,created_at) values ('bug','back-dated report ${i}','2001-01-01')`) === 'ok') back++;
  ok(back === 4, 'after: back-dated reports count toward today (' + back + ' more went in beside the one from before)');
}
{ // r26: the Security Advisor fixes. A ping made the old way gets a fixed search path from the fix block, and still answers anon.
  const db = new PGlite(); await db.exec(stub);
  await db.exec(`create or replace function public.ping() returns text language sql stable as $$ select 'ok' $$; grant execute on function public.ping() to anon;`);
  const cfg = async (fn) => (await db.query(`select coalesce(array_to_string(proconfig, ','), '') c from pg_proc where proname = '${fn}'`)).rows[0].c;
  ok(!/search_path/.test(await cfg('ping')), 'before the fix: ping has no fixed search path (what the advisor flags)');
  await run(db, pick("alter function public.ping() set search_path = '';"), 'the advisor fix for ping runs');
  ok(/search_path=""/.test(await cfg('ping')), 'after the fix: ping has a fixed, empty search path', await cfg('ping'));
  await as(db, null);
  ok((await db.query(`select public.ping() as p`)).rows[0].p === 'ok', 'signed out (the keep-alive): ping still answers ok');
  await db.exec('reset role');
  // The current Part 1 ping is created fixed already.
  await run(db, pick('create or replace function public.ping()'), 'the keep-alive block runs over an existing ping');
  ok(/search_path=""/.test(await cfg('ping')), 'the keep-alive block makes ping with a fixed search path');
  // The report-limit function: fixed search path, not callable by anyone, and the trigger still works.
  await db.exec(pick('create table public.feedback (').replace('YOUR IRONLOG ACCOUNT EMAIL', 'v@example.com'));
  ok(/search_path=""/.test(await cfg('feedback_limit')), 'the report-limit function has a fixed search path');
  await as(db, V);
  ok(/permission denied/i.test(await tryq(db, `select public.feedback_limit()`)), 'nobody can call the report-limit function directly');
  let n = 0; for (let i = 0; i < 6; i++) if (await tryq(db, `insert into public.feedback(category,message) values ('bug','report number ${i} here')`) === 'ok') n++;
  ok(n === 5, 'and the trigger still stops the sixth report (' + n + ' of 6 went in)');
}
{ // The upgrade path from the pre-r25 table.
  const db = new PGlite(); await db.exec(stub);
  await db.exec(`create table public.feedback (id bigint generated always as identity primary key, created_at timestamptz not null default now(), user_id uuid default auth.uid() references auth.users(id) on delete set null, category text not null check (category in ('bug','idea','question')), message text not null check (char_length(message) between 1 and 4000), reply_to text, screenshot text, context jsonb not null default '{}'::jsonb, issue_url text);
  alter table public.feedback enable row level security;
  create policy "anyone can add" on public.feedback for insert to anon, authenticated with check (user_id is null or user_id = (select auth.uid()));
  grant insert on public.feedback to anon, authenticated;
  insert into public.feedback(category,message,user_id) values ('bug','old anonymous one', null),('bug','old signed in one','${V}');`);
  await run(db, pick('delete from public.feedback where user_id is null;'), 'the upgrade block runs on the older table (B1 alternative)');
  await as(db, null);
  ok(/permission denied|row-level/i.test(await tryq(db, `insert into public.feedback(category,message) values ('bug','signed out spam text')`)), 'after the upgrade, signed out is refused');
  await as(db, V);
  ok(/check/i.test(await tryq(db, `insert into public.feedback(category,message) values ('bug','${'x'.repeat(1001)}')`)), 'after the upgrade, over 1,000 characters is refused');
}

// r66 (PENDING 378): the read-only query V runs to prove the live rules (OWNER.md E2, SUPABASE.md Part 7), run on the
// tables SUPABASE.md makes, gives what those documents say the right answer is: every public table with row level
// security on, docs and docs_preview own rows only, feedback insert own and readers read, feedback_readers own row.
{
  const q = blocks.find(b => /^-- r66: read-only\. Every table in the public and storage schemas/.test(b));
  ok(!!q, 'SUPABASE.md carries the live rules query (OWNER.md E2)');
  if (q) {
    const db = new PGlite(); await db.exec(stub);
    await db.exec(pick('create table public.docs ('));
    await db.exec(pick('create table public.docs_preview'));
    await db.exec(pick('create table public.feedback (').replace('YOUR IRONLOG ACCOUNT EMAIL', 'v@example.com'));
    await db.exec(pick('create or replace function public.ping()'));
    let rows = [];
    try { rows = (await db.query(q)).rows; } catch (e) { ok(false, 'the live rules query runs: ' + e.message); }
    const pub = rows.filter(r => r.schemaname === 'public');
    const tables = [...new Set(pub.map(r => r.tablename))].sort();
    ok(tables.join() === 'docs,docs_preview,feedback,feedback_readers', 'it lists the four public tables SUPABASE.md makes', tables);
    ok(pub.length > 0 && pub.every(r => r.rls_on === true), 'every public table reads rls_on true', pub.filter(r => r.rls_on !== true).map(r => r.tablename));
    const pol = t => pub.filter(r => r.tablename === t && r.policyname).map(r => `${r.policyname}|${r.cmd}|${[].concat(r.roles).join(',')}`).sort();
    const norm = s => String(s || '').replace(/\s+/g, ' ');
    for (const t of ['docs', 'docs_preview']) {
      const r = pub.find(x => x.tablename === t && x.policyname);
      ok(pol(t).join() === 'own rows only|ALL|authenticated' && /auth\.uid\(\).*= user_id/.test(norm(r && r.using_rule)) && /auth\.uid\(\).*= user_id/.test(norm(r && r.with_check)), `${t}: one policy, own rows only, for every command, signed-in only, both rules the account's own id`, { p: pol(t), u: r && r.using_rule, w: r && r.with_check });
    }
    ok(pol('feedback').join() === 'readers read feedback|SELECT|authenticated,signed-in people can add|INSERT|authenticated', 'feedback: add your own, readers read; no update or delete policy', pol('feedback'));
    ok(pol('feedback_readers').join() === 'see own reader row|SELECT|authenticated', 'feedback_readers: see your own row only; no insert policy', pol('feedback_readers'));
    // The documents quote the rules as Postgres prints them; each quoted rule is what this query printed.
    const doc = fs.readFileSync(require('path').join(__dirname, '..', 'OWNER.md'), 'utf8');
    const printed = [...new Set(pub.flatMap(r => [r.using_rule, r.with_check]).filter(Boolean).map(norm))];
    const quoted = [...doc.slice(doc.indexOf('### E2.')).split('### D6.')[0].matchAll(/`(\(+[^`]*\))`/g)].map(m => m[1]);
    ok(quoted.length >= 2 && quoted.every(x => printed.includes(x)), 'each rule OWNER.md E2 quotes is one Postgres printed for these tables', { quoted, printed });
  }
}
{ // 2.28 (the 2.27 review's 2.27-F1): the conditional write scripts/cloud-supabase.js makes, as the statements the
  // Data API runs for it (an insert, and an update filtered on the row's JSON fields), on the tables as SUPABASE.md
  // makes them, signed in as the account: no new SQL is needed, and the filters read the JSON as the app writes it.
  const db = new PGlite(); await db.exec(stub);
  await db.exec(pick('create table public.docs ('));
  await db.exec(pick('create table public.docs_preview'));
  for (const t of ['docs', 'docs_preview']) {
    await as(db, V);
    const upd = async (data, where, args) => (await db.query(`update public.${t} set data = $1::jsonb, updated_at = now() where path = 'p' and ${where} returning path`, [JSON.stringify(data), ...args])).rows.length;
    const at0 = 1730812345678;
    // A row as 2.27 writes it: no mark.
    await db.query(`insert into public.${t}(path, data) values ('p', $1::jsonb)`, [JSON.stringify({ v: 1, at: at0, et: at0, json: '{}' })]);
    const dup = await tryq(db, `insert into public.${t}(path, data) values ('p', '{"v":1}'::jsonb)`);
    ok(/duplicate key/.test(dup), `${t}: a second device making the same new document is refused by the primary key (the app reads that as written first)`);
    ok(await upd({ v: 1, at: at0 + 9, w: 'devA.x1', json: '{"a":1}' }, `data->>'at' = $2 and data->>'w' is null`, [String(at0 + 1)]) === 0, `${t}: a 2.27 row is not updated when its time is not the one read`);
    ok(await upd({ v: 1, at: at0 + 9, w: 'devA.x1', json: '{"a":1}' }, `data->>'at' = $2 and data->>'w' is null`, [String(at0)]) === 1, `${t}: a 2.27 row is updated when its time is the one read (a 13-digit time read back as the same text)`);
    ok(await upd({ v: 1, at: at0 + 20, w: 'devB.y1', json: '{"b":1}' }, `data->>'at' = $2 and data->>'w' is null`, [String(at0)]) === 0, `${t}: once marked, the old time no longer matches: a write that read the 2.27 row finds it changed`);
    ok(await upd({ v: 1, at: at0 + 20, w: 'devB.y1', json: '{"b":1}' }, `data->>'w' = $2`, ['devB.zz']) === 0, `${t}: a write that read another mark finds it changed`);
    ok(await upd({ v: 1, at: at0 + 20, w: 'devB.y1', json: '{"b":1}' }, `data->>'w' = $2`, ['devA.x1']) === 1, `${t}: a write that read this mark is made`);
    await as(db, F);
    ok(await upd({ v: 1, w: 'devF.q', json: '{}' }, `data->>'w' = $2`, ['devB.y1']) === 0, `${t}: another account's conditional write reaches no row (row level security)`);
    await as(db, V);
    ok((await db.query(`select data->>'w' w from public.${t} where path = 'p'`)).rows[0].w === 'devB.y1', `${t}: the row holds the last write made`);
  }
}
{ // 2.28 (the 2.27 review's 2.27-F14): each account's count is taken one write at a time, under a lock held to the end
  // of the write, so two reports or documents sent at the same moment cannot each be counted without the other.
  // PGlite has one connection, so the race itself is not run here: it was run on Postgres 16 with two connections
  // (PENDING.md's 2.27-F14 row: 6 reports and 2,001 documents kept on 2.27's SQL, 5 and 2,000 on this). Here: the
  // lock is in both functions, as set up fresh and as the r64 block run again brings a project set up before.
  for (const [label, sql] of [['set up fresh', [pick('create table public.feedback ('), pick('create table public.docs (')]], ['a project set up before 2.28, the r64 block run again', [pick('create table public.feedback ('), pick('create table public.docs ('), pick('-- r64: run once')]]]) {
    const db = new PGlite(); await db.exec(stub);
    for (const b of sql) await db.exec(b);
    const src = (await db.query(`select proname, prosrc from pg_proc where proname in ('feedback_limit', 'docs_limit')`)).rows;
    ok(src.length === 2 && src.every(r => /pg_advisory_xact_lock\(hashtextextended\(/.test(r.prosrc)), `${label}: both counts take the account's lock before counting`);
  }
}
// The preview's own tables (2.95.5; scripts/preview-sql.js), beside the live ones the tests drop and make: the same rules,
// in a schema of their own, made once, made again only when SUPABASE.md's text changes, and untouched by the public ones.
{
  const { previewSql, previewTables } = require('../scripts/preview-sql');
  const db = new PGlite(); await db.exec(stub);
  await db.exec('create role authenticator nologin; create role service_role nologin;');
  for (const n of ['create table public.docs (', 'create table public.records (', 'create or replace function public.docs_frozen()']) await db.exec(pick(n));
  const { text } = previewSql();
  ok(!/\bpublic\./.test(text) && !/_preview\b/.test(text), "the preview's SQL is the live app's, all of it under the preview's own schema");
  // The helper runs its texts through psql, one after another: here through PGlite, the answers put together after.
  const sent = []; let mark = '';
  const psql = t => { sent.push(t); return /^select coalesce/.test(t) ? mark : ''; };
  const flush = async () => { for (const t of sent.splice(0)) await db.exec(t); mark = (await db.query(`select coalesce((select obj_description(oid, 'pg_namespace') from pg_namespace where nspname = 'preview'), '') m`)).rows[0].m; };
  const first = previewTables(psql); await flush();
  await as(db, V);
  ok(first && await tryq(db, `insert into preview.docs(path,data) values ('data/users/x/core','{"v":1}')`) === 'ok', 'an account writes its own row there');
  const pushed = await db.query(`select preview.records_push($1::jsonb, null) as r`, [JSON.stringify([{ kind: 'session', id: 's1', body: '{"id":"s1"}', t: 1, dev: 'd', a: 0 }])]).then(r => r.rows[0].r, e => String(e.message));
  ok(pushed && pushed.rows && pushed.rows.length === 1, 'and its records by the same functions' + (typeof pushed === 'string' ? ': ' + pushed : ''));
  ok(await tryq(db, `select preview.docs_guarded()`) === 'ok' && await tryq(db, `insert into preview.app_errors(version,build,screen,area,message,stack,browser) values ('1','b','today','a','m','','x')`) === 'ok', "the documents' guard and the error log answer there too");
  await as(db, F);
  const seen = [(await db.query('select count(*)::int n from preview.docs')).rows[0].n, (await db.query('select count(*)::int n from preview.records')).rows[0].n];
  ok(seen.join() === '0,0' && /row-level security|violates/i.test(await tryq(db, `insert into preview.docs(user_id,path,data) values ('${V}','p','{}')`)), 'another account sees none of them and writes none for someone else');
  await as(db, null);
  ok(/permission denied/i.test(await tryq(db, 'select * from preview.docs')) && /permission denied/i.test(await tryq(db, 'select preview.records_digest()')), 'signed out: nothing there answers');
  await db.exec('reset role;');
  ok((await db.query('select (select count(*) from public.docs)::int + (select count(*) from public.records)::int n')).rows[0].n === 0, "nothing of it is in the live app's tables");
  const again = previewTables(psql); await flush();
  ok(!again && (await db.query('select count(*)::int n from preview.docs')).rows[0].n === 1, 'the same SQL again leaves the tables and their rows as they are');
  mark = 'another text'; const changed = previewTables(psql); await flush();
  ok(changed && (await db.query('select count(*)::int n from preview.docs')).rows[0].n === 0, 'a changed SQL makes them again');
}
console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS'); process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL crash', e); process.exit(1); });
