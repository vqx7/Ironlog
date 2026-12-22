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

/** The live site's environment as V set it: only the branches listed, his approval, and no way past it for an administrator. */
const yes = (...logins) => ({
  type: 'required_reviewers',
  reviewers: logins.map(login => ({ type: 'User', reviewer: { login } }))
});
const ENV_SET = {
  can_admins_bypass: false,
  protection_rules: [yes('vqx7'), { type: 'branch_policy' }],
  deployment_branch_policy: { protected_branches: false, custom_branch_policies: true }
};

/** The rules GitHub lists for main. */
const RULES = [
  { type: 'deletion' },
  { type: 'non_fast_forward' },
  { type: 'pull_request' },
  {
    type: 'required_status_checks',
    parameters: { required_status_checks: [{ context: 'test', integration_id: 15368 }] }
  }
];

/** GitHub's and the site's answers for a day, each part overridable. */
function day(o = {}) {
  const pulls = o.pulls || [
    { number: 150, title: '2.97: the core', head: { ref: 'r150', sha: 'p150' }, created_at: at(30) }
  ];
  const answers = {
    'environments?per_page=100': o.envs || { environments: [{ name: 'github-pages' }] },
    site: o.site || { status: 200, text: `<script>const APP_VERSION = '${VERSION}';</script>` },
    'actions/workflows/publish.yml/runs?branch=main&status=in_progress&per_page=1': {
      total_count: o.publishing ? 1 : 0
    },
    'actions/workflows/publish.yml/runs?branch=main&status=waiting&per_page=1': {
      total_count: o.asked ? 1 : 0,
      workflow_runs: o.asked ? [{ html_url: `${cfg.TICKETS_AT}x/actions/runs/7`, created_at: o.askedAt || at(2) }] : []
    },
    // The live site's lock as V set it (NEW-389, NEW-390).
    'rules/branches/main': o.rules || RULES,
    pages: o.pages || { build_type: 'workflow', cname: cfg.SITE_HOST, https_enforced: true },
    'environments/github-pages': o.env || ENV_SET,
    'environments/github-pages/deployment-branch-policies': o.branches || {
      branch_policies: [{ name: 'main', type: 'branch' }]
    },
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
    if (o.refused === p) return { status: 403, json: { message: 'Resource not accessible' }, text: '' };
    return { status: 200, json: answers[p], text: JSON.stringify(answers[p]) };
  };
  return operations({
    get,
    repo: REPO,
    site: SITE,
    now: NOW,
    version: VERSION,
    differs: async () => o.differs || [],
    opsText: o.ops || 'Last checked: 2026-12-21 (2.95.1)\nBackup last seen: 2026-12-27\n'
  });
}

