// The daily operations check and the weekly scorecard (2.95.1; docs/OPERATIONS.md), from GitHub's own records, so
// nothing depends on a chat remembering to look. Run by .github/workflows/operations.yml every day on main; a failure
// fails the run, and GitHub emails V about a failed scheduled run.
//
// It fails when: the live site does not answer with the build main publishes (unless main's publish is running now);
// no backup was kept in the last two days; the daily database ping has not run in two days; docs/OPERATIONS.md was not
// rechecked in 14 days; more than two release pull requests are open; or one has been green for more than three days
// without being merged or closed (CLAUDE.md, How work is done 5). The scorecard covers the last seven days: releases
// merged and the time from green to merged, the test runs and how long they took, backups kept, pull requests open.
//
//   GITHUB_TOKEN=... GITHUB_REPOSITORY=vqx7/Ironlog node scripts/operations.js
const fs = require('fs');
const path = require('path');
const cfg = require('./config');

const DAY = 864e5;
/** A pull request's branch is a release's when it is named after a build (r145). */
const RELEASE = /^r\d+$/;

/** The day's checks and the scorecard, read through `get` (a URL to { status, json, text }), as of `now`. */
async function operations({ get, repo, site, now, version, opsText }) {
  const fails = [];
  const api = p => get(`${cfg.GITHUB_API}repos/${repo}/${p}`);
  const ago = iso => (now - Date.parse(iso)) / DAY;
  const days = n => `${Math.floor(n)} day${Math.floor(n) === 1 ? '' : 's'}`;

  // The live site answers with the build main publishes; right after a merge the publish may still be running.
  const page = await get(site);
  const running =
    ((await api('actions/workflows/publish.yml/runs?branch=main&status=in_progress&per_page=1')).json || {})
      .total_count > 0;
  if (page.status !== 200) fails.push(`the live site answered ${page.status}`);
  else if (!String(page.text || '').includes(version) && !running)
    fails.push(`the live site is not the build main publishes (${version})`);

  // A backup kept in the last two days: a successful run that kept its encrypted file.
  const runsOf = async (wf, q = '') =>
    ((await api(`actions/workflows/${wf}/runs?status=success&per_page=20${q}`)).json || {}).workflow_runs || [];
  const backups = [];
  for (const r of await runsOf('backup.yml')) {
    const a = ((await api(`actions/runs/${r.id}/artifacts`)).json || {}).total_count || 0;
    if (a > 0) backups.push(r);
  }
  const lastBackup = backups[0];
  /* Before the two secrets are set, every nightly run passes and keeps nothing (backup.yml says why): the day waits on
     them and does not fail, or GitHub would email V about it each morning. Once one backup is kept, two days without
     another fails. */
  const waiting = [];
  const backupRuns = await runsOf('backup.yml');
  if (lastBackup) {
    if (ago(lastBackup.updated_at) > 2) fails.push(`the last backup is ${days(ago(lastBackup.updated_at))} old`);
  } else if (backupRuns.length)
    waiting.push('no backup yet: the nightly run is waiting on the two secrets (OWNER.md, Backups)');
  else fails.push('the nightly backup has not run successfully');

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
  const kept = backups.filter(r => Date.parse(r.updated_at) >= since).length;
  const card = [
    `## ${cfg.APP_NAME}, the week to ${new Date(now).toISOString().slice(0, 10)}`,
    '',
    fails.length
      ? `**Needs attention:**\n${fails.map(f => `- ${f}`).join('\n')}`
      : '**Everything checked is in order.**',
    ...(waiting.length ? ['', `**Waiting on you:**\n${waiting.map(w => `- ${w}`).join('\n')}`] : []),
    '',
    `Live: ${page.status === 200 && String(page.text || '').includes(version) ? `the build main publishes (${version})` : `not ${version}`}. Backups kept: ${kept} of 7 days. Database ping: ${ping ? `${days(ago(ping.updated_at))} ago` : 'never'}.`,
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
  operations({ get, repo, site: process.env.SITE || `https://${cfg.SITE_HOST}/`, now: Date.now(), version, opsText })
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
