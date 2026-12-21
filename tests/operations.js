// The daily operations check and weekly scorecard (scripts/operations.js, 2.95.1; docs/OPERATIONS.md), on GitHub's
// answers made by hand: a day where everything is in order passes with its scorecard, and each fault it exists to catch
// fails it, by itself. No network: every answer is this suite's.
const { operations } = require('../scripts/operations');
const cfg = require('../scripts/config');
const SITE = `https://${cfg.SITE_HOST}/`;
const fails = [];
const ok = (c, m, x) => {
  if (!c) fails.push(m);
  console.log((c ? 'ok   ' : 'FAIL ') + m + (c || x === undefined ? '' : ' ' + JSON.stringify(x).slice(0, 700)));
  return !!c;
};

const NOW = Date.parse('2026-12-28T12:00:00Z');
const at = h => new Date(NOW - h * 36e5).toISOString();
const VERSION = '2026.12.28-r146';
const REPO = 'vqx7/Ironlog';
const green = (h, n = 3) => ({
  check_runs: Array.from({ length: n }, () => ({ status: 'completed', conclusion: 'success', completed_at: at(h) }))
});

/** GitHub's and the site's answers for a day, each part overridable. */
function day(o = {}) {
  const pulls = o.pulls || [
    { number: 150, title: '2.97: the core', head: { ref: 'r150', sha: 'p150' }, created_at: at(30) }
  ];
  const answers = {
    site: o.site || { status: 200, text: `<script>const APP_VERSION = '${VERSION}';</script>` },
    'actions/workflows/publish.yml/runs?branch=main&status=in_progress&per_page=1': {
      total_count: o.publishing ? 1 : 0
    },
    'actions/workflows/backup.yml/runs?status=success&per_page=20': {
      workflow_runs: o.backups || [
        { id: 1, updated_at: at(10) },
        { id: 2, updated_at: at(34) }
      ]
    },
    'actions/runs/1/artifacts': { total_count: o.noArtifacts ? 0 : 1 },
    'actions/runs/2/artifacts': { total_count: o.noArtifacts ? 0 : 1 },
    'actions/workflows/keepalive.yml/runs?status=success&per_page=20': {
      workflow_runs: o.pings || [{ id: 9, updated_at: at(5) }]
    },
    'pulls?state=open&per_page=50': pulls.concat(o.botPulls || []),
    'commits/p150/check-runs?per_page=100': o.green150 || {
      check_runs: [{ status: 'in_progress', conclusion: null, completed_at: null }]
    },
    'commits/p151/check-runs?per_page=100': green(100),
    'commits/p152/check-runs?per_page=100': green(2),
    'commits/m149/check-runs?per_page=100': green(30),
    'pulls?state=closed&sort=updated&direction=desc&per_page=50': [
      { number: 149, title: '2.96: one way of saving', head: { ref: 'r149', sha: 'm149' }, merged_at: at(20) },
      { number: 77, title: 'Bump a library', head: { ref: 'dependabot/npm/x', sha: 'd77' }, merged_at: at(10) }
    ],
    'actions/workflows/publish.yml/runs?per_page=100': {
      workflow_runs: [
        {
          status: 'completed',
          conclusion: 'success',
          created_at: at(40),
          run_started_at: at(40),
          updated_at: at(39.5)
        },
        {
          status: 'completed',
          conclusion: 'failure',
          created_at: at(60),
          run_started_at: at(60),
          updated_at: at(59.2)
        },
        {
          status: 'completed',
          conclusion: 'success',
          created_at: at(300),
          run_started_at: at(300),
          updated_at: at(299)
        }
      ]
    }
  };
  const get = async url => {
    if (url === SITE) return answers.site;
    const p = url.replace(`${cfg.GITHUB_API}repos/${REPO}/`, '');
    if (!(p in answers)) throw new Error('asked for something not made by hand: ' + p);
    return { status: 200, json: answers[p], text: JSON.stringify(answers[p]) };
  };
  return operations({
    get,
    repo: REPO,
    site: SITE,
    now: NOW,
    version: VERSION,
    opsText: o.ops || 'Last checked: 2026-12-21 (2.95.1)\n'
  });
}

