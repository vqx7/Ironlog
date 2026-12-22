// Whether the live site already serves this build, file for file (2.95.4, NEW-389). Run by publish.yml on main before the
// site is published: a merge that changes nothing the site serves (a document, a test) is then not published, and never
// asks V to approve it (NEW-390). Anything not certain (a file that differs or does not answer, no network) counts as a
// change, so the worst a wrong answer does is publish the same site again.
//
//   node scripts/livesame.js dist      prints the files that differ, and for GitHub: changed, build, site
const fs = require('fs');
const path = require('path');
const cfg = require('./config');

/** Every file under a folder, by its path from it, but for those the site does not serve by name (.nojekyll). */
function files(dir, at = '') {
  return fs.readdirSync(path.join(dir, at), { withFileTypes: true }).flatMap(e => {
    const f = path.posix.join(at, e.name);
    return e.name.startsWith('.') ? [] : e.isDirectory() ? files(dir, f) : [f];
  });
}

/** The files of `dir` the site does not serve as they are, read past every cache by `mark`. */
async function differs(dir, site, mark) {
  const out = [];
  for (const f of files(dir)) {
    let same = false;
    try {
      const r = await fetch(`${site}${f}?${mark}`, { cache: 'no-store', signal: AbortSignal.timeout(20000) });
      same = r.ok && Buffer.from(await r.arrayBuffer()).equals(fs.readFileSync(path.join(dir, f)));
    } catch (e) {
      console.log(`${f}: ${(e && e.message) || e}`);
    }
    if (!same) out.push(f);
  }
  return out;
}

module.exports = { files, differs };

if (require.main === module) {
  const dir = process.argv[2] || 'dist';
  const site = process.env.SITE || `https://${cfg.SITE_HOST}/`;
  differs(dir, site, process.env.GITHUB_SHA || String(Date.now())).then(d => {
    console.log(
      d.length ? `${site} differs in ${d.length}: ${d.join(', ')}` : `${site} is this build already: nothing to publish`
    );
    if (process.env.GITHUB_OUTPUT)
      fs.appendFileSync(
        process.env.GITHUB_OUTPUT,
        `changed=${d.length ? 'true' : 'false'}\nbuild=${cfg.APP_VERSION}\nsite=${site}\n`
      );
  });
}
