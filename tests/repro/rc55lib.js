// RC55: what its reproductions share. The simulated phones are this stack's (tests/sim.js); the source under test
// is given by its directory, copied with the write-ahead copy's size as asked (cap).
const path = require('path');
const fs = require('fs');
const os = require('os');
const STACK = path.join(__dirname, '..', '..');
const { phoneOf, accountOf, tabGroup, rng } = require(path.join(STACK, 'tests', 'sim'));
const { mkSession } = require(path.join(STACK, 'tests', 'simlib'));
const turn = () => new Promise(r => setImmediate(r));
const turns = async n => { for (let k = 0; k < n; k++) await turn(); };
/** The source at `src0` copied, with WAL_CAP as `cap` (262144 as shipped) and, with `patch`, each [from, to] replaced in a module (a diagnostic copy). */
function sourceOf(src0, cap = 262144, patch = []) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rc55-src-'));
  fs.cpSync(path.join(src0, 'src', 'app'), path.join(dir, 'src', 'app'), { recursive: true });
  const f = path.join(dir, 'src', 'app', 'logstore.ts');
  // A build before 2.85 keeps the log as one text and has no write-ahead copy.
  if (fs.existsSync(f)) {
    const t = fs.readFileSync(f, 'utf8');
    if (!/const WAL_CAP = 262_144;/.test(t)) throw new Error('no WAL_CAP');
    fs.writeFileSync(f, t.replace('const WAL_CAP = 262_144;', `const WAL_CAP = ${cap};`));
  }
  for (const [file, from, to] of patch) {
    const p = path.join(dir, 'src', 'app', file);
    const s = fs.readFileSync(p, 'utf8');
    if (!s.includes(from)) throw new Error('patch: no such text in ' + file + ': ' + from.slice(0, 60));
    fs.writeFileSync(p, s.replace(from, to));
  }
  process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
let fails = 0;
const ok = (c, what, extra) => { if (!c) fails++; console.log((c ? 'ok   ' : 'FAIL ') + what + (c || extra === undefined ? '' : '  -> ' + JSON.stringify(extra))); return !!c; };
const note = (...a) => console.log('note', ...a);
const failed = () => fails;
/** A step that may wait for another tab's lock or a timer: the clock is moved on and the tab's due timers run until it ends. */
const untilOf = clock => async (Q, p) => {
  let done = false, err = null; p.then(() => { done = true; }, e => { done = true; err = e; });
  for (let i = 0; i < 900 && !done; i++) { await turn(); if (i % 30 === 29 && !done) { clock.t += 11000; Q.fire(); } }
  if (!done) throw new Error('a step never ended');
  if (err) throw err;
};
const nt = (T, id) => (T.state().sessions.find(x => x.id === id) || {}).notes;
const place = (T, id) => (T.state().sessions.some(x => x.id === id) ? 'log' : T.state().trash.some(t => t.id === id) ? 'trash' : 'nowhere');
/** The account's documents as one view: a session's note, where a session is. */
const docsView = C => {
  const all = C.all('u');
  const ss = Object.entries(all).filter(([k, d]) => k.startsWith('s-') && d && Array.isArray(d.sessions)).flatMap(([, d]) => d.sessions);
  return { note: id => (ss.find(x => x.id === id) || {}).notes, place: id => (ss.some(x => x.id === id) ? 'log' : ((all.core || {}).trash || []).some(t => t.id === id) ? 'trash' : 'nowhere'), all };
};
/** The account's row of a session: its note, or 'deleted' / 'none'. */
const rowNote = async (C, id) => { const r = (await C.rows()).find(x => x.kind === 'session' && x.id === id); if (!r) return 'none'; const placed = r.gone_saw !== null && r.gone_saw === r.t && r.gone_saw_dev === r.dev ? (r.gone_good ? 'good' : 'trash') : 'log'; return placed !== 'log' || r.body == null ? 'deleted(' + placed + ')' : JSON.parse(r.body).notes; };
module.exports = { STACK, phoneOf, accountOf, tabGroup, rng, mkSession, turn, turns, sourceOf, ok, note, failed, untilOf, nt, place, docsView, rowNote };
