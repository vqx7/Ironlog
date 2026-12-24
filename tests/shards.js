// Which GitHub shard runs which suite (2.95.7). The longest shard is what a release waits for, so the suites are shared
// out by how long each took: longest first, each to the shard with the least so far. Before, a shard took every eighth
// suite in the list, and on 2.95.6 the longest took 37 minutes while others took 17. Every shard works out the same split
// for itself, so each run is in exactly one of them (tests/hygiene.js checks it).
// tests/times.json holds the seconds each run took on GitHub ("session" on the source, "session dist" on the standalone
// build), read from the log of 2.95.6's run (67c1007c). They only decide the split: one that is out of date makes a
// shard longer, never leaves a suite out, and a suite with none counts as a middling one.
const TIMES = require('./times.json');
/** The name a run's time is kept under: its suite, and whether it is the standalone build's. */
const nameOf = x => x.s + (x.env.IRONLOG_FILE ? ' dist' : '');
/** The runs shared out over `n` shards, each shard's in the order given. */
function share(runs, n, browser, times = TIMES[browser] || {}) {
  const known = Object.values(times).sort((a, b) => a - b), middling = known[known.length >> 1] || 60;
  const sec = x => times[nameOf(x)] ?? middling;
  const load = Array(n).fill(0), at = new Map();
  for (const [i] of runs.map((x, i) => [i, sec(x)]).sort((a, b) => b[1] - a[1] || a[0] - b[0])) {
    const k = load.indexOf(Math.min(...load));
    load[k] += sec(runs[i]); at.set(i, k);
  }
  return { shards: load.map((_, k) => runs.filter((x, i) => at.get(i) === k)), load };
}
module.exports = { share, nameOf };
