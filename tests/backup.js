// The nightly backup (scripts/backup.js, 2.95.1; docs/OPERATIONS.md, Data), on a Postgres server standing in for the
// account's database: SUPABASE.md's tables with Supabase's roles and auth stood in, two accounts and their rows. The copy
// is made, encrypted and restored into an empty database with every count matching; the encrypted file holds none of
// the data as text and does not open without the passphrase; a restore that lost rows fails, so a passing drill proves
// something. The GitHub workflow runs it in the job `backup` beside a Postgres service.
//   PGHOST=127.0.0.1 PGPORT=5432 PGUSER=postgres PGPASSWORD=... node tests/backup.js
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { rowsSql, uuidOf } = require('./rowsdb');
const fails = [];
const ok = (c, m, x) => {
  if (!c) fails.push(m);
  console.log((c ? 'ok   ' : 'FAIL ') + m + (c || x === undefined ? '' : ' ' + JSON.stringify(x).slice(0, 700)));
  return !!c;
};
if (!process.env.PGHOST) {
  const must = process.env.BACKUP_MUST === '1';
  // tests/run.js reads a suite as passed by its last line; here nothing was checked, and the line before says so.
  console.log(
    must
      ? 'FAIL no Postgres server given to this job (PGHOST)'
      : 'note skipped: no Postgres server (set PGHOST, PGPORT, PGUSER); the GitHub workflow runs this suite in a job of its own\nALL PASS (nothing run here)'
  );
  process.exit(must ? 1 : 0);
}
const { PGHOST, PGPORT = '5432', PGUSER = 'postgres', PGPASSWORD = '' } = process.env;
const url = db =>
  `postgresql://${encodeURIComponent(PGUSER)}:${encodeURIComponent(PGPASSWORD)}@${PGHOST}:${PGPORT}/${db}`;
const psql = (db, sql) =>
  spawnSync('psql', ['-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', '-d', url(db)], { input: sql, encoding: 'utf8' });
const cfg = require('../scripts/config');
const LIVE = `${cfg.STORAGE_ID}_live_${process.pid}`;
const V = uuidOf('v'),
  F = uuidOf('friend');
const STUB = `
do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
create schema auth; grant usage on schema auth to anon, authenticated;
create table auth.users (id uuid primary key, email text);
create table auth.identities (id uuid primary key, user_id uuid references auth.users(id), provider text);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant execute on function auth.uid() to anon, authenticated;
grant usage on schema public to anon, authenticated;`;
const SECRET = 'bench 185x8 knee-note-7731';
const backup = (env, out) =>
  spawnSync('node', [path.join(__dirname, '..', 'scripts', 'backup.js')], {
    encoding: 'utf8',
    env: {
      ...process.env,
      SRC_URL: url(LIVE),
      DRILL_URL: url('postgres'),
      PASSPHRASE: 'correct horse battery staple',
      OUT: out,
      ...env
    }
  });

