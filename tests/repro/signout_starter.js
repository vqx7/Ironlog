// RC57-3: Sign Out (the log removed: the phone keeps an empty log, which holds a fresh ready-made starter routine), a
// weigh-in logged on the phone signed out, then Sign In again to the same account (a first link, the notes forgotten).
// Done twice. Asked: the account and the phone hold the account's routines and no second copy of the starter, and the
// weigh-ins are kept.
//   node signout_starter.js <source dir|->
const path = require('path');
const L = require('./signlib');
const src0 = process.argv[2] && process.argv[2] !== '-' ? path.resolve(process.argv[2]) : path.join(__dirname, '..', '..');
const dir = L.sourceOf(src0, 262144);
(async () => {
  const C = L.accountOf({});
  const clock = { t: Date.UTC(2026, 11, 8, 10) };
  const until = L.untilOf(clock, 0);
  const G = L.tabGroup();
  const A = L.wire(await L.phoneOf(dir, { name: 'A', clock, seed: 1011, group: G }).start(S => { S.sessions.push(L.mkSession('s1', '2026-11-16')); S.settings.onboarded = true; }), C);
  clock.t += 2000; await A.tick();
  await until(A, L.signIn(A, 'u')); await until(A, A.sync()); await until(A, A.settle());
  const routines = () => { const core = C.all('u').core; return core && Array.isArray(core.routines) ? core.routines.map(r => r.name) : []; };
  const before = routines();
  L.note('build', A.E.DISPLAY_VERSION, 'the account holds the routines', JSON.stringify(before));
  for (let round = 1; round <= 2; round++) {
    clock.t += 60000;
    await until(A, L.signOut(A, true)); await L.turns(40);
    clock.t += 60000;
    A.E.act(() => { const S = A.state(); S.bodyweights.push({ id: 'w' + round, date: '2026-12-0' + round, kg: 80 + round, demo: false }); });
    await L.turns(20);
    clock.t += 60000;
    await until(A, L.signIn(A, 'u')); for (let i = 0; i < 3; i++) { clock.t += 61000; await until(A, A.tick()); await until(A, A.sync()); }
    L.note(`round ${round}: the account holds`, JSON.stringify(routines()), 'the phone', JSON.stringify(A.state().routines.map(r => r.name)));
  }
  L.ok(JSON.stringify(routines()) === JSON.stringify(before), 'the account holds its own routines and no second copy of the starter', routines());
  L.ok(JSON.stringify(A.state().routines.map(r => r.name)) === JSON.stringify(before), 'and the phone the same', A.state().routines.map(r => r.name));
  const w = (C.all('u')['b-2026'] || { bodyweights: [] }).bodyweights.map(b => b.id).sort();
  L.ok(JSON.stringify(w) === '["w1","w2"]' && A.state().bodyweights.map(b => b.id).sort().join() === 'w1,w2', 'both weigh-ins are kept, on the phone and in the account', [w, A.state().bodyweights.map(b => b.id)]);
  console.log(L.failed() ? `${L.failed()} FAILED on ${src0}` : `ALL PASS on ${src0}`);
  process.exit(L.failed() ? 1 : 0);
})().catch(e => { console.log('crashed', e && e.stack || e); process.exit(2); });
