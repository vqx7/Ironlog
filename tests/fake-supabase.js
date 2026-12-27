// A small stand-in for Supabase, for tests only: the parts of Auth (GoTrue)
// and the Data API (PostgREST) that supabase-js calls for Ironlog, with the
// same row rule as the real table (each signed-in user sees only their own
// rows, signed-out requests see nothing). It also serves a folder of static
// files, so the app and its "cloud" share one origin like in production.
//
// start(root, {tables: false}) starts a project without the rows' SQL, until recordsOn(): a server that answers that it
// has no such table.
// start(root) -> {base, users, rows, feedback, setMinPassword(n), confirm(email), addReader(email), feedbackTables(on), feedbackKey(on), loseReplies(n), expireTokens(email?), captchaSeen, captcha(on), refuseWrites(on), failOnce(path, status, body), saved(preview?) (what the accounts hold, their rows read as the documents once held them), recordsOn() (the rows' SQL, with the documents guard and the error log of Part 9), errors, errorsHang(on), errorsFail(on), log, close()}
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const b64u = o => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');

function start(root, { tables = true } = {}) {
  const users = new Map();      // email -> user
  const tokens = new Map();     // access token -> {uid, exp}
  const refresh = new Map();    // refresh token -> uid
  const rows = new Map();       // `${uid} ${path}` -> {user_id, path, data, updated_at}
  const rowsLive = rows;
  const rowsPreview = new Map(); // the same for public.docs_preview (the preview build, r24)
  let pvOn = true;              // false: docs_preview is not created yet
  let recordsDb = null;         // the tables of SUPABASE.md, Part 8, on a real Postgres engine (tests/rowsdb.js), as every lifter's account has them; null on a project without them (tables: false)
  const recordsOn = () => (recordsDb = recordsDb || require('./rowsdb').rowsDb());
  if (tables) recordsOn();
  const held = { records: new Map(), records_preview: new Map() }; // what each account holds in its rows, as last written: uid -> rows
  let minPassword = 6;          // the server's own shortest password (Supabase's default); a project can ask more
  const feedback = [];          // rows of public.feedback
  const errors = [];            // every request to the app's error log (Part 9): who, the path, its headers' asks and the row sent
  let errorsHang = false, errorsFail = false; // the error log's requests never answered, or answered with a failure
  const readers = new Set();    // user ids in public.feedback_readers
  let fbOn = true;              // false: the feedback tables are not created yet
  let fbKey = true;             // false: the table as step 1 made it before r63, with no client_id column (SUPABASE.md, Part 4)
  let fbLose = 0;               // the next reports' answers lost on the way back: stored, then the connection dropped (PENDING 306)
  /* CAPTCHA protection (r66, PENDING 378): what each auth request carried as its token, and, once turned on, the
     server's refusal of a request without a good one, as Supabase Auth refuses it. A token is good once: the stand-in
     Turnstile (tests/r66s.js) issues "tok-" tokens. A refresh of a sign-in and the code's check are not asked. */
  const captchaSeen = [];       // {path, grant, token} for every POST to signup, token, recover, resend, otp and verify
  let captchaOn = false; const captchaUsed = new Set();
  const log = [];
  let failOnce = null;          // {path, status, body}: the next auth request to that path answered with that error, once (2.28, 2.27-F7)
  let refuseWrites = false;     // true: every write of an account's records fails, as while the database restarts
  let tokenLife = 3600; let deny = false; let fnDeployed = false; const gone = new Set(); const codeLife = 3600 * 1000;
  const now = () => Math.floor(Date.now() / 1000);
  const userJson = u => ({ id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email,
    email_confirmed_at: u.confirmed ? u.created : null, confirmed_at: u.confirmed ? u.created : null,
    app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: {},
    identities: [{ id: u.id, identity_id: u.id, user_id: u.id, provider: 'email', identity_data: { sub: u.id, email: u.email } }],
    created_at: u.created, updated_at: u.created });
  function session(u) {
    const exp = now() + tokenLife;
    const at = [b64u({ alg: 'HS256', typ: 'JWT' }), b64u({ sub: u.id, email: u.email, role: 'authenticated', aud: 'authenticated', exp, iat: now(), session_id: crypto.randomUUID() }), b64u(crypto.randomBytes(16))].join('.');
    const rt = crypto.randomBytes(12).toString('hex');
    tokens.set(at, { uid: u.id, exp }); refresh.set(rt, u.id);
    return { access_token: at, token_type: 'bearer', expires_in: tokenLife, expires_at: exp, refresh_token: rt, user: userJson(u) };
  }
  const byId = id => [...users.values()].find(u => u.id === id);
  function caller(req) {
    const h = req.headers.authorization || '';
    const t = h.replace(/^Bearer /, '');
    const k = tokens.get(t);
    if (!k) return null;
    if (k.exp < now()) return { expired: true };
    /* An access token outlives its account until it expires, as a real JWT
       does (r55.1): the account's rows are gone, its writes break the docs
       table's foreign key, and the auth service says the user is not found. */
    return byId(k.uid) || (gone.has(k.uid) ? { gone: true, id: k.uid } : null);
  }
  const send = (res, code, body, extra) => {
    res.writeHead(code, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', ...(extra || {}) });
    res.end(body === undefined ? '' : JSON.stringify(body));
  };
  const authErr = (res, code, error_code, msg) => send(res, code, { code, error_code, msg });
  const reEsc = c => c.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  function likeRe(p) {
    let re = '';
    for (let i = 0; i < p.length; i++) {
      const ch = p[i];
      if (ch === '\\' && i + 1 < p.length) re += reEsc(p[++i]);
      else if (ch === '%' || ch === '*') re += '.*';
      else if (ch === '_') re += '.';
      else re += reEsc(ch);
    }
    return new RegExp('^' + re + '$');
  }

  /* What the accounts hold, as a suite reads it: one entry a document, {user_id, path, data: {json}}. An account on its
     rows is read from them, its records put where the documents had them (a half-month of sessions, a year of weigh-ins,
     the core), so one check reads an account the same however it is saved; one still in documents, from those. */
  function savedAs(docs, byUser) {
    const out = [...docs.values()].filter(r => !byUser.has(r.user_id));
    for (const [user_id, list] of byUser) {
      const D = {}, at = p => (D[p] = D[p] || {}), into = (p, k, x) => { (at(p)[k] = at(p)[k] || []).push(x); };
      at('core');
      for (const r of list) {
        if (r.body == null || ['meta', 'device', 'frozen'].includes(r.kind)) continue;
        const x = JSON.parse(r.body), gone = r.gone_saw !== null && r.gone_saw === r.t && r.gone_saw_dev === r.dev, day = String((x && x.date) || '');
        if (gone) { if (!r.gone_good) into('core', 'trash', { id: r.id, kind: r.kind, date: r.gone_day, data: x }); }
        else if (r.kind === 'session' || r.kind === 'cardio') into(`s-${day.slice(0, 7)}-${+day.slice(8) < 16 ? 1 : 2}`, r.kind === 'session' ? 'sessions' : 'cardio', x);
        else if (r.kind === 'bodyweight' || r.kind === 'measurement') into(`b-${day.slice(0, 4)}`, r.kind + 's', x);
        else if (r.kind === 'draft') { if (x) at('draft').draft = x; }
        else if (r.kind === 'photo') D.photo = x;
        else if (r.kind === 'setting') { at('core').settings = at('core').settings || {}; at('core').settings[r.id] = x; }
        else if (r.kind !== 'core') into('core', { routine: 'routines', exercise: 'exercises', injury: 'injuries', break: 'breaks', weekplan: 'weekPlans' }[r.kind] || r.kind, x);
      }
      for (const p in D) out.push({ user_id, path: `data/users/${user_id}/${p}`, data: { json: JSON.stringify(D[p]) } });
    }
    return out;
  }
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', c => { body += c; });
    req.on('end', () => {
      const u = new URL(req.url, 'http://x');
      let p = u.pathname;
      /* The preview's own schema (2.95.5), asked for as the Data API is asked, by a header: the same tables under the
         names this stand-in keeps them by. */
      if (p.startsWith('/rest/v1/') && (req.headers['accept-profile'] || req.headers['content-profile']) === 'preview')
        p = p.replace(/^\/rest\/v1\/(rpc\/)?(docs|records|app_errors)(?=$|_)/, '/rest/v1/$1$2_preview');
      if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' }); res.end(); return; }
      const json = () => { try { return body ? JSON.parse(body) : {}; } catch (e) { return {}; } };
      if (p.startsWith('/auth/v1/') || p.startsWith('/rest/v1/')) log.push(`${req.method} ${p}${u.search}`);
      if (p.startsWith('/auth/v1/') && !req.headers.apikey) return authErr(res, 401, 'no_api_key', 'No API key found in request');
      if (failOnce && p === failOnce.path) { const f = failOnce; failOnce = null; return send(res, f.status, f.body); }
      // ---- Auth ----
      if (req.method === 'POST' && /^\/auth\/v1\/(signup|token|recover|resend|otp|verify)$/.test(p)) {
        const b = json(); const tok = b.gotrue_meta_security && b.gotrue_meta_security.captcha_token;
        captchaSeen.push({ path: p.slice(9), grant: u.searchParams.get('grant_type'), token: tok === undefined ? null : tok });
        const asked = p !== '/auth/v1/verify' && !(p === '/auth/v1/token' && u.searchParams.get('grant_type') !== 'password');
        if (captchaOn && asked) {
          if (!tok) return authErr(res, 400, 'captcha_failed', 'captcha protection: request disallowed (no captcha response)');
          if (!/^tok-/.test(tok) || captchaUsed.has(tok)) return authErr(res, 400, 'captcha_failed', 'captcha protection: request disallowed (captcha verification process failed)');
          captchaUsed.add(tok);
        }
      }
      if (p === '/auth/v1/signup' && req.method === 'POST') {
        const { email, password } = json();
        if (!password || password.length < minPassword) return send(res, 422, { code: 422, error_code: 'weak_password', msg: `Password should be at least ${minPassword} characters.`, weak_password: { reasons: ['length'] } });
        const ex = users.get(email);
        if (ex) { const f = userJson(ex); f.identities = []; f.id = crypto.randomUUID(); return send(res, 200, f); }
        // r45: each sign-up's email carries a 6-digit code as well as the link; only the newest works, for an hour.
        const nu = { id: crypto.randomUUID(), email, password, confirmed: false, created: new Date().toISOString(), code: String(crypto.randomInt(0, 1e6)).padStart(6, '0'), codeAt: Date.now(), sentAt: Date.now() };
        users.set(email, nu);
        return send(res, 200, userJson(nu));
      }
      if (p === '/auth/v1/token' && req.method === 'POST') {
        const g = u.searchParams.get('grant_type'); const b = json();
        if (g === 'password') {
          const x = users.get(b.email);
          if (!x || x.password !== b.password) return authErr(res, 400, 'invalid_credentials', 'Invalid login credentials');
          if (!x.confirmed) return authErr(res, 400, 'email_not_confirmed', 'Email not confirmed');
          return send(res, 200, session(x));
        }
        if (g === 'refresh_token') {
          const id = refresh.get(b.refresh_token); if (!id) return authErr(res, 400, 'refresh_token_not_found', 'Invalid Refresh Token: Refresh Token Not Found');
          // A deleted user's refresh token is refused, as the real server does, rather than crashing the stand-in (r34.2, found by the review).
          refresh.delete(b.refresh_token); const u = byId(id); if (!u) return authErr(res, 400, 'user_not_found', 'User from sub claim in JWT does not exist');
          return send(res, 200, session(u));
        }
        return authErr(res, 400, 'unsupported_grant_type', 'unsupported grant');
      }
      if (p === '/auth/v1/user') {
        const c = caller(req); if (!c || c.expired) return authErr(res, 401, 'bad_jwt', 'invalid JWT');
        if (c.gone) return authErr(res, 403, 'user_not_found', 'User from sub claim in JWT does not exist');
        if (req.method === 'PUT') { const b = json(); if (b.password) { if (b.password === c.password) return authErr(res, 422, 'same_password', 'New password should be different from the old password.'); c.password = b.password; } }
        return send(res, 200, userJson(c));
      }
      // r45: confirming with the code, as the real service answers: only type 'email' verifies a sign-up's code, and a
      // wrong, used or expired code all get the same 403 otp_expired (the real service does not tell them apart).
      if (p === '/auth/v1/verify' && req.method === 'POST') {
        const b = json(); const x = users.get(b.email); const bad = () => authErr(res, 403, 'otp_expired', 'Token has expired or is invalid');
        if (b.type !== 'email') return authErr(res, 400, 'validation_failed', 'Verify requires a valid type');
        if (!x || x.confirmed || !x.code || b.token !== x.code || Date.now() - x.codeAt > codeLife) return bad();
        x.confirmed = true; x.code = null; return send(res, 200, session(x));
      }
      if (p === '/auth/v1/resend' && req.method === 'POST') {
        const b = json(); const x = users.get(b.email);
        if (b.type !== 'signup') return authErr(res, 400, 'validation_failed', 'Resend requires a valid type');
        if (x && !x.confirmed) { const wait = 60 - Math.floor((Date.now() - x.sentAt) / 1000); if (wait > 0) return authErr(res, 429, 'over_email_send_rate_limit', `For security purposes, you can only request this after ${wait} seconds.`); x.code = String(crypto.randomInt(0, 1e6)).padStart(6, '0'); x.codeAt = x.sentAt = Date.now(); x.redirect = b.options && b.options.email_redirect_to || u.searchParams.get('redirect_to') || null; }
        return send(res, 200, {});
      }
      if (p === '/auth/v1/logout') { const t = (req.headers.authorization || '').replace(/^Bearer /, ''); tokens.delete(t); return send(res, 204); }
      if (p === '/auth/v1/recover') return send(res, 200, {});
      // ---- Edge Function: delete-account ----
      if (p === '/functions/v1/delete-account') {
        if (!fnDeployed) return send(res, 404, { code: 'NOT_FOUND', message: 'Requested function was not found' });
        const c = caller(req); if (!c || c.expired) return send(res, 401, { error: 'Not signed in' });
        for (const [k, r] of [...rows]) if (r.user_id === c.id) rows.delete(k);
        // The rows go with it, by the tables' cascade.
        held.records.delete(c.id);
        if (recordsDb) recordsDb.then(R => R.admin('delete from auth.users where id = $1', [R.uuidOf(c.id)])).catch(() => {});
        users.delete(c.email); gone.add(c.id); for (const [t, v] of [...tokens]) if (v.uid === c.id && t === (req.headers.authorization || '').replace(/^Bearer /, '')) tokens.delete(t);
        for (const [rt, id] of [...refresh]) if (id === c.id) refresh.delete(rt);
        return send(res, 200, { deleted: true });
      }
      // ---- Data API: feedback (anyone adds; only listed readers read) ----
      if (p === '/rest/v1/feedback' || p === '/rest/v1/feedback_readers') {
        const c = caller(req);
        if (c && c.expired) return send(res, 401, { code: 'PGRST303', message: 'JWT expired' });
        if (!fbOn) return send(res, 404, { code: 'PGRST205', message: `Could not find the table 'public.${p.slice(9)}' in the schema cache` });
        if (p === '/rest/v1/feedback_readers') {
          if (req.method !== 'GET') return send(res, 405, { message: 'method' });
          const mine = c && readers.has(c.id) ? [{ user_id: c.id }] : [];
          if (/vnd\.pgrst\.object/.test(req.headers.accept || '')) return mine.length ? send(res, 200, mine[0]) : send(res, 406, { code: 'PGRST116', message: 'no rows' });
          return send(res, 200, mine);
        }
        if (req.method === 'POST') {
          const b = json(); const arr = Array.isArray(b) ? b : [b];
          for (const r of arr) {
            // Since r25: signed-in accounts only, 10 to 1,000 characters, 5 a day each (SUPABASE.md, Part 4).
            if (!c || (r.user_id && r.user_id !== c.id)) return send(res, 401, { code: '42501', message: 'new row violates row-level security policy for table "feedback"' });
            if (!['bug', 'idea', 'question'].includes(r.category) || !r.message || String(r.message).length < 10 || String(r.message).length > 1000) return send(res, 400, { code: '23514', message: 'new row violates check constraint' });
            // A column the table lacks is refused as PostgREST refuses it.
            if (!fbKey && r.client_id !== undefined) return send(res, 400, { code: 'PGRST204', message: "Could not find the 'client_id' column of 'feedback' in the schema cache" });
            // The same report again (r63): the trigger skips it before counting, so it is neither stored nor refused.
            if (r.client_id && feedback.some(f => f.user_id === c.id && f.client_id === r.client_id)) continue;
            if (feedback.filter(f => f.user_id === c.id && Date.now() - Date.parse(f.created_at) < 864e5).length >= 5) return send(res, 400, { code: 'P0001', message: 'feedback_rate_limited' });
            feedback.push({ id: feedback.length + 1, created_at: new Date().toISOString(), user_id: c ? c.id : null, category: r.category, message: r.message, reply_to: r.reply_to || null, screenshot: r.screenshot || null, context: r.context || {}, issue_url: null, client_id: r.client_id || null });
          }
          if (fbLose > 0) { fbLose--; req.socket.destroy(); return; }
          return send(res, 201);
        }
        if (req.method === 'GET') return send(res, 200, c && readers.has(c.id) ? feedback.slice().reverse() : []);
        return send(res, 405, { message: 'method' });
      }
      // ---- Data API: one row per record (records and records_preview), once a suite has run their SQL (recordsOn) ----
      {
        const m = /^\/rest\/v1\/(?:rpc\/(records(?:_preview)?)_(push|pull|digest)|(records(?:_preview)?))$/.exec(p);
        if (m) {
          const table = m[1] || m[3], name = m[2] || 'list';
          // As the Data API answers for a function or a table the project does not have.
          if (!recordsDb) return send(res, 404, m[2] ? { code: 'PGRST202', message: `Could not find the function public.${table}_${name} in the schema cache` } : { code: 'PGRST205', message: `Could not find the table 'public.${table}' in the schema cache` });
          const c = caller(req);
          if (c && c.expired) return send(res, 401, { code: 'PGRST303', message: 'JWT expired' });
          const b = json();
          const args = name === 'push' ? [b.p, b.only_if_top ?? null] : name === 'pull' ? [b.since, b.most] : name === 'list' ? [Number(String(u.searchParams.get('seq') || 'gt.0').replace('gt.', '')), Number(u.searchParams.get('limit') || 1000), u.searchParams.get('select') || ''] : [];
          if (deny) return send(res, 401, { code: '42501', message: 'permission denied for table ' + table });
          if (refuseWrites && name === 'push') return send(res, 503, { code: 'PGRST002', message: 'Could not query the database for the schema cache. Retrying.' });
          // The account is deleted, its sign-in still held by another phone: a write names a user there no longer is.
          if (c && c.gone && name === 'push') return send(res, 409, { code: '23503', message: `insert or update on table "${table}" violates foreign key constraint "${table}_user_id_fkey"`, details: 'Key is not present in table "users".' });
          recordsDb.then(async R => { const out = await R.call(c ? c.id : null, table, name, args); if (name === 'push' && c) held[table].set(c.id, await R.rows(c.id, table)); return out; }).then(
            out => send(res, 200, out),
            e => send(res, e.code === 'denied' ? 403 : 400, { code: e.code === 'denied' ? '42501' : 'P0001', message: String(e.message) })
          );
          return;
        }
      }
      // ---- Data API: the documents guard's check and the app's error log (SUPABASE.md Part 9), with the rows' SQL ----
      {
        const g = /^\/rest\/v1\/rpc\/docs(_preview)?_guarded$/.exec(p);
        if (g) {
          if (!recordsDb) return send(res, 404, { code: 'PGRST202', message: `Could not find the function public.docs${g[1] || ''}_guarded in the schema cache` });
          const c = caller(req);
          recordsDb.then(R => R.call(c ? c.id : null, g[1] ? 'records_preview' : 'records', 'guarded')).then(out => send(res, 200, out), () => send(res, 401, { code: '42501', message: 'permission denied for function' }));
          return;
        }
        const e = /^\/rest\/v1\/app_errors(_preview)?$/.exec(p);
        if (e) {
          if (!recordsDb) return send(res, 404, { code: 'PGRST205', message: `Could not find the table 'public.app_errors${e[1] || ''}' in the schema cache` });
          if (req.method !== 'POST') return send(res, 401, { code: '42501', message: 'permission denied for table app_errors' });
          const c = caller(req), b = json();
          errors.push({ who: c ? c.email : null, path: p, prefer: String(req.headers.prefer || ''), select: u.searchParams.get('select'), row: b });
          if (errorsHang) return;
          if (errorsFail) return send(res, 500, { code: 'XX000', message: 'the error log failed' });
          recordsDb.then(R => R.call(c ? c.id : null, e[1] ? 'records_preview' : 'records', 'erradd', [b])).then(() => send(res, 201), x => send(res, x.code === 'denied' ? 401 : 400, { code: x.code === 'denied' ? '42501' : '23514', message: String(x.message) }));
          return;
        }
      }
      // ---- Data API: tables docs and docs_preview ----
      if (p === '/rest/v1/docs' || p === '/rest/v1/docs_preview') {
        const docsRoute = () => {
          const rows = p === '/rest/v1/docs' ? rowsLive : rowsPreview;
          if (rows === rowsPreview && !pvOn) return send(res, 404, { code: 'PGRST205', message: "Could not find the table 'preview.docs' in the schema cache" });
          const c = caller(req);
          if (c && c.expired) return send(res, 401, { code: 'PGRST303', message: 'JWT expired' });
          if (!c) return send(res, 401, { code: '42501', message: 'permission denied for table docs' });
          if (c.gone && req.method !== 'GET') return send(res, 409, { code: '23503', message: 'insert or update on table "docs" violates foreign key constraint "docs_user_id_fkey"', details: 'Key is not present in table "users".' });
          if (deny) return send(res, 401, { code: '42501', message: 'permission denied for table docs' });
          const prefer = String(req.headers.prefer || '');
          const cols = (u.searchParams.get('select') || '*').split(',');
          const shape = list => list.map(r => cols[0] === '*' ? r : Object.fromEntries(cols.map(k => [k, r[k]])));
          /* The rows of the caller a request's filters pick, as PostgREST reads them: eq, is.null and like on a column or
             on a field of a JSON column (data->>w reads data's field w as text, null when absent, 2.28). */
          const picked = () => {
            let list = [...rows.values()].filter(r => r.user_id === c.id);
            for (const [k, v] of u.searchParams) {
              if (['select', 'limit', 'order', 'offset', 'on_conflict', 'columns'].includes(k)) continue;
              const [op, ...rest] = v.split('.'); const val = rest.join('.');
              const at = r => { if (k.indexOf('->>') < 0) return r[k] === undefined ? null : r[k]; const [col, key] = k.split('->>'); const x = r[col] && r[col][key]; return x === undefined || x === null ? null : typeof x === 'object' ? JSON.stringify(x) : String(x); };
              if (op === 'eq') list = list.filter(r => at(r) !== null && String(at(r)) === val);
              else if (op === 'is' && val === 'null') list = list.filter(r => at(r) === null);
              else if (op === 'like') { const re = likeRe(val); list = list.filter(r => re.test(String(at(r)))); }
              else return { bad: op };
            }
            return { list };
          };
          if (req.method === 'GET') {
            const p0 = picked(); if (p0.bad) return send(res, 400, { code: 'PGRST100', message: 'unsupported filter ' + p0.bad });
            const out = shape(p0.list);
            if (/vnd\.pgrst\.object/.test(req.headers.accept || '')) {
              if (out.length !== 1) return send(res, 406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: `The result contains ${out.length} rows` });
              return send(res, 200, out[0]);
            }
            return send(res, 200, out);
          }
          const answer = (code, list) => (/return=representation/.test(prefer) ? send(res, code, shape(list)) : send(res, code === 200 ? 204 : code));
          if (req.method === 'POST') {
            const b = json(); const arr = Array.isArray(b) ? b : [b];
            // An upsert (2.27 and before: merge-duplicates) overwrites; a plain insert is refused when the row exists, as the primary key refuses it.
            const upsert = /resolution=merge-duplicates/.test(prefer);
            const made = [];
            for (const r of arr) {
              const user_id = r.user_id || c.id;
              if (user_id !== c.id) return send(res, 403, { code: '42501', message: 'new row violates row-level security policy for table "docs"' });
              const k = `${user_id} ${r.path}`;
              if (!upsert && rows.has(k)) return send(res, 409, { code: '23505', message: 'duplicate key value violates unique constraint "docs_pkey"', details: `Key (user_id, path)=(${user_id}, ${r.path}) already exists.` });
              const row = { user_id, path: r.path, data: r.data, updated_at: r.updated_at || new Date().toISOString() };
              rows.set(k, row); made.push(row);
            }
            return answer(201, made);
          }
          if (req.method === 'PATCH') {
            const p0 = picked(); if (p0.bad) return send(res, 400, { code: 'PGRST100', message: 'unsupported filter ' + p0.bad });
            const b = json();
            const changed = [];
            for (const r of p0.list) {
              const row = Object.assign({}, r, b.data !== undefined ? { data: b.data } : {}, { updated_at: b.updated_at || new Date().toISOString() });
              rows.set(`${r.user_id} ${r.path}`, row); changed.push(row);
            }
            return answer(200, changed);
          }
          // A delete needs a filter, as PostgREST on this project refuses one without.
          if (req.method === 'DELETE') {
            const p0 = picked(); if (p0.bad || ![...u.searchParams.keys()].includes('path')) return send(res, 400, { code: p0.bad ? 'PGRST100' : '21000', message: p0.bad ? 'unsupported filter ' + p0.bad : 'DELETE requires a WHERE clause' });
            for (const r of p0.list) rows.delete(`${r.user_id} ${r.path}`);
            return answer(200, p0.list);
          }
          return send(res, 405, { message: 'method' });
        };
        /* With the rows' SQL on, every document write goes through the documents guard first (SUPABASE.md Part 9): once
           the account's rows decide, a write without `back` is refused by name, as the database refuses it. */
        const gc = caller(req);
        if (recordsDb && gc && !gc.expired && (req.method === 'POST' || req.method === 'PATCH')) {
          const b = json(); const arr = Array.isArray(b) ? b : [b];
          const paths = req.method === 'POST' ? arr.map(r => [r.path, r.data]) : [[String(u.searchParams.get('path') || '').replace(/^eq\./, ''), b.data]];
          const docsTable = p === '/rest/v1/docs' ? 'records' : 'records_preview';
          recordsDb.then(async R => { for (const [path, data] of paths) if (data !== undefined) await R.call(gc.id, docsTable, 'docput', [path, data]); }).then(
            () => docsRoute(),
            x => send(res, 400, { code: 'P0001', message: String(x.message) })
          );
          return;
        }
        return docsRoute();
      }
      // ---- static files ----
      let fp = decodeURIComponent(p); if (fp.endsWith('/')) fp += 'index.html';
      const f = path.join(root, fp.replace(/^\/ironlog\//, '/'));
      if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('nf'); return; }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
    });
  });
  return new Promise(r => server.listen(0, '127.0.0.1', () => {
    const base = `http://127.0.0.1:${server.address().port}`;
    r({ base, users, rows, rowsPreview, log,
      previewTable(v) { pvOn = !!v; },
      /* Runs the SQL of SUPABASE.md, Part 8 (the project now has `records` and `records_preview`); answers with the
         database, whose `rows(uid)` reads an account's rows and whose `call(uid, table, name, args)` writes as it. */
      recordsOn,
      saved: preview => savedAs(preview ? rowsPreview : rowsLive, preview ? held.records_preview : held.records),
      /* The app's error log: every request to it (errors), and its requests left unanswered (hang) or failed (fail). */
      errors, errorsHang(on) { errorsHang = !!on; }, errorsFail(on) { errorsFail = !!on; },
      setMinPassword(n) { minPassword = n; },
      addUser(email, password) { const nu = { id: crypto.randomUUID(), email, password, confirmed: true, created: new Date().toISOString() }; users.set(email, nu); return nu; },
      confirm(email) { const x = users.get(email); if (x) { x.confirmed = true; x.code = null; } },
      codeFor(email) { const x = users.get(email); return x && x.code; },
      ageCode(email, ms) { const x = users.get(email); if (x) { x.codeAt -= ms; x.sentAt -= ms; } },
      // Every access token, or one account's only (r64: suites whose cases run side by side expire one account's sign-in without touching the others').
      expireTokens(email) { const u = email ? users.get(email) : null; for (const v of tokens.values()) if (!email || (u && v.uid === u.id)) v.exp = now() - 10; },
      setTokenLife(s) { tokenLife = s; },
      setDeny(v) { deny = !!v; },
      refuseWrites(v) { refuseWrites = !!v; },
      failOnce(path, status, body) { failOnce = { path, status, body }; },
      deployDelete(v) { fnDeployed = !!v; },
      captchaSeen, captcha(v) { captchaOn = !!v; },
      feedback, addReader(email) { const x = users.get(email); if (x) readers.add(x.id); }, feedbackTables(v) { fbOn = !!v; }, feedbackKey(v) { fbKey = !!v; }, loseReplies(n) { fbLose = n; },
      /* server.close waits for every open request to end, and one the browser
         left half sent never does (r33 stopped at 15 minutes on GitHub after
         its last check, 2026-10-14). The suites are done with the server by
         then, so its connections are closed with it. */
      close: () => new Promise(q => { server.close(q); server.closeAllConnections(); if (recordsDb) recordsDb.then(R => R.close(), () => {}); }) });
  }));
}
// Since r26 sign-up and a new password are checked against Have I Been
// Pwned. Suites that sign up answer it here with "not found", so they never
// depend on the real service or on the network the tests run on.
function quietHibp(ctx) {
  return ctx.route(`${require('../scripts/config').HIBP_ORIGIN}/**`, r => r.fulfill({ status: 200, contentType: 'text/plain', headers: { 'Access-Control-Allow-Origin': '*' }, body: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA:0' }));
}
module.exports = { start, quietHibp };
