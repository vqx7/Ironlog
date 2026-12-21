// scripts/tested.js (2.95.1, PENDING.md NEW-271): main skips its second run of the suites only for the exact files a
// pull request already passed every job on. Run on real git histories made here, with GitHub's answers stood in for:
// a merge with the same files and a green head skips; a commit pushed straight to main, a merge whose files differ by
// one byte, a head whose run failed, is still running, or has none, and GitHub not answering each run every job.
// Fails on 2.95 (no scripts/tested.js).
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const fails = [];
const ok = (c, m, x) => {
  if (!c) {
    fails.push(m);
    console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 800) : '');
  } else console.log('ok  ', m);
  return !!c;
};
let tested;
try {
  ({ tested } = require('../scripts/tested'));
} catch (e) {
  ok(false, 'scripts/tested.js exists', e.message);
  console.log(`${fails.length} FAILED`);
  process.exit(1);
}

const REPO = 'owner/app';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tested-'));
const git = args =>
  execFileSync('git', args, {
    cwd: dir,
    encoding: 'utf8',
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 't',
      GIT_AUTHOR_EMAIL: 't@t',
      GIT_COMMITTER_NAME: 't',
      GIT_COMMITTER_EMAIL: 't@t'
    }
  });
const write = (f, t) => fs.writeFileSync(path.join(dir, f), t);
const sha = ref => git(['rev-parse', ref]).trim();

git(['init', '-q', '-b', 'main']);
write('app.txt', 'one\n');
git(['add', '.']);
git(['commit', '-qm', 'base']);
// A release branch, merged as a pull request: main's files then equal the branch's.
git(['checkout', '-qb', 'r1']);
write('app.txt', 'one\ntwo\n');
git(['commit', '-qam', 'release']);
const head = sha('HEAD');
git(['checkout', '-q', 'main']);
git(['merge', '-q', '--no-ff', 'r1', '-m', 'Merge pull request #1']);

/** GitHub's answer for a head: its `test` check runs, as given. */
const answer = runs => async url => {
  if (!url.includes(`/repos/${REPO}/commits/${head}/check-runs`)) throw new Error('asked for ' + url);
  return { check_runs: runs };
};
const run = (status, conclusion, slug = 'github-actions') => ({ name: 'test', status, conclusion, app: { slug } });

(async () => {
  try {
    let r = await tested({ git, get: answer([run('completed', 'success')]), repo: REPO });
    ok(
      r.tested === true && r.head === head,
      'a merge with the same files as its pull request head, whose run passed every job, skips the suites',
      r
    );

    r = await tested({ git, get: answer([run('completed', 'failure')]), repo: REPO });
    ok(r.tested === false, "the head's run failed: every job runs", r);
    r = await tested({ git, get: answer([run('in_progress', null)]), repo: REPO });
    ok(r.tested === false, "the head's run is still going: every job runs", r);
    r = await tested({ git, get: answer([]), repo: REPO });
    ok(r.tested === false, 'the head has no run: every job runs', r);
    r = await tested({ git, get: answer([run('completed', 'success'), run('completed', 'failure')]), repo: REPO });
    ok(r.tested === false, 'one green run and one red on the head: every job runs', r);
    r = await tested({ git, get: answer([run('completed', 'success', 'someone-else')]), repo: REPO });
    ok(r.tested === false, 'a green "test" from another app: every job runs', r);
    let threw = false;
    try {
      await tested({
        git,
        get: async () => {
          throw new Error('502');
        },
        repo: REPO
      });
    } catch {
      threw = true;
    }
    ok(threw, 'GitHub not answering is not taken as green (the script then runs every job)');

    // The same merge, its files one byte different from the head's (main had moved on).
    git(['reset', '-q', '--hard', 'HEAD~1']);
    write('other.txt', 'x');
    git(['add', '.']);
    git(['commit', '-qm', 'main moved']);
    git(['merge', '-q', '--no-ff', 'r1', '-m', 'Merge pull request #1']);
    r = await tested({ git, get: answer([run('completed', 'success')]), repo: REPO });
    ok(
      r.tested === false && /differ/.test(r.why),
      "a merge whose files differ from the head's by one file: every job runs",
      r
    );

    // A commit pushed straight to main.
    write('app.txt', 'three\n');
    git(['commit', '-qam', 'straight to main']);
    r = await tested({ git, get: answer([run('completed', 'success')]), repo: REPO });
    ok(r.tested === false, 'a commit pushed straight to main, not a merge: every job runs', r);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})();
