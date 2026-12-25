// One lifter's data given back from a nightly backup (2.96; OWNER.md, "Give one lifter their data back"). It reads the
// rows one account had in the backup and writes the SQL that puts back each one the account no longer holds: what it
// holds now is never changed, so workouts logged since stay as they are. Each row goes back with a new time, because the
// account keeps a deletion over any older copy: rows put back as they were change nothing, and say nothing.
//
//   node scripts/restore-one.js <public.dump> <the account's id> > give-back.sql
//
// <public.dump> is in the backup once it is decrypted. The SQL is pasted in Supabase's SQL Editor by V; nothing here
// reaches the live database.
const { spawnSync } = require('child_process');

/** What says how the account is saved, on which phones, and the workout in progress of that night: never put back. */
const NOT_THE_LOG = ['meta', 'device', 'frozen', 'draft'];
const ESC = { b: '\b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v' };
/** One field of COPY's text, as the value it stands for. */
const value = s => (s === '\\N' ? null : s.replace(/\\(.)/g, (m, c) => ESC[c] || c));
/** The rows of `public.records` in the text `pg_restore` writes, as objects. */
function rowsOf(text) {
  const m = /^COPY public\.records \(([^)]*)\) FROM stdin;\n([\s\S]*?)^\\\.$/m.exec(text);
  if (!m) throw new Error('the backup holds no rows of public.records');
  const cols = m[1].split(',').map(c => c.trim().replace(/"/g, ''));
  return m[2]
    .split('\n')
    .filter(Boolean)
    .map(l => Object.fromEntries(l.split('\t').map((v, i) => [cols[i], value(v)])));
}
/** The SQL that gives account `uid` back what it held in the backup `text` and no longer holds. */
function restoreSql(text, uid) {
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(uid)) throw new Error('that is not an account id');
  // A copy its own mark deletes was already deleted that night.
  const held = r => r.body !== null && !(r.gone_saw !== null && r.gone_saw === r.t && r.gone_saw_dev === r.dev);
  const rows = rowsOf(text)
    .filter(r => r.user_id === uid && held(r) && !NOT_THE_LOG.includes(r.kind))
    .map(({ kind, id, body }) => ({ kind, id, body }));
  if (!rows.length) throw new Error('the backup holds nothing of that account');
  const json = JSON.stringify(rows);
  let tag = 'back';
  while (json.includes('$' + tag + '$')) tag += 'k';
  const quoted = '$' + tag + '$' + json + '$' + tag + '$';
  return `-- Gives one account back the ${rows.length} records a backup held, each only where the account no longer holds it.
-- What the account holds now is not changed, and a second run changes nothing.
with b as (
  select * from jsonb_to_recordset(${quoted}::jsonb) as x(kind text, id text, body text)
)
insert into public.records (user_id, kind, id, body, t, dev, a)
select '${uid}', b.kind, b.id, b.body,
  greatest((extract(epoch from now()) * 1000)::bigint, coalesce(r.t, 0) + 1, coalesce(r.gone_saw, 0) + 1), 'restore', 0
from b left join public.records r on r.user_id = '${uid}' and r.kind = b.kind and r.id = b.id
where r.id is null or r.body is null or (r.gone_saw is not distinct from r.t and r.gone_saw_dev is not distinct from r.dev)
on conflict (user_id, kind, id) do update set body = excluded.body, t = excluded.t, dev = excluded.dev, a = excluded.a
returning kind, id;
`;
}
module.exports = { restoreSql };

if (require.main === module) {
  const [dump, uid] = process.argv.slice(2);
  if (!dump || !uid) {
    console.error("usage: node scripts/restore-one.js <public.dump> <the account's id>");
    process.exit(2);
  }
  const r = spawnSync('pg_restore', ['--data-only', '--schema', 'public', '--table', 'records', '-f', '-', dump], {
    encoding: 'utf8',
    maxBuffer: 1 << 30
  });
  if (r.status !== 0) {
    console.error('pg_restore failed: ' + (r.stderr || String(r.error)).split('\n')[0]);
    process.exit(1);
  }
  try {
    process.stdout.write(restoreSql(r.stdout, uid));
  } catch (e) {
    console.error(String(e.message));
    process.exit(1);
  }
}