(() => {
  const made = psql('postgres', `create database ${LIVE}`);
  if (made.status !== 0) {
    console.log('FAIL could not make the stand-in database: ' + made.stderr.split('\n')[0]);
    process.exit(1);
  }
  try {
    const sql = rowsSql();
    for (const part of [STUB, sql.docs, sql.records, sql.records_preview]) {
      const r = psql(LIVE, part);
      if (r.status !== 0) throw new Error(r.stderr.split('\n')[0]);
    }
    const rows = [];
    for (const [who, mail] of [
      [V, 'v@example.com'],
      [F, 'friend@example.com']
    ]) {
      rows.push(
        `insert into auth.users values ('${who}', '${mail}');`,
        `insert into auth.identities values ('${uuidOf(who + 'i')}', '${who}', 'email');`
      );
      for (let i = 0; i < 25; i++)
        rows.push(
          `insert into public.records (user_id, kind, id, body, seq) values ('${who}', 'session', 's${i}', '${SECRET} ${i}', ${i + 1});`
        );
    }
    rows.push(`insert into public.docs (user_id, path, data) values ('${V}', 'log', '{"note": "${SECRET}"}'::jsonb);`);
    const seeded = psql(LIVE, rows.join('\n'));
    ok(
      seeded.status === 0,
      'the stand-in database holds two accounts, 50 rows and a document',
      seeded.stderr.split('\n')[0]
    );

    const out = fs.mkdtempSync(path.join(os.tmpdir(), `${cfg.STORAGE_ID}-backup-test-`));
    const r = backup({}, out);
    const files = fs.readdirSync(out);
    ok(
      r.status === 0 &&
        /^ok   backed up and restored: \d+ tables, 51 rows and 2 accounts, every count matching/.test(r.stdout),
      'backed up, restored into an empty database, every table and account counted the same',
      (r.stdout + r.stderr).slice(-600)
    );
    ok(
      files.length === 1 && new RegExp(`^${cfg.FILE_PREFIX}-backup-\\d{4}-\\d{2}-\\d{2}\\.tar\\.gpg$`).test(files[0]),
      'one encrypted file is kept, and nothing else',
      files
    );
    const bytes = files.length ? fs.readFileSync(path.join(out, files[0])) : Buffer.alloc(0);
    ok(
      bytes.length > 0 && !bytes.includes(SECRET) && !bytes.includes('v@example.com') && !bytes.includes('COPY public'),
      'the kept file holds none of the data, an email or the dump as text',
      bytes.length
    );
    const wrong = spawnSync(
      'gpg',
      [
        '--batch',
        '--quiet',
        '--pinentry-mode',
        'loopback',
        '--passphrase-fd',
        '0',
        '--decrypt',
        '-o',
        '/dev/null',
        path.join(out, files[0] || 'none')
      ],
      { input: 'wrong passphrase', encoding: 'utf8' }
    );
    ok(wrong.status !== 0, 'it does not open without the passphrase');
    ok(
      !/example\.com|knee-note/.test(r.stdout + r.stderr),
      'nothing printed names an account or holds its data (the log of a public repository is public)'
    );

    // One account given back what it lost, from the kept file, by the steps OWNER.md gives (scripts/restore-one.js).
    const open = path.join(out, 'open');
    fs.mkdirSync(open);
    spawnSync(
      'gpg',
      ['--batch', '--quiet', '--pinentry-mode', 'loopback', '--passphrase-fd', '0', '--decrypt', '-o', path.join(open, 'b.tar'), path.join(out, files[0] || 'none')],
      { input: 'correct horse battery staple', encoding: 'utf8' }
    );
    spawnSync('tar', ['-xf', path.join(open, 'b.tar'), '-C', open]);
    const lost = psql(LIVE, `update public.records set gone_saw = t, gone_saw_dev = dev, gone_good = true, gone_t = 5, gone_dev = 'x' where id in ('s3', 's7');`);
    const one = spawnSync('node', [path.join(__dirname, '..', 'scripts', 'restore-one.js'), path.join(open, 'public.dump'), F], { encoding: 'utf8' });
    const back = psql(LIVE, one.stdout),
      now = psql(LIVE, `select user_id, count(body) from public.records group by user_id order by 2;`).stdout.trim().split('\n');
    ok(
      lost.status === 0 && one.status === 0 && back.stdout.trim() === 'session|s3\nsession|s7' && now.join() === `${V}|23,${F}|25`,
      'a lifter whose workouts were deleted for good is given back the two of them, and the other account is not touched',
      [lost.stderr, one.stderr, back.stdout, back.stderr, now].map(x => String(x).slice(0, 200))
    );

    // A restore that lost rows must fail, or a passing drill proves nothing.
    const broken = backup(
      { BACKUP_BREAK: 'drop-rows' },
      fs.mkdtempSync(path.join(os.tmpdir(), `${cfg.STORAGE_ID}-backup-test-`))
    );
    ok(
      broken.status !== 0 && /^FAIL the restored copy does not hold every row/m.test(broken.stdout),
      "on a restore that lost a table's rows, the drill fails",
      broken.stdout.slice(-300)
    );
    // And no drill database is left behind.
    const left = psql('postgres', `select count(*) from pg_database where datname like '${cfg.STORAGE_ID}_drill_%'`);
    ok(left.stdout.trim() === '0', 'no drill database is left on the server', left.stdout.trim());
  } catch (e) {
    ok(false, 'the stand-in database was made from SUPABASE.md', String((e && e.message) || e));
  } finally {
    psql('postgres', `drop database if exists ${LIVE}`);
  }
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})();
