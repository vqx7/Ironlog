// The account's database backed up, encrypted, and proven to restore (2.95.1; docs/OPERATIONS.md, Data). Supabase's free
// plan keeps no backups. It runs every night in V's private repository, ironlog-backups, never in this one, which is
// public (V, 2026-12-21, NEW-384): that repository holds the two secrets and the files, and takes this script from one
// exact commit, checked by its contents (scripts/private-backup.yml, the job V pastes there). So a change here reaches
// the backups only when V pastes a new job; tests/hygiene.js 16 fails until private-backup.yml names the change. Nothing
// leaves this script unencrypted, and nothing it prints names a lifter or holds their data.
//
//   SRC_URL=postgres://...  PASSPHRASE=...  DRILL_URL=postgres://...  OUT=dir  node scripts/backup.js
//
// SRC_URL: the database to back up (the live project's session pooler address: GitHub's machines have no IPv6, which
// the project's direct address needs). PASSPHRASE: the key the file is encrypted with; V keeps it in his password
// manager, and the file cannot be opened without it. DRILL_URL: a throwaway Postgres server the copy is restored into
// to prove it, as its owner. OUT: where the encrypted file is written.
//
// It needs no npm package, so the job that holds these two secrets installs none (NEW-382): Node's own modules, and
// Postgres's, gpg's and tar's own programs.
//
// What is kept: every table of the public schema, whole (what the app stores), and the rows of auth.users and
// auth.identities (the accounts, so a lifter signs in again after a restore into a new project), as data. The drill
// rebuilds the public schema from the copy in an empty database, loads every row, and fails unless each table holds the
// count the source held when it was copied, and the copy holds every account.
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
// The app's name as package.json has it: scripts/config.js reads the app's own through a package (esbuild).
const NAME = require('../package.json').name;

const { SRC_URL, PASSPHRASE, DRILL_URL } = process.env;
const OUT = process.env.OUT || '.';
// tests/backup.js runs the drill on a copy broken on purpose, where it must fail.
const BREAK = process.env.BACKUP_BREAK || '';

/** Stops the run with `msg`, saying nothing of the data; the run's end says it and cleans up (below). */
class Stop extends Error {}
function fail(msg) {
  throw new Stop(msg);
}
/** One query's rows, tab-separated, from the database at `url`. */
function q(url, sql) {
  const r = spawnSync('psql', ['-X', '-q', '-At', '-F', '\t', '-v', 'ON_ERROR_STOP=1', '-d', url, '-c', sql], {
    encoding: 'utf8',
    maxBuffer: 64 << 20
  });
  if (r.status !== 0)
    fail(`a query failed: ${(r.stderr || '').split('\n')[0].replace(/postgres(ql)?:\/\/\S+/g, '(address)')}`);
  return r.stdout.trim();
}
/** Runs a tool, failing with its first error line and never the address it was given. */
function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 << 20, ...opts });
  if (r.status !== 0)
    fail(
      `${cmd} failed: ${(r.stderr || '').split('\n').find(Boolean) || r.status}`.replace(
        /postgres(ql)?:\/\/\S+/g,
        '(address)'
      )
    );
  return r;
}

