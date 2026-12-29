// The app's own account code against a real Supabase project (2.79, V's tooling list, item 2): the path PGlite and the
// Postgres server of tests/sql-two.js cannot show, Supabase's data API, its sign-in, its row rule, its limits and its
// timeouts. Runs only in the workflow's job `supabase`, against a test project that holds no real data (OWNER.md G1),
// the one suite that reaches an outside service. Its three secrets:
//   SUPA_TEST_URL, SUPA_TEST_ANON_KEY   the test project's address (https://<project>.supabase.co, nothing after it) and
//                                       publishable key
//   SUPA_TEST_DB_URL                    its database's session pooler connection string, with the password
// With them missing it says it was skipped and passes. SUPA_TEST_FAKE=1 runs the same calls against the stand-in server
// (tests/fake-supabase.js) instead, with no tables to set up: how this suite's own client side is tried without a project.
//   node tests/supabase-real.js            node tests/supabase-real.js --broken over   (must fail: the workflow checks)
//                                          node tests/supabase-real.js --broken rls    (must fail: one table's rule opened)
// Since 2.92 (items 45 and 85) part 10 proves the row rule on every table the app has, all eight: the catalog says each
// has it on, and a second account and a visitor signed out each try to read, add as, change and delete the first
// account's rows in each, every try refused or reaching nothing, the first account's rows unchanged.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const { rowsSql } = require('./rowsdb');
const cfg = require('../scripts/config');
const ROOT = path.join(__dirname, '..');
const fails = [];
const ok = (c, m, x) => { if (!c) fails.push(m); console.log((c ? 'ok   ' : 'FAIL ') + m + (c || x === undefined ? '' : ' ' + JSON.stringify(x).slice(0, 600))); return !!c; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const BROKEN = process.argv.includes('--broken') ? process.argv[process.argv.indexOf('--broken') + 1] : null;
const FAKE = process.env.SUPA_TEST_FAKE === '1';

(async () => {
  let URL = process.env.SUPA_TEST_URL, KEY = process.env.SUPA_TEST_ANON_KEY, DB = process.env.SUPA_TEST_DB_URL;
  let fake = null;
  if (FAKE) {
    fake = await require('./fake-supabase').start(path.join(ROOT, 'dist'));
    URL = fake.base; KEY = 'sb_publishable_fake'; DB = 'fake';
    await fake.recordsOn();
  } else if (!URL || !KEY || !DB) {
    console.log('note skipped: no test project (SUPA_TEST_URL, SUPA_TEST_ANON_KEY and SUPA_TEST_DB_URL, OWNER.md G1); the GitHub workflow runs this suite in its job `supabase` once they are set\nALL PASS (nothing run here)');
    process.exit(0);
  }
  /* The project's address alone: the Data API's (ending /rest/v1) sends every sign-in to a path that is not there,
     which the app can only report as something gone wrong with the account. Said here by name instead. */
  if (!FAKE && new globalThis.URL(URL).pathname.replace(/\/+$/, '') !== '') {
    console.log(`FAIL SUPA_TEST_URL holds a path (${new globalThis.URL(URL).pathname}): set it to the project's address alone, https://<project>.supabase.co (OWNER.md G1)`);
    process.exit(1);
  }
  const psql = text => execFileSync('psql', ['-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', DB], { input: text, encoding: 'utf8', maxBuffer: 64 << 20 });
  /* Tables dropped and made again are one step. The Data API reads its schema again after every change, on its own: one
     made between the drop and the make served no such table, after the old one had already answered the wait below. */
  const remake = (...sql) => psql(['begin;', ...sql, 'commit;'].join('\n'));

  /* ---------- 1. Its own tables, from SUPABASE.md's own text, after dropping any a stopped run left ---------- */
  const sup = fs.readFileSync(path.join(ROOT, 'SUPABASE.md'), 'utf8');
  const blocks = [...sup.matchAll(/```sql\n([\s\S]*?)```/g)].map(m => m[1]);
  const ping = blocks.find(b => /create or replace function public\.ping\(\)/.test(b));
  const S = rowsSql();
  if (BROKEN === 'over') {
    // The workout's row written only over the copy read: taken out, the writers below must lose a write.
    const from = /      if new\.over_t is distinct from cur\.t or new\.over_dev is distinct from cur\.dev then\n\s*raise exception 'rows_draft_stale'[^\n]*\n\s*end if;\n/;
    if (!from.test(S.records)) { console.log('FAIL the SQL no longer holds the rule the broken run takes out'); process.exit(1); }
    S.records = S.records.replace(from, '');
  }
  if (!FAKE) {
    remake(`drop table if exists public.app_errors, public.app_errors_preview, public.records, public.records_preview, public.docs, public.docs_preview cascade;
drop function if exists public.docs_frozen(), public.docs_preview_frozen(), public.docs_guarded(), public.docs_preview_guarded(), public.app_errors_cap(), public.app_errors_preview_cap(), public.app_errors_trim(), public.app_errors_preview_trim() cascade;`, S.docs, S.docs_preview, ping, S.records, S.records_preview, S.guard, S.guard_preview);
    const made = psql(`select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('records_push','records_pull','records_digest','docs_frozen','docs_guarded','app_errors_cap','app_errors_trim','ping');`).trim();
    ok(Number(made) >= 8, '1. the tables, functions and triggers of Parts 1, 3, 5, 8 and 9 are made from SUPABASE.md\'s own text', made);
    psql(`notify pgrst, 'reload schema';`);
  }

  /* ---------- the app's own account code, in Node with a stand-in window ---------- */
  const text = fs.readFileSync(path.join(ROOT, 'scripts/cloud-supabase.js'), 'utf8').replace(/\{\{(\w+)\}\}/g, (m, k) => String(cfg[k]));
  const lib = fs.readFileSync(path.join(ROOT, 'node_modules/@supabase/supabase-js/dist/umd/supabase.js'), 'utf8');
  function phone(name, preview) {
    const store = new Map();
    const localStorage = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k), key: i => [...store.keys()][i] ?? null, get length() { return store.size; } };
    const win = { IRONLOG_ENV: preview ? 'preview' : undefined, IRONLOG_SUPABASE: { url: URL, key: KEY }, localStorage, location: { hash: '', href: 'https://ironapp.org/', origin: 'https://ironapp.org', protocol: 'https:', pathname: '/' }, navigator: { standalone: false, onLine: true, userAgent: 'node ' + name }, matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener() {}, removeEventListener() {}, document: { addEventListener() {}, visibilityState: 'visible' } };
    win.top = win; win.self = win; win.window = win; win.globalThis = win;
    const ctx = vm.createContext(Object.assign(win, { WebSocket: globalThis.WebSocket || class { constructor() { throw new Error("no realtime here"); } }, console, setTimeout, clearTimeout, setInterval, clearInterval, fetch, AbortController, Headers, Request, Response, URL: globalThis.URL, URLSearchParams, TextEncoder, TextDecoder, crypto: globalThis.crypto, atob, btoa, structuredClone, queueMicrotask, Promise }));
    vm.runInContext(lib, ctx);
    vm.runInContext(text, ctx);
    return win;
  }
  const pw = crypto.createHash('sha256').update('ironlog ci ' + DB).digest('hex').slice(0, 24) + 'Aa1!';
  async function account(email, preview) {
    const P = phone(email, preview);
    if (FAKE && !fake.users.has(email)) fake.addUser(email, pw);
    let r = await P.ironlogAuth.signIn(email, pw).then(() => 'in', e => String(e.message || e));
    if (r !== 'in' && !FAKE) { await P.ironlogAuth.signUp(email, pw).catch(() => {}); r = await P.ironlogAuth.signIn(email, pw).then(() => 'in', e => String(e.message || e)); }
    if (r !== 'in') throw new Error(`${email} could not sign in: ${r}`);
    const c = await P.ironlogCloud();
    return { P, db: c.db, id: c.userId };
  }
  const A = await account('ci-a@ironapp.org'), B = await account('ci-b@ironapp.org');
  // The data API serves the new tables only after it reloads its schema: asked until it stops answering "no such table".
  for (let i = 0; i < 30 && (await A.db.rows.digest().catch(() => null)) === null; i++) await wait(1000);

  /* ---------- 3. The app's own calls, round trip ---------- */
  const row = (id, t, more) => ({ kind: 'session', id, body: JSON.stringify({ id, notes: 'n' + t }), t, dev: 'dev-ci', a: 0, ...more });
  const pushed = await A.db.rows.push([row('c1', 1000), row('c2', 1001)]);
  ok(pushed && Array.isArray(pushed.rows) && typeof pushed.top === 'number', '3. a push answers with its rows and the account\'s last change number, a number', pushed);
  const pulled = await A.db.rows.pull(0, 500);
  ok(pulled && pulled.rows.some(r => r.id === 'c1' && typeof r.t === 'number' && typeof r.seq === 'number'), '3. a pull brings them back, numbers as numbers', pulled && pulled.rows.slice(0, 2));
  const dg = await A.db.rows.digest();
  ok(dg && typeof dg.n === 'number' && typeof dg.sum === 'string', '3. the digest answers its count and checksum', dg);
  const listed = await A.db.rows.list(0, 500);
  ok(Array.isArray(listed) && listed.length >= 2 && listed.every(r => r.body === undefined), '3. the list comes without copies', listed && listed.slice(0, 2));
  ok((await A.db.rows.guarded()) === true, '3. the guard\'s check answers true');
  ok((await A.db.errors.add({ version: cfg.DISPLAY_VERSION, build: cfg.APP_VERSION, screen: 'today', area: 'ci', message: 'the real server check', stack: '', browser: 'node' })) === true, '3. an error added, nothing read back');
  const stale = await A.db.rows.push([{ kind: 'draft', id: 'draft', body: '{"id":"w1"}', t: 5000, dev: 'dev-ci', a: 0 }]).then(() => A.db.rows.push([{ kind: 'draft', id: 'draft', body: '{"id":"w2"}', t: 6000, dev: 'dev-ci', a: 0, over_t: 1, over_dev: 'nobody' }])).then(() => 'taken', e => String(e.message));
  ok(/rows_draft_(stale|time)/.test(stale), '3. the SQL\'s own error names reach the app with their names (rows_draft_stale)', stale);
  const moved = await A.db.rows.push([row('c3', 1002)], 0).then(() => 'taken', e => String(e.message));
  ok(/rows_moved/.test(moved), '3. and rows_moved', moved);

  /* ---------- 4. The limits the app relies on ---------- */
  const big = Array.from({ length: 200 }, (_, i) => row('big' + i, 2000 + i, { body: JSON.stringify({ id: 'big' + i, notes: 'x'.repeat(1900) }) }));
  const t0 = Date.now();
  const took = await A.db.rows.push(big).then(() => true, e => String(e.message));
  ok(took === true && Date.now() - t0 < 8000, `4. a push of 200 rows and about 400 KB is taken inside 8 s (${Date.now() - t0} ms)`, took);
  const page = await A.db.rows.pull(0, 500);
  const pageList = await A.db.rows.list(0, 500);
  ok(page.rows.length >= 200 && pageList.length >= 200, `4. a pull and a list of up to 500 rows come back whole (${page.rows.length}, ${pageList.length})`);

  /* ---------- 5. The row rule ---------- */
  const theirs = await B.db.rows.pull(0, 500);
  ok(!theirs.rows.some(r => r.id === 'c1'), '5. the second account reads none of the first\'s rows', theirs.rows.length);
  await B.db.rows.push([row('c1', 9000)]);
  const mine = (await A.db.rows.pull(0, 500)).rows.find(r => r.id === 'c1');
  ok(mine && mine.t === 1000, '5. its push of the same key makes its own row, the first\'s unchanged', mine);

  // Signed out, with the publishable key alone: every call refused.
  const raw = (p, body, token) => fetch(URL + p, { method: body === undefined ? 'GET' : 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }).then(async r => ({ status: r.status, body: await r.text() }));
  const out = [await raw('/rest/v1/rpc/records_pull', { since: 0, most: 5 }), await raw('/rest/v1/rpc/records_push', { p: [row('x', 1)] }), await raw('/rest/v1/rpc/records_digest', {}), await raw('/rest/v1/records?select=kind,id&limit=5')];
  ok(out.every(r => r.status >= 400 || r.body === '[]'), '5. signed out, every call is refused or reads nothing', out.map(r => r.status + ' ' + r.body.slice(0, 60)));

  /* ---------- 6. Writers at the same moment ---------- */
  const W = await Promise.all([1, 2, 3, 4].map(async k => { const C = await account('ci-a@ironapp.org'); return C; }));
  const top0 = (await A.db.rows.pull(Number.MAX_SAFE_INTEGER, 1)).top;
  await Promise.all(W.map((C, k) => Promise.all(Array.from({ length: 10 }, (_, i) => C.db.rows.push([row(`w${k}-${i}`, 3000 + k * 100 + i)])))));
  const after = (await A.db.rows.pull(top0, 500)).rows;
  const seqs = after.map(r => r.seq);
  ok(after.filter(r => /^w\d-\d$/.test(r.id)).length === 40 && new Set(seqs).size === seqs.length, '6. four clients pushing one account at once: every change numbered once, none lost', { n: after.length });

  /* ---------- 7. The documents guard ---------- */
  const doc = n => ({ v: 1, at: 1000 + n, et: 1000 + n, w: 'dev-ci.' + n, json: '{"sessions":[]}' });
  const tokenOf = C => { const st = C.P.localStorage; for (let i = 0; i < st.length; i++) { const v = st.getItem(st.key(i)); if (v && v.includes('access_token')) try { return JSON.parse(v).access_token; } catch (e) { /* not the sign-in */ } } return null; };
  /* A document written as the builds before 2.98 wrote one: added when it is new, else changed only where it still holds
     the write mark read (`w`). 'taken' when one row was written; else what the server said. */
  const docPut = async (C, id, data, w) => {
    const at = `data/users/${C.id}/${id}`;
    const q = new URLSearchParams(w ? { path: 'eq.' + at, 'data->>w': 'eq.' + w, select: 'path' } : { select: 'path' });
    const r = await fetch(`${URL}/rest/v1/docs?${q}`, { method: w ? 'PATCH' : 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json', Prefer: 'return=representation', Authorization: 'Bearer ' + tokenOf(C) }, body: JSON.stringify(w ? { data } : { user_id: C.id, path: at, data }) });
    const t = await r.text();
    return r.status < 300 ? (JSON.parse(t).length === 1 ? 'taken' : 'nothing written') : (t.match(/docs_[a-z]+/) || [r.status + ' ' + t])[0];
  };
  const first = await docPut(A, 'ci-doc', doc(1));
  ok(first === 'taken', '7. a document written while the documents decide', first);
  await A.db.rows.push([{ kind: 'meta', id: 'layout', body: JSON.stringify({ made: 'ci', decides: 'rows', level: 2, gen: 2, at: 1 }), t: Date.now(), dev: 'dev-ci', a: 0 }]);
  const seen = 'dev-ci.1';
  const frozen = await docPut(A, 'ci-doc', doc(2), seen);
  ok(frozen === 'docs_frozen', '7. with the rows deciding, a write is refused by name', frozen);
  const back = await docPut(A, 'ci-doc', { ...doc(3), back: true }, seen);
  ok(back === 'taken', '7. one carrying back is taken', back);
  const free = await docPut(B, 'ci-doc', doc(4));
  ok(free === 'taken', '7. the second account writes freely', free);

  // The copy of the log an account kept from before its move, which "Erase Everything" deletes: its own documents alone, with the rows deciding.
  await docPut(A, 'photo', { ...doc(5), back: true });
  const under = C => C.db.collection(`data/users/${C.id}`).get().then(s => s.docs.map(d => d.id).sort().join());
  await A.db.collection(`data/users/${A.id}`).remove('photo');
  const oneGone = await under(A);
  await A.db.collection(`data/users/${B.id}`).remove();
  const others = await under(B);
  await A.db.collection(`data/users/${A.id}`).remove();
  ok(oneGone === 'ci-doc' && others === 'ci-doc' && (await under(A)) === '', '7. an account deletes one of its old documents, then all of them, and never another account\'s', { oneGone, others, left: await under(A) });
  // One document again, for the checks on every table below.
  await docPut(A, 'ci-doc', { ...doc(6), back: true });

  /* ---------- 8. The error log ---------- */
  const add = (C, n) => C.db.errors.add({ version: '2.79', build: cfg.APP_VERSION, screen: 'today', area: 'ci', message: 'cap ' + n, stack: '', browser: 'node' }).then(() => 'taken', e => String(e.message));
  const read = await raw('/rest/v1/app_errors?select=message', undefined, tokenOf(A));
  ok(read.status >= 400 || read.body === '[]', '8. a read of the error log is refused, signed in', read.status + ' ' + read.body.slice(0, 80));
  const anon = await raw('/rest/v1/app_errors', { version: '2.79', build: 'b', screen: 's', area: 'ci', message: 'signed out', stack: '', browser: '' });
  ok(anon.status >= 400, '8. signed out, an add is refused', anon.status);
  let dropped = 0;
  for (let i = 0; i < 52; i++) if ((await add(B, i)) !== 'taken') dropped++;
  ok(dropped === 0, '8. the 51st and 52nd of a day are dropped with no error', dropped);

  /* ---------- 10. The row rule on every table (2.92, items 45 and 85) ---------- */
  if (FAKE) console.log('note 10. the row rule on every table needs the test project; the stand-in server has no tables to read');
  else {
    // Part 4's tables, from SUPABASE.md's own text, with the first account as the one reader.
    const part4 = blocks.find(b => /create table public\.feedback \(/.test(b));
    remake(`drop table if exists public.feedback_readers, public.feedback cascade; drop function if exists public.feedback_limit() cascade;`, part4.replace(/'YOUR IRONLOG ACCOUNT EMAIL'/, "'ci-a@ironapp.org'"));
    if (BROKEN === 'rls') psql(`drop policy "own rows only" on public.docs_preview; create policy "open" on public.docs_preview for all to authenticated using (true) with check (true);`);
    psql(`notify pgrst, 'reload schema';`);
    const TABLES = ['docs', 'docs_preview', 'records', 'records_preview', 'app_errors', 'app_errors_preview', 'feedback', 'feedback_readers'];
    // Postgres writes a true joined to text as the word true: each table is named with on or off instead.
    const cat = psql(`select tablename || ':' || case when rowsecurity then 'on' else 'off' end from pg_tables where schemaname = 'public' order by 1;`).trim().split('\n').filter(Boolean);
    const on = Object.fromEntries(cat.map(l => l.split(':')));
    ok(TABLES.every(t => on[t] === 'on') && cat.every(l => l.endsWith(':on')), '10. the catalog: every table in public has row level security on, the eight the app uses among them', cat);
    const tA = tokenOf(A), tB = tokenOf(B);
    const rest = (method, p, body, token, prefer) => fetch(URL + p, { method, headers: { apikey: KEY, 'Content-Type': 'application/json', Prefer: prefer || 'return=representation', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }).then(async r => ({ status: r.status, body: await r.text() }));
    // The first account's rows in each table, made the way the app makes them (or, for the reader row, by SQL above).
    for (let i = 0; i < 30; i++) { const r = await rest('GET', '/rest/v1/feedback?select=id&limit=1', undefined, tA); if (r.status === 200) break; await wait(1000); }
    await rest('POST', '/rest/v1/docs_preview', { path: `data/users/${A.id}/ci-pv`, data: { v: 1 } }, tA);
    await rest('POST', '/rest/v1/rpc/records_preview_push', { p: [row('pv1', 1)] }, tA);
    await rest('POST', '/rest/v1/app_errors_preview', { version: cfg.DISPLAY_VERSION, build: cfg.APP_VERSION, screen: 'today', area: 'ci', message: 'preview row', stack: '', browser: 'node' }, tA, 'return=minimal');
    const fb = await rest('POST', '/rest/v1/feedback', { category: 'bug', message: 'the real server check of the row rule', context: {} }, tA, 'return=minimal');
    ok(fb.status < 300, '10. (the first account adds a report, as the app does)', fb);
    const count = () => Object.fromEntries(TABLES.map(t => [t, Number(psql(`select count(*) from public.${t} where user_id = '${A.id}';`).trim())]));
    const before = count();
    ok(TABLES.every(t => before[t] > 0), '10. (the first account has a row in each of the eight)', before);
    // Each try: a read of all, an add as the first account, a change and a delete of the first account's rows.
    const patch = { docs: { data: { v: 9 } }, docs_preview: { data: { v: 9 } }, records: { body: 'x' }, records_preview: { body: 'x' }, app_errors: { message: 'x' }, app_errors_preview: { message: 'x' }, feedback: { message: 'changed by someone else' }, feedback_readers: { user_id: B.id } };
    const add = { docs: { user_id: A.id, path: 'ci-add', data: {} }, docs_preview: { user_id: A.id, path: 'ci-add', data: {} }, records: { user_id: A.id, kind: 'session', id: 'ci-add', body: '{}' }, records_preview: { user_id: A.id, kind: 'session', id: 'ci-add', body: '{}' }, app_errors: { user_id: A.id, version: '1', build: 'b', screen: 's', area: 'a', message: 'm' }, app_errors_preview: { user_id: A.id, version: '1', build: 'b', screen: 's', area: 'a', message: 'm' }, feedback: { user_id: A.id, category: 'bug', message: 'written as someone else' }, feedback_readers: { user_id: A.id } };
    const leaks = [];
    for (const [who, token] of [['the second account', tB], ['signed out', null]]) {
      for (const t of TABLES) {
        const r = await rest('GET', `/rest/v1/${t}?select=*&limit=1000`, undefined, token);
        let rows = [];
        try { rows = r.status < 300 ? JSON.parse(r.body) : []; } catch (e) { rows = [r.body]; }
        if (rows.some(x => x && x.user_id === A.id)) leaks.push(`${who} read ${t}`);
        const a = await rest('POST', `/rest/v1/${t}`, add[t], token);
        if (a.status < 300) leaks.push(`${who} added to ${t} as the first account (${a.status})`);
        const u = await rest('PATCH', `/rest/v1/${t}?user_id=eq.${A.id}`, patch[t], token);
        if (u.status < 300 && u.body.trim() !== '[]' && u.body.trim() !== '') leaks.push(`${who} changed ${t}: ${u.body.slice(0, 80)}`);
        const d = await rest('DELETE', `/rest/v1/${t}?user_id=eq.${A.id}`, undefined, token);
        if (d.status < 300 && d.body.trim() !== '[]' && d.body.trim() !== '') leaks.push(`${who} deleted from ${t}: ${d.body.slice(0, 80)}`);
      }
    }
    // The reports' own rule: the reader reads every report; the second account reads none, not even its own, and cannot make itself a reader.
    const bAdd = await rest('POST', '/rest/v1/feedback', { category: 'idea', message: 'a report from the second account', context: {} }, tB, 'return=minimal');
    const aRead = await rest('GET', '/rest/v1/feedback?select=message', undefined, tA);
    const bRead = await rest('GET', '/rest/v1/feedback?select=message', undefined, tB);
    ok(bAdd.status < 300 && /second account/.test(aRead.body) && bRead.status < 300 && bRead.body.trim() === '[]', '10. reports: anyone signed in adds one, the reader reads them all, the second account none', { bAdd: bAdd.status, aRead: aRead.body.slice(0, 120), bRead: bRead.body.slice(0, 120) });
    const after = count();
    ok(!leaks.length, '10. in each of the eight tables, the second account and a visitor signed out read none of the first account\'s rows, add none as it, change none and delete none', leaks);
    ok(TABLES.every(t => after[t] === before[t]) && psql(`select data::text from public.docs_preview where user_id = '${A.id}' and path = 'data/users/${A.id}/ci-pv';`).trim() === '{"v": 1}', '10. the first account\'s rows are as they were', { before, after });
  }

  /* ---------- 11. The preview's own tables (2.95.5): made here, for the preview this pull request publishes ---------- */
  {
    if (!FAKE) console.log(require('../scripts/preview-sql').previewTables(psql) ? "note 11. the preview's tables made from this SUPABASE.md" : "note 11. the preview's tables are this SUPABASE.md's already");
    const PA = await account('ci-a@ironapp.org', true), PB = await account('ci-b@ironapp.org', true);
    // The Data API serves the preview's schema once it has read its settings again: asked until it does.
    let first = null;
    for (let i = 0; i < 40 && first === null; i++) { first = await PA.db.rows.digest().catch(() => null); if (first === null) await wait(1500); }
    ok(first && typeof first.n === 'number', "11. the preview's own schema answers the preview's account code", first);
    const id = 'pv' + Date.now();
    const put = await PA.db.rows.push([row(id, 1000)]).then(r => !!(r && r.rows), e => String(e.message));
    const back = await PA.db.rows.pull(0, 500).catch(e => String(e.message));
    ok(put === true && back.rows.some(r => r.id === id) && (await PA.db.rows.guarded()) === true, '11. a record written on the preview is read back there', { put });
    ok(!(await A.db.rows.pull(0, 500)).rows.some(r => r.id === id), "11. and is in none of the public schema's tables");
    ok(!(await PB.db.rows.pull(0, 500)).rows.some(r => r.id === id), '11. another account of the preview reads none of it');
    const bare = await fetch(URL + '/rest/v1/records?select=id&limit=5', { headers: { apikey: KEY, 'Accept-Profile': 'preview' } }).then(async r => ({ status: r.status, body: await r.text() }));
    ok(bare.status >= 400 || bare.body.trim() === '[]', '11. signed out, it reads nothing', bare);
    // Every table of the schema, by the catalog, and a crossing tried on each one the app reads or writes there.
    if (!FAKE) {
      const cat = psql(`select tablename || ':' || case when rowsecurity then 'on' else 'off' end from pg_tables where schemaname = 'preview' order by 1;`).trim().split('\n').filter(Boolean);
      ok(cat.join() === 'app_errors:on,docs:on,records:on', "11. every table in the preview's schema has row level security on", cat);
      const tB = JSON.parse(PB.P.localStorage.getItem(`${cfg.STORAGE_ID}-preview.auth`) || '{}').access_token;
      const as = (method, table, body) => fetch(`${URL}/rest/v1/${table}${method === 'GET' ? '?select=user_id&limit=50' : ''}`, { method, headers: { apikey: KEY, Authorization: 'Bearer ' + tB, 'Content-Type': 'application/json', Prefer: 'return=minimal', [method === 'GET' ? 'Accept-Profile' : 'Content-Profile']: 'preview' }, body: body && JSON.stringify(body) }).then(async r => ({ status: r.status, body: await r.text() }));
      psql(`insert into preview.docs (user_id, path, data) values ('${PA.id}', 'ci', '{}') on conflict do nothing; insert into preview.app_errors (user_id, version, build, screen, area, message, stack, browser) values ('${PA.id}', '1', 'b', 'today', 'ci', 'm', '', 'node');`);
      const leaks = [];
      for (const t of ['docs', 'records', 'app_errors']) { const r = await as('GET', t); if (r.status < 300 && r.body.includes(PA.id)) leaks.push(`read ${t}`); }
      for (const [t, b] of [['docs', { user_id: PA.id, path: 'ci2', data: {} }], ['records', { user_id: PA.id, kind: 'session', id: 'x', body: '{}' }], ['app_errors', { user_id: PA.id, version: '1', build: 'b', screen: 's', area: 'a', message: 'm', stack: '', browser: 'n' }]]) { const r = await as('POST', t, b); if (r.status < 300) leaks.push(`wrote ${t} as another`); }
      ok(!!tB && !leaks.length, '11. another account reads none of the first\'s rows in any of them, and writes none as it', leaks);
      psql(`delete from preview.app_errors where user_id = '${PA.id}'; delete from preview.docs where user_id = '${PA.id}';`);
    }
    ok(PA.P.ironlogFeedback === undefined && PA.P.ironlogAuth.deleteAccount === undefined, '11. the preview has no report service and no Delete my account');
    if (!FAKE) psql(`delete from preview.records where user_id in ('${PA.id}', '${PB.id}'); delete from preview.docs where user_id in ('${PA.id}', '${PB.id}');`);
  }

  /* ---------- 9. Clears its tables; the two accounts stay ---------- */
  if (!FAKE) psql(`delete from public.records; delete from public.docs; delete from public.app_errors; delete from public.records_preview; delete from public.docs_preview; delete from public.app_errors_preview; delete from public.feedback;`);
  if (fake) await fake.close();
  console.log(fails.length ? `${fails.length} FAILED` : 'ALL PASS'); process.exit(fails.length ? 1 : 0);
})().catch(e => { console.log('FAIL crash', (e && e.stack) || e, (e && e.serverSaid) ? 'the server said: ' + e.serverSaid : ''); process.exit(1); });
