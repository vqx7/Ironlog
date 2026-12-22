// The daily operations check and the weekly scorecard (2.95.1; docs/OPERATIONS.md), from GitHub's own records, so
// nothing depends on a chat remembering to look. Run by .github/workflows/operations.yml every day on main; a failure
// fails the run, and GitHub emails V about a failed scheduled run.
//
// It fails when: the live site is not the build main publishes, file for file (unless main's publish is running now or
// waits for V, for up to three days);
// no one has looked at the last backup in 14 days (they are private, so it can't look itself); the daily database ping
// has not run in two days; the live site's lock is not as V set it (2.95.4); docs/OPERATIONS.md was not rechecked in 14
// days; more than two release pull requests are open; or one has been green for more than three days without being
// merged or closed (CLAUDE.md, How work is done 5). The scorecard covers the last seven days: releases
// merged and the time from green to merged, the test runs and how long they took, pull requests open.
//
//   GITHUB_TOKEN=... GITHUB_REPOSITORY=vqx7/Ironlog node scripts/operations.js
const fs = require('fs');
const path = require('path');
const cfg = require('./config');

const DAY = 864e5;
/** A pull request's branch is a release's when it is named after a build (r145). */
const RELEASE = /^r\d+$/;

/** GitHub Actions, as GitHub numbers the apps a check can come from. */
const ACTIONS = 15368;
/** A release may wait this many days for V's approval before the day fails. */
const ASK_DAYS = 3;

/** What is no longer as V set it of the live site's lock (2.95.4, NEW-389, NEW-390): main asks for a pull request and the
 *  tests, GitHub Pages is published by the workflow and not from a branch, only from main, and only with his approval. Two things GitHub does not tell this check: main's own bypass list, and
 *  whether it would take a publish that names no environment. */
async function lockOff(api, owner) {
  const out = [];
  const read = async (p, what) => {
    const r = await api(p);
    if (r.status === 200 && r.json) return r.json;
    out.push(`GitHub did not say ${what} (${r.status})`);
    return null;
  };
  const rules = await read('rules/branches/main', "main's rules");
  if (rules) {
    const has = t => rules.some(r => r.type === t);
    const gone = ['pull_request', 'deletion', 'non_fast_forward'].filter(t => !has(t));
    const checks = rules
      .filter(r => r.type === 'required_status_checks')
      .flatMap(r => (r.parameters || {}).required_status_checks || []);
    // From GitHub Actions alone: a check of that name from anywhere else is not this repository's tests.
    if (!checks.some(c => c.context === 'test' && c.integration_id === ACTIONS)) gone.push('the test check');
    if (gone.length) out.push(`main's rules no longer have: ${gone.join(', ')}`);
  }
  const pages = await read('pages', 'how the live site is published');
  if (pages && pages.build_type !== 'workflow')
    out.push('the live site is served from a branch again: Settings > Pages > Source, GitHub Actions');
  if (pages && (pages.cname !== cfg.SITE_HOST || !pages.https_enforced))
    out.push(`GitHub Pages no longer has the domain ${cfg.SITE_HOST} with HTTPS enforced`);
  const env = await read('environments/github-pages', 'who may publish the live site');
  const open = env && !(env.deployment_branch_policy || {}).custom_branch_policies;
  const list =
    env && !open
      ? await read('environments/github-pages/deployment-branch-policies', 'which branches may publish the live site')
      : null;
  const from = open
    ? ['any branch']
    : ((list || {}).branch_policies || []).map(b => (b.type && b.type !== 'branch' ? `${b.type} ${b.name}` : b.name));
  if (open || (list && from.join() !== 'main'))
    out.push(`the live site may be published from: ${from.join(', ') || 'nothing'}`);
  if (env) {
    const who = (env.protection_rules || [])
      .filter(r => r.type === 'required_reviewers')
      .flatMap(r => (r.reviewers || []).map(v => `${v.type} ${(v.reviewer || {}).login || (v.reviewer || {}).slug}`));
    if (who.join() !== `User ${owner}`)
      out.push(
        `a release no longer waits for your approval alone (${who.join(', ') || 'nobody'}): Settings > Environments > github-pages, Required reviewers`
      );
    if (env.can_admins_bypass)
      out.push('an administrator may skip your approval: Settings > Environments > github-pages, the box under it');
  }
  // GitHub makes an environment the moment a workflow names one, with no rule on it.
  const envs = await read('environments?per_page=100', 'which environments there are');
  const others = envs ? (envs.environments || []).map(e => e.name).filter(n => n !== 'github-pages') : [];
  if (others.length)
    out.push(`there are environments that are not the live site's: ${others.join(', ')}. See which run made them`);
  return out;
}