/** The scratch folders and the drill's database, removed at the run's end however it ends. */
const cleanup = [];
function main() {
  if (!SRC_URL || !PASSPHRASE || !DRILL_URL) fail('SRC_URL, PASSPHRASE and DRILL_URL are each needed');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `${NAME}-backup-`));
  cleanup.push(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const day = new Date().toISOString().slice(0, 10);

  // 1. What the source holds: every public table and its rows, and the accounts, read before the copy is made.
  const tables = q(SRC_URL, "select tablename from pg_tables where schemaname = 'public' order by tablename")
    .split('\n')
    .filter(Boolean);
  if (!tables.length) fail('the source has no public tables');
  const counts = Object.fromEntries(tables.map(t => [t, Number(q(SRC_URL, `select count(*) from public."${t}"`))]));
  const authTables = ['users', 'identities'].filter(
    t => q(SRC_URL, `select to_regclass('auth.${t}') is not null`) === 't'
  );
  const accounts = authTables.includes('users') ? Number(q(SRC_URL, 'select count(*) from auth.users')) : 0;

  // 2. The copy: the public schema whole, and the accounts as data, in Postgres's own format.
  run('pg_dump', [
    '--format=custom',
    '--no-owner',
    '--no-privileges',
    '--schema=public',
    '-f',
    path.join(tmp, 'public.dump'),
    '-d',
    SRC_URL
  ]);
  if (authTables.length)
    run('pg_dump', [
      '--format=custom',
      '--data-only',
      ...authTables.flatMap(t => ['--table', `auth.${t}`]),
      '-f',
      path.join(tmp, 'auth.dump'),
      '-d',
      SRC_URL
    ]);
  fs.writeFileSync(path.join(tmp, 'counts.json'), JSON.stringify({ day, counts, accounts }));

  // 3. Encrypted with the passphrase before anything is written where it is kept; the plain files never leave tmp.
  const files = ['public.dump', 'counts.json', ...(authTables.length ? ['auth.dump'] : [])];
  run('tar', ['-cf', path.join(tmp, 'backup.tar'), '-C', tmp, ...files]);
  const enc = path.join(OUT, `${NAME}-backup-${day}.tar.gpg`);
  fs.mkdirSync(OUT, { recursive: true });
  run(
    'gpg',
    [
      '--batch',
      '--yes',
      '--quiet',
      '--pinentry-mode',
      'loopback',
      '--passphrase-fd',
      '0',
      '--symmetric',
      '--cipher-algo',
      'AES256',
      '-o',
      enc,
      path.join(tmp, 'backup.tar')
    ],
    { input: PASSPHRASE }
  );

  // 4. The drill, from the encrypted file alone: opened with the passphrase into a fresh folder, restored into an empty
  // database, every count compared.
  const back = fs.mkdtempSync(path.join(os.tmpdir(), `${NAME}-restore-`));
  cleanup.push(() => fs.rmSync(back, { recursive: true, force: true }));
  run(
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
      path.join(back, 'backup.tar'),
      enc
    ],
    { input: PASSPHRASE }
  );
  run('tar', ['-xf', path.join(back, 'backup.tar'), '-C', back]);
  const kept = JSON.parse(fs.readFileSync(path.join(back, 'counts.json'), 'utf8'));
  const db = `${NAME}_drill_${process.pid}`;
  q(DRILL_URL, `create database ${db}`);
  cleanup.push(() => spawnSync('psql', ['-X', '-q', '-d', DRILL_URL, '-c', `drop database if exists ${db}`]));
  const drill = DRILL_URL.replace(/\/[^/?]*(\?|$)/, `/${db}$1`);
  {
    // Supabase's roles and the parts of its auth schema the public tables name, as the SQL suites stand them in.
    q(
      drill,
      `do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
      do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
      do $$ begin create role service_role nologin; exception when duplicate_object then null; end $$;
      create schema if not exists auth; create table if not exists auth.users (id uuid primary key);
      create or replace function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;`
    );
    // The schema, then every row with the checks between tables held off (the accounts they name are not restored here).
    spawnSync(
      'pg_restore',
      ['--no-owner', '--no-privileges', '--schema-only', '-d', drill, path.join(back, 'public.dump')],
      { encoding: 'utf8' }
    );
    run('pg_restore', [
      '--no-owner',
      '--no-privileges',
      '--data-only',
      '--disable-triggers',
      '-d',
      drill,
      path.join(back, 'public.dump')
    ]);
    if (BREAK === 'drop-rows') q(drill, `delete from public."${tables.find(t => kept.counts[t] > 0) || tables[0]}"`);
    const wrong = tables.filter(
      t => Number(q(drill, `select count(*) from public."${t}"`)) !== kept.counts[t] || kept.counts[t] !== counts[t]
    );
    if (wrong.length) fail(`the restored copy does not hold every row: ${wrong.join(', ')}`);
    // The accounts: the copy holds a row for each (counted from its own text, so nothing is shown).
    if (authTables.includes('users')) {
      const sql = run('pg_restore', ['-f', '-', '--table', 'users', path.join(back, 'auth.dump')]).stdout;
      const m = sql.match(/^COPY auth\.users [^\n]*\n([\s\S]*?)^\\\.$/m);
      const n = m ? m[1].split('\n').filter(Boolean).length : 0;
      if (n !== accounts) fail(`the copy holds ${n} accounts of ${accounts}`);
    }
  }
  const rows = Object.values(counts).reduce((a, b) => a + b, 0);
  const kb = Math.ceil(fs.statSync(enc).size / 1024);
  console.log(
    `ok   backed up and restored: ${tables.length} tables, ${rows} rows and ${accounts} accounts, every count matching (${path.basename(enc)}, ${kb} KB)`
  );
}
try {
  main();
} catch (e) {
  console.log(
    `FAIL ${e instanceof Stop ? e.message : 'the backup stopped: ' + String((e && e.message) || e).replace(/postgres(ql)?:\/\/\S+/g, '(address)')}`
  );
  process.exitCode = 1;
} finally {
  for (const f of cleanup.reverse()) f();
}
