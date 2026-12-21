// Whether main's new commit is code a pull request already passed every job on (2.95.1; V, 2026-12-21, PENDING.md
// NEW-271): a merge of two parents whose files are byte for byte its pull request head's (the same git tree), and whose
// head's own run ended with the `test` check green, which waits on every other job. Then main builds and publishes
// without running the suites a second time on the same files. Anything else, a commit pushed straight to main, a merge
// whose files differ in any way, a head whose run is not green, runs every job as before.
//
// In the workflow (publish.yml, job tested): GITHUB_TOKEN and GITHUB_REPOSITORY set, the commit checked out with its
// parents (fetch-depth 2). It writes tested=true or tested=false to GITHUB_OUTPUT and says why.
const { execFileSync } = require('child_process');
const fs = require('fs');
const cfg = require('./config');

/** The decision, from git and GitHub's answers alone, so a test can give it any history. */
async function tested({ git, get, repo }) {
  const parents = git(['rev-list', '--parents', '-n', '1', 'HEAD']).trim().split(/\s+/).slice(1);
  if (parents.length !== 2) return { tested: false, why: 'not the merge of a pull request' };
  const head = parents[1];
  if (git(['rev-parse', 'HEAD^{tree}']).trim() !== git(['rev-parse', `${head}^{tree}`]).trim())
    return { tested: false, why: `its files differ from the pull request head ${head.slice(0, 7)}` };
  const runs = await get(`${cfg.GITHUB_API}repos/${repo}/commits/${head}/check-runs?check_name=test&per_page=100`);
  const green = (runs.check_runs || []).filter(r => r.name === 'test' && r.app && r.app.slug === 'github-actions');
  if (!green.length || !green.every(r => r.status === 'completed' && r.conclusion === 'success'))
    return { tested: false, why: `the pull request head ${head.slice(0, 7)} has no green run of every job` };
  return {
    tested: true,
    why: `the same files as the pull request head ${head.slice(0, 7)}, whose run passed every job`,
    head
  };
}

module.exports = { tested };

if (require.main === module) {
  const token = process.env.GITHUB_TOKEN,
    repo = process.env.GITHUB_REPOSITORY;
  if (!token || !repo) {
    console.error('Set GITHUB_TOKEN and GITHUB_REPOSITORY (owner/name).');
    process.exit(2);
  }
  const git = args => execFileSync('git', args, { encoding: 'utf8' });
  const get = async url => {
    const r = await fetch(url, {
      headers: {
        authorization: `Bearer ${token}`,
        accept: 'application/vnd.github+json',
        'x-github-api-version': '2022-11-28'
      }
    });
    if (!r.ok) throw new Error(`${r.status} from ${url}`);
    return r.json();
  };
  tested({ git, get, repo })
    .then(r => {
      console.log(`::notice title=tested::${r.tested ? 'Skips the suites' : 'Runs every job'}: ${r.why}`);
      if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `tested=${r.tested}\n`);
    })
    .catch(e => {
      // Unsure is not tested: every job runs.
      console.log(`::warning title=tested::Runs every job: ${e.message}`);
      if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, 'tested=false\n');
    });
}
