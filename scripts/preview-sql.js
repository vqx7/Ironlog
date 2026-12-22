// The preview's own tables (2.95.5, items 23 and 84), made in the test project from SUPABASE.md's own text for the live
// app: the documents, the rows, the documents' guard and the error log, in a schema named `preview`, which the tests that
// drop and make the public ones never touch. Run by tests/supabase-real.js in the workflow's job `supabase`, which holds
// the test project's address, so nothing here is pasted by hand and the preview always meets the SQL of the pull request
// it shows. Made again only when that SQL changes: the preview's accounts stay, their synced copies go, and each phone
// sends its log again.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

/** The live app's SQL from SUPABASE.md, written for the schema `preview`, and its fingerprint. */
function previewSql() {
  const sup = fs.readFileSync(path.join(__dirname, '..', 'SUPABASE.md'), 'utf8');
  const blocks = [...sup.matchAll(/```sql\n([\s\S]*?)```/g)].map(m => m[1]);
  const made = [
    'create table public.docs (',
    'create table public.records (',
    'create or replace function public.docs_frozen()'
  ].map(n => {
    const b = blocks.find(x => x.includes(n));
    if (!b) throw new Error('SUPABASE.md has no block with ' + n);
    return b.replace(/\bpublic\./g, 'preview.');
  });
  const text = [
    'drop schema if exists preview cascade;',
    'create schema preview;',
    'grant usage on schema preview to anon, authenticated;',
    ...made
  ].join('\n');
  return { text, print: crypto.createHash('sha256').update(text).digest('hex') };
}

/** Makes the preview's tables through `psql` (a text to run, its answer back) if the SQL changed, and has the project's
 *  Data API serve them. Answers whether they were made. */
function previewTables(psql) {
  const { text, print } = previewSql();
  const had = psql(
    `select coalesce(obj_description(oid, 'pg_namespace'), '') from pg_namespace where nspname = 'preview';`
  ).trim();
  if (had !== print) psql(`begin;\n${text}\ncomment on schema preview is '${print}';\ncommit;`);
  psql(`alter role authenticator set pgrst.db_schemas to 'public, graphql_public, preview';
notify pgrst, 'reload config';
notify pgrst, 'reload schema';`);
  return had !== print;
}

module.exports = { previewSql, previewTables };