(async () => {
  let r = await day();
  ok(!r.fails.length, 'a day with everything in order passes', r.fails);
  ok(
    /Everything checked is in order/.test(r.card) &&
      /Live: the build main publishes \(2026\.12\.28-r146\)/.test(r.card) &&
      /Backups kept: 2 of 7 days/.test(r.card),
    'its scorecard says so: the live build, the backups kept',
    r.card
  );
  ok(
    /\| #149 2\.96: one way of saving \| 2026-12-27 \| 10 h \|/.test(r.card) && !/Bump a library/.test(r.card),
    'the scorecard lists the release merged this week and the hours from green to merged, and no other pull request',
    r.card
  );
  ok(
    /Test runs: 2, 1 failed, 30 minutes for a passing run/.test(r.card),
    "and the week's test runs: how many, how many failed, how long a passing one took",
    r.card
  );
  ok(
    /\| #150 2\.97: the core \| not green \| opened 1 day ago \|/.test(r.card),
    'and each open release pull request with its run and its age',
    r.card
  );

  r = await day({ site: { status: 200, text: "const APP_VERSION = '2026.12.21-r145';" } });
  ok(
    r.fails.some(f => /the live site is not the build main publishes/.test(f)),
    'the live site on another build fails the day',
    r.fails
  );
  r = await day({ site: { status: 200, text: "const APP_VERSION = '2026.12.21-r145';" }, publishing: true });
  ok(!r.fails.length, "but not while main's publish is running, right after a merge", r.fails);
  r = await day({ site: { status: 503, text: '' } });
  ok(
    r.fails.some(f => /answered 503/.test(f)),
    'a live site that does not answer fails the day',
    r.fails
  );
  // Before V has added the two secrets, every nightly run passes and keeps nothing: the day says it waits on them,
  // and does not fail, or GitHub would email V about it every morning (2.95.2).
  r = await day({ noArtifacts: true });
  ok(
    !r.fails.some(f => /backup/.test(f)) &&
      r.waiting.some(w => /waiting on the two secrets/.test(w)) &&
      /Waiting on you/.test(r.card),
    'runs that kept no backup yet (the secrets not set): the day waits on the secrets, and does not fail',
    r
  );
  r = await day({ backups: [] });
  ok(
    r.fails.some(f => /the nightly backup has not run successfully/.test(f)),
    'no nightly run that passed at all fails the day',
    r.fails
  );
  r = await day({ backups: [{ id: 1, updated_at: at(60) }] });
  ok(
    r.fails.some(f => /the last backup is 2 days old/.test(f)),
    'a last backup over two days old fails the day',
    r.fails
  );
  r = await day({ pings: [{ id: 9, updated_at: at(80) }] });
  ok(
    r.fails.some(f => /database ping last ran 3 days ago/.test(f)),
    'a database ping not run in two days fails the day',
    r.fails
  );
  r = await day({ ops: 'Last checked: 2026-12-10 (2.95)\n' });
  ok(
    r.fails.some(f => /OPERATIONS\.md was last rechecked 2026-12-10/.test(f)),
    'the whole-project check not rechecked in 14 days fails the day',
    r.fails
  );
  r = await day({
    pulls: [150, 151, 152].map(n => ({
      number: n,
      title: `2.9${n - 143}`,
      head: { ref: 'r' + n, sha: 'p' + n },
      created_at: at(200)
    }))
  });
  ok(
    r.fails.some(f => /3 release pull requests are open \(at most 2\)/.test(f)),
    'three release pull requests open fail the day',
    r.fails
  );
  ok(
    r.fails.some(f => /#151 has been green for 4 days/.test(f)) && !r.fails.some(f => /#152 has been/.test(f)),
    'one green for more than three days fails it, one green for two hours does not',
    r.fails
  );
  r = await day({
    botPulls: [1, 2, 3].map(n => ({
      number: 200 + n,
      title: 'Bump',
      head: { ref: 'dependabot/x' + n, sha: 'x' },
      created_at: at(1)
    }))
  });
  ok(!r.fails.length, 'pull requests that carry no release do not count toward the two', r.fails);

  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})();