/** The day's checks and the scorecard, read through `get` (a URL to { status, json, text }), as of `now`. */
async function operations({ get, repo, site, now, version, opsText, differs }) {
  const fails = [];
  const api = p => get(`${cfg.GITHUB_API}repos/${repo}/${p}`);
  const ago = iso => (now - Date.parse(iso)) / DAY;
  const days = n => `${Math.floor(n)} day${Math.floor(n) === 1 ? '' : 's'}`;

  const waiting = [];

  // The live site answers with the build main publishes; right after a merge the publish may still be running, or wait
  // for V's approval (NEW-390).
  const page = await get(site);
  const runsNow = async status =>
    (await api(`actions/workflows/publish.yml/runs?branch=main&status=${status}&per_page=1`)).json || {};
  const asked = await runsNow('waiting');
  const running = (await runsNow('in_progress')).total_count > 0 || asked.total_count > 0;
  if (asked.total_count > 0) {
    const run = (asked.workflow_runs || [])[0] || {};
    waiting.push(`a release waits for your approval: ${run.html_url || 'Actions'}`);
    if (run.created_at && ago(run.created_at) > ASK_DAYS)
      fails.push(`a release has waited ${days(ago(run.created_at))} for your approval: approve it, or press Reject`);
  }
  if (page.status !== 200) fails.push(`the live site answered ${page.status}`);
  else if (!running) {
    if (!String(page.text || '').includes(version))
      fails.push(`the live site is not the build main publishes (${version})`);
    else {
      // The name alone could stand on another page: every file is compared with a build made here from main.
      const other = await differs();
      if (other.length) fails.push(`the live site is not main's build in: ${other.join(', ')}`);
    }
  }

  fails.push(...(await lockOff(api, repo.split('/')[0])));

  const runsOf = async (wf, q = '') =>
    ((await api(`actions/workflows/${wf}/runs?status=success&per_page=20${q}`)).json || {}).workflow_runs || [];

  /* The backups run in V's private repository (NEW-384), which nothing here can see, by design. GitHub emails him about
     a night that fails; a night that never starts says nothing, so its last file is looked at by eye every 14 days and
     the date kept in docs/OPERATIONS.md. Until the first one, the day waits on it and does not fail. */
  const seen = (String(opsText).match(/^Backup last seen: (not yet|\d{4}-\d{2}-\d{2})/m) || [])[1];
  if (!seen) fails.push('docs/OPERATIONS.md does not say when a backup was last seen');
  else if (seen === 'not yet') waiting.push('no backup yet: your steps are in OWNER.md, Backups');
  else if (ago(seen + 'T00:00:00Z') > 14)
    fails.push(
      `the last backup anyone looked at is from ${seen}: open ${cfg.STORAGE_ID}-backups > Actions > Nightly backup, and tell Claude the date of the newest green run`
    );

  // The daily ping that keeps the database from pausing.
  const ping = (await runsOf('keepalive.yml'))[0];
  if (!ping || ago(ping.updated_at) > 2)
    fails.push(
      ping ? `the database ping last ran ${days(ago(ping.updated_at))} ago` : 'the database ping has never run'
    );

  // The whole-project check rechecked in the last 14 days.
  const checked = (String(opsText).match(/^Last checked: (\d{4}-\d{2}-\d{2})/m) || [])[1];
  if (!checked || ago(checked + 'T00:00:00Z') > 14)
    fails.push(`docs/OPERATIONS.md was last rechecked ${checked || 'never'}`);

  // Release pull requests: at most two open, none green for more than three days.
  const open = ((await api('pulls?state=open&per_page=50')).json || []).filter(p => RELEASE.test(p.head.ref));
  if (open.length > 2)
    fails.push(
      `${open.length} release pull requests are open (at most 2): ${open.map(p => '#' + p.number).join(', ')}`
    );
  const greenAt = async sha => {
    const runs = ((await api(`commits/${sha}/check-runs?per_page=100`)).json || {}).check_runs || [];
    if (
      !runs.length ||
      runs.some(r => r.status !== 'completed' || !['success', 'skipped', 'neutral'].includes(r.conclusion))
    )
      return null;
    return runs
      .map(r => r.completed_at)
      .sort()
      .pop();
  };
  const openRows = [];
  for (const p of open) {
    const g = await greenAt(p.head.sha);
    openRows.push(
      `| #${p.number} ${p.title} | ${g ? `green ${days(ago(g))}` : 'not green'} | opened ${days(ago(p.created_at))} ago |`
    );
    if (g && ago(g) > 3)
      fails.push(`pull request #${p.number} has been green for ${days(ago(g))} without being merged or closed`);
  }

  // The scorecard: the last seven days.
  const since = now - 7 * DAY;
  const merged = ((await api('pulls?state=closed&sort=updated&direction=desc&per_page=50')).json || []).filter(
    p => p.merged_at && Date.parse(p.merged_at) >= since && RELEASE.test(p.head.ref)
  );
  const mergedRows = [];
  for (const p of merged) {
    const g = await greenAt(p.head.sha);
    mergedRows.push(
      `| #${p.number} ${p.title} | ${p.merged_at.slice(0, 10)} | ${g ? `${Math.max(0, Math.round((Date.parse(p.merged_at) - Date.parse(g)) / 36e5))} h` : 'unknown'} |`
    );
  }
  const allRuns = ((await api('actions/workflows/publish.yml/runs?per_page=100')).json || {}).workflow_runs || [];
  const week = allRuns.filter(r => Date.parse(r.created_at) >= since && r.status === 'completed');
  const mins = week
    .filter(r => r.conclusion === 'success')
    .map(r => (Date.parse(r.updated_at) - Date.parse(r.run_started_at || r.created_at)) / 6e4)
    .sort((a, b) => a - b);
  const median = mins.length ? Math.round(mins[Math.floor(mins.length / 2)]) : null;
  const failed = week.filter(r => r.conclusion === 'failure').length;
  const card = [
    `## ${cfg.APP_NAME}, the week to ${new Date(now).toISOString().slice(0, 10)}`,
    '',
    fails.length
      ? `**Needs attention:**\n${fails.map(f => `- ${f}`).join('\n')}`
      : '**Everything checked is in order.**',
    ...(waiting.length ? ['', `**Waiting on you:**\n${waiting.map(w => `- ${w}`).join('\n')}`] : []),
    '',
    `Live: ${page.status === 200 && String(page.text || '').includes(version) ? `the build main publishes (${version})` : `not ${version}`}. Backup last seen: ${seen || 'unknown'}. Database ping: ${ping ? `${days(ago(ping.updated_at))} ago` : 'never'}.`,
    `Test runs: ${week.length}, ${failed} failed${median != null ? `, ${median} minutes for a passing run (median)` : ''}.`,
    '',
    '| Released this week | Merged | Green to merged |',
    '|---|---|---|',
    ...(mergedRows.length ? mergedRows : ['| none | | |']),
    '',
    '| Open release pull request | Its run | Age |',
    '|---|---|---|',
    ...(openRows.length ? openRows : ['| none | | |'])
  ].join('\n');
  return { fails, waiting, card };
}