(async () => {
  let r = await day();
  ok(!r.fails.length, 'a day with everything in order passes', r.fails);
  ok(
    /Everything checked is in order/.test(r.card) &&
      /Live: the build main publishes \(2026\.12\.28-r146\)/.test(r.card) &&
      /Backup last seen: 2026-12-27/.test(r.card),
    'its scorecard says so: the live build, the backup last seen',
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
  r = await day({ site: { status: 200, text: "const APP_VERSION = '2026.12.21-r145';" }, asked: true });
  ok(
    !r.fails.length && r.waiting.includes(`a release waits for your approval: ${cfg.TICKETS_AT}x/actions/runs/7`),
    "a release waiting for V's approval is said, with its link, and does not fail the day",
    r
  );

  r = await day({ asked: true, askedAt: at(80) });
  ok(
    r.fails.some(f => /has waited 3 days for your approval/.test(f)),
    'one that has waited more than three days fails the day',
    r.fails
  );
  r = await day({ differs: ['index.html', 'vendor/chart.umd.js'] });
  ok(
    r.fails.length === 1 &&
      /the live site is not main's build in: index\.html, vendor\/chart\.umd\.js/.test(r.fails[0]),
    "a live site that names main's build and serves another file fails the day",
    r.fails
  );
  r = await day({ differs: ['index.html'], asked: true });
  ok(!r.fails.length, 'but not while a release waits or is being published', r.fails);

  // The live site's lock (2.95.4): each part of it undone fails the day, by itself.
  for (const [what, o, says] of [
    ['a rule on main taken off', { rules: RULES.slice(1) }, /main's rules no longer have: deletion/],
    [
      'the tests no longer required on main',
      {
        rules: RULES.slice(0, 3).concat({ type: 'required_status_checks', parameters: { required_status_checks: [] } })
      },
      /main's rules no longer have: the test check/
    ],
    [
      'the site served from a branch again',
      { pages: { build_type: 'legacy', cname: cfg.SITE_HOST, https_enforced: true } },
      /the live site is served from a branch again/
    ],
    [
      'its domain taken off',
      { pages: { build_type: 'workflow', cname: null, https_enforced: true } },
      /GitHub Pages no longer has the domain/
    ],
    [
      'another branch let into the publishing',
      {
        branches: {
          branch_policies: [
            { name: 'main', type: 'branch' },
            { name: 'gh-pages', type: 'branch' }
          ]
        }
      },
      /may be published from: main, gh-pages/
    ],
    [
      'any branch let into it',
      { env: { ...ENV_SET, deployment_branch_policy: null } },
      /may be published from: any branch/
    ],
    ["V's approval taken off", { env: { ...ENV_SET, protection_rules: [] } }, /no longer waits for your approval/],
    [
      'a second person able to approve',
      { env: { ...ENV_SET, protection_rules: [yes('vqx7', 'someone')] } },
      /no longer waits for your approval alone/
    ],
    [
      'somebody else in his place',
      { env: { ...ENV_SET, protection_rules: [yes('someone')] } },
      /no longer waits for your approval alone/
    ],
    ['administrators let past it', { env: { ...ENV_SET, can_admins_bypass: true } }, /an administrator may skip/],
    [
      'a tag named main in the place of the branch',
      { branches: { branch_policies: [{ name: 'main', type: 'tag' }] } },
      /may be published from: tag main/
    ],
    [
      'another environment made, which a changed workflow could publish through',
      { envs: { environments: [{ name: 'github-pages' }, { name: 'x' }] } },
      /environments that are not the live site's: x/
    ],
    [
      'the tests on main accepted from anyone',
      {
        rules: RULES.slice(0, 3).concat({
          type: 'required_status_checks',
          parameters: { required_status_checks: [{ context: 'test' }] }
        })
      },
      /main's rules no longer have: the test check/
    ],
    ['an answer refused', { refused: 'pages' }, /GitHub did not say how the live site is published \(403\)/]
  ]) {
    r = await day(o);
    ok(r.fails.length === 1 && says.test(r.fails[0]), `the live site's lock: ${what} fails the day`, r.fails);
  }
  r = await day({ site: { status: 503, text: '' } });
  ok(
    r.fails.some(f => /answered 503/.test(f)),
    'a live site that does not answer fails the day',
    r.fails
  );
  // The backups are private (NEW-384), so this check can't see them: a person looks at the last one every 14 days. Until
  // the first, the day waits on V's steps and does not fail, or GitHub would email him about it every morning.
  r = await day({ ops: 'Last checked: 2026-12-21 (2.95.1)\nBackup last seen: not yet\n' });
  ok(
    !r.fails.length &&
      r.waiting.some(w => /no backup yet: your steps are in OWNER\.md/.test(w)) &&
      /Waiting on you/.test(r.card),
    "before the first backup the day waits on V's steps, and does not fail",
    r
  );
  r = await day({ ops: 'Last checked: 2026-12-21 (2.95.1)\nBackup last seen: 2026-12-10\n' });
  ok(
    r.fails.some(f => /the last backup anyone looked at is from 2026-12-10: open ironlog-backups/.test(f)),
    'a last backup no one has looked at in 14 days fails the day, and says where to look',
    r.fails
  );
  r = await day({ ops: 'Last checked: 2026-12-21 (2.95.1)\n' });
  ok(
    r.fails.some(f => /does not say when a backup was last seen/.test(f)),
    'so does a whole-project check that no longer says when one was seen',
    r.fails
  );
  r = await day({ pings: [{ id: 9, updated_at: at(80) }] });
  ok(
    r.fails.some(f => /database ping last ran 3 days ago/.test(f)),
    'a database ping not run in two days fails the day',
    r.fails
  );
  r = await day({ ops: 'Last checked: 2026-12-10 (2.95)\nBackup last seen: 2026-12-27\n' });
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

  // Whether the live site is the build already (scripts/livesame.js), on a site of this suite's own: the same files are
  // no change, and one that differs, is missing or cannot be read is, so a doubt always publishes.
  const http = require('http');
  const fs = require('fs');
  const path = require('path');
  const { differs, files } = require('../scripts/livesame');
  const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'ironlog-same-'));
  fs.mkdirSync(path.join(dir, 'fonts'));
  for (const [f, t] of [
    ['index.html', 'page'],
    ['sw.js', 'worker 1'],
    ['fonts/a.woff2', 'font'],
    ['.nojekyll', '']
  ])
    fs.writeFileSync(path.join(dir, f), t);
  const live = { 'index.html': 'page', 'sw.js': 'worker 1', 'fonts/a.woff2': 'font' };
  let asked = [];
  const server = http.createServer((q, a) => {
    const [f, mark] = q.url.slice(1).split('?');
    asked.push(mark);
    if (!(f in live)) a.writeHead(404);
    a.end(live[f] || '');
  });
  await new Promise(res => server.listen(0, '127.0.0.1', res));
  const at0 = `http://127.0.0.1:${server.address().port}/`;
  const same = await differs(dir, at0, 'm1');
  ok(
    files(dir).length === 3 && !same.length && asked.length === 3 && asked.every(m => m === 'm1'),
    'a site that serves every file of the build is not published again, each file read past the caches',
    { same, asked }
  );
  live['sw.js'] = 'worker 2';
  ok((await differs(dir, at0, 'm2')).join() === 'sw.js', 'one file that differs, of the same size, is a change');
  live['sw.js'] = 'worker 1';
  delete live['fonts/a.woff2'];
  ok((await differs(dir, at0, 'm3')).join() === 'fonts/a.woff2', 'so is one the site does not have');
  await new Promise(res => server.close(res));
  ok((await differs(dir, at0, 'm4')).length === 3, 'and a site that does not answer');
  fs.rmSync(dir, { recursive: true, force: true });

  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS');
  process.exit(fails.length ? 1 : 0);
})();