module.exports = { operations };

if (require.main === module) {
  const token = process.env.GITHUB_TOKEN;
  // GitHub names the repository in every run; by hand, name it (the usage line above).
  const repo = process.env.GITHUB_REPOSITORY;
  if (!token || !repo) {
    console.error('Set GITHUB_TOKEN and GITHUB_REPOSITORY (owner/name).');
    process.exit(2);
  }
  const get = async url => {
    const gh = url.startsWith(cfg.GITHUB_API);
    const r = await fetch(url, {
      headers: gh
        ? {
            authorization: `Bearer ${token}`,
            accept: 'application/vnd.github+json',
            'x-github-api-version': '2022-11-28'
          }
        : {}
    });
    const text = await r.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch (e) {
      // A page, not JSON: the live site.
    }
    return { status: r.status, json, text };
  };
  const ROOT = path.join(__dirname, '..');
  const version = (fs
    .readFileSync(path.join(ROOT, 'src', 'app', 'config.ts'), 'utf8')
    .match(/APP_VERSION = '([^']+)'/) || [])[1];
  const opsText = fs.readFileSync(path.join(ROOT, 'docs', 'OPERATIONS.md'), 'utf8');
  const site = process.env.SITE || `https://${cfg.SITE_HOST}/`;
  // The workflow builds dist/ from main just before.
  const differs = () => require('./livesame').differs(path.join(ROOT, 'dist'), site, String(Date.now()));
  operations({ get, repo, site, now: Date.now(), version, opsText, differs })
    .then(({ fails, waiting, card }) => {
      if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, card + '\n');
      console.log(card);
      for (const w of waiting) console.log(`::notice::${w}`);
      for (const f of fails) console.log(`::error::${f}`);
      process.exit(fails.length ? 1 : 0);
    })
    .catch(e => {
      console.log(`::error::the operations check stopped: ${(e && e.message) || e}`);
      process.exit(1);
    });
}
