// The app's words, measured where a lifter reads them (2.78.2; V, 2026-11-25: "trim the paragraphs or hide them"). A
// feature suite (CLAUDE.md, Tests). Screens and the sheets a lifter opens most are drawn on a phone (390 px) and read
// as they show; what a tip or a fold hides is not read there, since a lifter opens it on purpose, and the Guide is
// reading on purpose too. Questions, messages and the names in them are read from the source (scripts/copy.js, the
// app and the account script), since they come from more states than a walk can reach. There a placeholder counts as
// one word: a name, a number or a list from the lifter's log is the lifter's, not the app's; app words a placeholder
// picks (such as "on another device") are not seen, so a message built that way is counted by hand when written.
//   1  No paragraph a screen shows on its own runs past WORDS.block words, and no paragraph of a question (a blank line
//      starts one): past that it is a paragraph to read, not a line to glance at, and goes behind an i or into the Guide.
//   2  A routine's line in the picker says who it is for in a few words (WORDS.who), over the name and its time; the
//      picker's own line above them is one short sentence.
//   3  No message runs past WORDS.toast words: whatever the app says in the toast, a tap's answer, a once-note, a
//      sign-in's or a sync's news, written in place or as a named constant handed to one of them, and the account
//      script's sentences.
//   4  Nothing a lifter reads says "sync" or "cloud": the account is "your account", and a log is saved to it (V,
//      2026-11-25: "there has to be something that makes more sense than sync"). A logged error's own words (an Error
//      handed to the error log) are the app's diagnostics for a report, not the lifter's.
//   5  The names of buttons and screens inside the app's words are bold (W-2, V 2026-11-25: bold): a message, a tip, a
//      question or a help line that names one carries it marked; a message, a question in paragraphs and a tip draw the
//      marks as bold; no screen or attribute shows them as stars.
//   6  With reps in reserve off, as a new install starts (V, 2026-12-03, NEW-275), nothing a lifter reads names it: no
//      "RIR", "reps in reserve" or "RPE" on a screen, a sheet, a tip, a help line, a label or a note the app writes,
//      and effort is said as reps to spare. Only what turns it on names it (Settings' Effort (RIR), the workout's ?
//      link, the first recap's line), and the Guide, read on purpose. Everything drawn is read here, shown or folded,
//      on a new install, a lifter with a log, and the days whose lines speak of effort: a lighter day, a deload week, an
//      injury, a lift back after a break and a low check-in (NEW-276).
//   7  Every name is in Apple's title style (V, 2026-12-03: "not have the horrible AI tendency of only capitalizing the
//      first letter of any title header or name that has more than one word"; Apple's title style, his pick): a tab, a
//      section's or a sheet's title, a button, a chip, a tag, a setting's label, and a name in bold in the app's
//      sentences, wherever it is drawn or written. Every word is capitalized but articles, coordinating conjunctions
//      and prepositions of four letters or fewer, which are capitalized only first, last, after a colon or a bracket,
//      or as a verb's particle (Turn On, Fill In). A heading that is a sentence (a question) keeps sentence style, as
//      Apple writes an alert that is one. The lifter's own words and the library's lift names are data, not names.
//   8  No other workout app is named in anything a lifter reads (V, 2026-10-11; 2026-12-05: "Absolutely de-reference
//      the other app"): not a tip, the Guide, a label or a message. A number taken from another app's published data
//      keeps its source in docs/EVIDENCE.md, which no lifter reads. Read from the source, every text scripts/copy.js
//      lists, so a state no walk reaches is read too.
//   9  A screen says a thing once, in plain words (V, 2026-12-08: "Yes rewrite per your rec"): Stats has no row of
//      buttons over sections of the same names; Plan's header says a cycle's length once and its Days section does not
//      say it again; a muscle to watch, Your Gym and Your Training not set are said so, not "flagged", "usual steps" or
//      "optional"; and the Deload in Take a Break says what its 90% is of.
//  10  Help is short (V, 2026-12-13: "the words explain instead of show"): no tip, How This Works, label's tip, coach's
//      line or help constant runs past WORDS.help words, read from the source as scripts/copy.js lists it, so a state no
//      walk reaches is read too. The Guide is read on purpose, and the privacy notes and the safety text are terms a
//      lifter agrees to, so they are left whole. A whole screen's text (copy.js's "screen") is section 1's.
//  11  The glossary's rules over every text the source holds (2.92, docs/GLOSSARY.md): bracketed asides, "as shown",
//      British spellings and "session" where the glossary says "workout", each a count of the breaks of 2.92 that may
//      only fall; and no em dash or exclamation mark at all.
//      Since 2.93 also lb and kg only (no "lbs" or "kgs") and no word that reads as an AI's or an advert's.
//  12  The effort scale's choices in Settings say the scale and its range in words, with no brackets (2.94, item 96).
// On the build before (`node tests/wording.js baselines/r126.html`) sections 1, 2 and 5's drawn checks read the page
// given; the source-read checks read this checkout, so the build before is checked by running the suite from its
// checkout. Every section fails on 2.78.1 that way.
// WORDING_ONLY=1,3 runs some sections; WORDING_LIST=1 prints every block measured.
const { open } = require('./h');
const fails = [];
const ok = (c, m, x) => { if (!c) { fails.push(m); console.log('FAIL', m, x !== undefined ? JSON.stringify(x).slice(0, 2400) : ''); } else console.log('ok  ', m); return !!c; };
const FILE = process.argv[2] || 'index.html';
const ONLY = process.env.WORDING_ONLY ? process.env.WORDING_ONLY.split(',') : null;
/** The words Settings' search finds a setting by are what a lifter types, not what one reads. */
const searched = e => e.kind === 'text (was)' || (e.kind === 'text (setRow)' && /^[a-z() ]+$/.test(e.text));
const run = n => !ONLY || ONLY.includes(String(n));
const wait = ms => new Promise(r => setTimeout(r, ms));
/** The most words: a paragraph a screen shows on its own, a routine's line in the picker, a message. */
const WORDS = { block: 22, who: 5, toast: 15, help: 60 };
/* Apple's title style (section 7): every word capitalized but articles, coordinating conjunctions and prepositions of
   four letters or fewer, which are capitalized first, last, after a colon or an opening bracket, or as the particle
   of a verb (Turn On, Fill In, Sign Up). A word with a digit, an acronym (RIR, PRs), a word already in mixed case
   (iPhone, e1RM), a unit (lb, kg) and the masked data ⟨x⟩ are kept as written; each part of a hyphenated word is
   capitalized (Warm-Up, Check-In). */
const MINOR = new Set(['a', 'an', 'the', 'and', 'but', 'or', 'nor', 'for', 'so', 'yet', 'as', 'at', 'by', 'in', 'of', 'off', 'on', 'per', 'to', 'up', 'via', 'vs', 'with', 'from', 'into', 'onto', 'over', 'than']);
/** Inside a hyphenated word, the words kept lower case: articles, conjunctions and true prepositions, not a particle. */
const HYPHEN_MINOR = new Set(['a', 'an', 'the', 'and', 'but', 'or', 'nor', 'for', 'to', 'of', 'as', 'at', 'by', 'vs', 'per', 'via']);
const PARTICLE = new Set(['turn on', 'turn off', 'fill in', 'sign in', 'sign up', 'sign out', 'log in', 'log out', 'set up', 'move up', 'move down', 'warm up', 'look around', 'back up', 'back off', 'start over', 'check in', 'switch off', 'switch on', 'pick up']);
function titleStyle(s) {
  const words = s.split(' ');
  return words.map((w, i) => {
    const core = w.replace(/^[("'“[]+|[)"'”\].,:;!?…]+$/g, '');
    // The unit of a length, in brackets after what is measured, and a name in which "to" is no preposition.
    if (w === '(in)') return w;
    if (/^how-to$/i.test(core)) return w.replace(core, 'How-To');
    if (!core || core.includes('⟨x⟩') || /[0-9]/.test(core) || /^[A-Z]{2,}s?$/.test(core) || /[a-z][A-Z]/.test(core) || /^(lb|kg|km|mi|cm|min|sec|s)$/.test(core) || !/^[A-Za-z]/.test(core)) return w;
    const lc = core.toLowerCase();
    const prev = i > 0 ? words[i - 1].toLowerCase().replace(/[^a-z-]/g, '') : '';
    const first = i === 0 || /[:(\[]$/.test(words[i - 1]) || /^[(\[]/.test(w);
    const last = i === words.length - 1 || /[):\]]$/.test(w) || /^\(/.test(words[i + 1] || '');
    const minor = MINOR.has(lc) && !first && !last && !PARTICLE.has(`${prev} ${lc}`);
    // Each part of a hyphenated word as a word of its own: Warm-Up and Check-In (a particle), Low-to-High (a preposition).
    const want = minor ? lc : core.split('-').map((p, k) => (!p ? p : k > 0 && HYPHEN_MINOR.has(p.toLowerCase()) ? p.toLowerCase() : p[0].toUpperCase() + p.slice(1))).join('-');
    return w.replace(core, want);
  }).join(' ');
}

// The paragraphs shown: each block of text a lifter sees without opening anything, by its words.
const blocks = P => P.page.evaluate(() => {
  const seen = el => { for (let e = el; e && e !== document.body; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || e.hidden) return false; if (e.tagName === 'DETAILS' && !e.open && !el.closest('summary')) return false; } return el.getClientRects().length > 0; };
  const out = [];
  // An open sheet is what is read; the page under it is dimmed.
  const m = document.getElementById('modal');
  const sel = m && !m.hidden ? '#modal p, #modal li, #modal .tpl-w' : '#view p, #view li, #view .hint, #obPage p, .acctbar span.small';
  for (const el of document.querySelectorAll(sel)) {
    if (!seen(el) || el.closest('#guide, .guide, [data-guide]')) continue;
    // A block inside another is read once, as the outer one.
    if (el.parentElement && el.parentElement.closest('#view p, #view li, #modal p, #modal li')) continue;
    const t = el.innerText.replace(/\s+/g, ' ').trim();
    const words = t.split(' ').filter(w => /[A-Za-z]/.test(w)).length;
    out.push({ t, words });
  }
  return out;
});

async function phone(seed) {
  const P = await open(FILE, { w: 390, h: 844, clock: '2026-11-25T10:00:00', realStarter: true });
  await P.page.evaluate(seed);
  await wait(200);
  return P;
}
const demo = () => { const L = window.__ironlog; L.state.settings.onboarded = true; L.makeDemo(); for (const x of L.state.sessions) delete x.demo; localStorage.setItem(L.KEY + '.tipWake', '1'); L.saveNow(); L.invalidate(); L.ui.tab = 'today'; L.render(); };

/** Opens every screen, sheet and page there is (tests/sheetstates.js) from the log the page holds, one after another, and calls `see(name)` on each. */
async function every(P, see) {
  const first = await P.page.evaluate(() => JSON.stringify(window.__ironlog.state));
  for (const [name, seed, taps] of require('./sheetstates').SCREENS) {
    await P.page.evaluate(async ([first, seed, taps]) => {
      const L = window.__ironlog, w = ms => new Promise(r => setTimeout(r, ms)), Run = Object.getPrototypeOf(async () => {}).constructor;
      L.state = L.normalize(JSON.parse(first)); L.state.draft = null; Object.assign(L.ui, { pages: [], modal: null, tab: 'today' }); L.invalidate();
      await new Run('L', seed + '\nL.render();')(L); await new Run('L', 'wait', taps)(L, w); await w(60);
    }, [first, seed, taps]);
    await see(name);
  }
}

(async () => {
  const all = [];
  const look = async (P, where) => { for (const b of await blocks(P)) all.push({ where, ...b }); };
  if (run(1) || run(2)) {
    // A new lifter: the first pages and the routine picker.
    const N = await phone(() => {});
    await wait(800);
    await look(N, 'first page');
    await N.page.click('[data-act="obAcctLater"]').catch(() => {}); await wait(300);
    await look(N, 'Set up');
    await N.page.click('[data-act="obSample"]').catch(() => {}); await wait(400);
    await look(N, 'Pick a Routine');
    // Who each ready-made routine is for ends the line under its name, on the sheet that asks when the lifter trains.
    const who = [];
    for (const k of await N.page.evaluate(() => window.__ironlog.TEMPLATES.map(t => t.key)).catch(() => [])) {
      who.push(await N.page.evaluate(k => { const L = window.__ironlog; L.openModal({ kind: 'whenTrain', k, on: [] }); const p = document.querySelector('#modal .sheet p'); return p ? p.innerText.trim().split(' · ').pop() : ''; }, k));
      await N.page.evaluate(() => window.__ironlog.ACT.mClose());
    }
    await N.page.evaluate(() => { const L = window.__ironlog; L.openModal({ kind: 'templates', from: 'welcome' }); }); await wait(150);
    const intro = await N.page.evaluate(() => { const p = document.querySelector('#modal .sheet > p'); return p ? p.innerText.trim() : ''; });
    if (run(2)) {
      const longWho = who.filter(t => !t || t.split(/\s+/).length > WORDS.who);
      ok(who.length > 0 && !longWho.length, `2. each routine says who it is for in ${WORDS.who} words at most`, longWho);
      ok(intro.split(/\s+/).length <= 8, '2. the picker\'s line above the routines is one short sentence', intro);
    }
    await N.page.click('[data-act="tplPick"]').catch(() => {}); await N.page.click('[data-act="whenAny"]').catch(() => {}); await wait(500);
    await N.page.evaluate(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); }); await wait(200);
    await look(N, 'first Today');
    await N.browser.close();
    // A lifter with a log: every tab, its sections open, and a workout.
    const P = await phone(demo);
    for (const tab of ['today', 'program', 'dash', 'history', 'settings']) {
      await P.page.evaluate(t => { const L = window.__ironlog; L.ui.tab = t; L.render(); document.querySelectorAll('#view details').forEach(d => { d.open = true; }); }, tab);
      await wait(300);
      await look(P, tab);
    }
    await P.page.evaluate(() => { const L = window.__ironlog; L.ui.tab = 'today'; L.render(); }); await wait(150);
    await P.page.click('.hero [data-act="startSession"]'); await wait(400);
    await look(P, 'workout');
    await P.page.click('[data-act="finish"]').catch(() => {}); await wait(300);
    await look(P, 'Finish');
    // Every screen, sheet and page there is, as tests/screens.js opens them.
    if (run(1)) await every(P, name => look(P, name));
    await P.browser.close();
    if (process.env.WORDING_LIST) for (const b of all.sort((a, b) => b.words - a.words)) console.log(String(b.words).padStart(3), b.where.padEnd(14), b.t.slice(0, 220));
    if (run(1)) {
      const long = all.filter(b => b.words > WORDS.block);
      ok(!long.length, `1. no paragraph a screen shows on its own runs past ${WORDS.block} words (${all.length} read)`, long.map(b => `${b.where}: ${b.words}: ${b.t.slice(0, 140)}`));
    }
  }
  if (run(1) || run(3) || run(4) || run(5)) {
    // The app's own words, read from its source as scripts/copy.js lists them: every message, tip and question.
    const list = JSON.parse(require('child_process').execFileSync(process.execPath, [require('path').join(__dirname, '..', 'scripts', 'copy.js')], { encoding: 'utf8', maxBuffer: 64 << 20 }));
    // The words only, not the code that picks between them (a template's ${...}: each counts as one word), nor the error
    // log's area names.
    const words = t => {
      // Innermost braces first, so a placeholder holding code with its own braces or templates is one word.
      let s = t;
      for (let i = 0; i < 12; i++) { const n = s.replace(/\{[^{}]*\}/g, ' x '); if (n === s) break; s = n; }
      return s.replace(/\$\s*x/g, ' x ');
    };
    if (run(1)) {
      // Every question's paragraphs, as the question sheet draws them (a blank line starts one): questions are many and
      // open from many states, so they are read from the source, each placeholder one word.
      const long = list.filter(e => /confirmBox|\bask\b/.test(e.kind)).flatMap(e => e.text.split('\n\n').map(p => ({ e, n: words(p).split(/\s+/).filter(w => /[A-Za-z]/.test(w)).length, p })))
        .filter(x => x.n > WORDS.block);
      ok(!long.length, `1. no question's paragraph runs past ${WORDS.block} words`, long.map(x => `${x.e.file}:${x.e.line}: ${x.n}: ${x.p.slice(0, 120)}`));
    }
    if (run(3)) {
      // A message is whatever the app says in the toast: a toast, a once-note, a sign-in's or a sync's news, and a named
      // constant the source hands to one of them (a sign-in refused, an update asked for).
      const fs = require('fs'), path = require('path'), APP = path.join(__dirname, '..', 'src', 'app');
      const src = fs.readdirSync(APP).filter(f => f.endsWith('.ts')).map(f => fs.readFileSync(path.join(APP, f), 'utf8')).join('\n');
      const named = new Set([...src.matchAll(/\b(?:toast|noteOnce|syncAndSay)\(\s*([A-Z][A-Z0-9_]+)\b|setCloud\(\s*'[a-z]+',\s*([A-Z][A-Z0-9_]+)\b/g)].map(m => m[1] || m[2]));
      // The account script's sentences are the account's messages, shown as they come (Settings, the account sheets).
      // Since 2.94 every message's words are in the registry (src/app/messages.ts), listed as kind message.
      const says = e => e.kind === 'message' || /toast|noteOnce|syncAndSay|setCloud/.test(e.kind) || (e.kind === 'text' && named.has(e.in)) || (e.file === 'scripts/cloud-supabase.js' && /[.!?]$/.test(e.text.trim()));
      const long = list.filter(e => says(e) && words(e.text).split(/\s+/).filter(w => /[A-Za-z]/.test(w)).length > WORDS.toast);
      ok(!long.length, `3. no message runs past ${WORDS.toast} words`, long.map(e => `${e.file}:${e.line}: ${e.text.slice(0, 140)}`));
    }
    if (run(4)) {
      // A logged error's own words (an Error handed to the error log) are the app's diagnostics for a report, listed
      // under Settings > More for the owner; every other text is the lifter's.
      const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
      const lines = {};
      const lineAt = e => (lines[e.file] = lines[e.file] || fs.readFileSync(path.join(ROOT, e.file), 'utf8').split('\n'))[e.line - 1] || '';
      const logged = e => /\blog\([^,]+,\s*new Error\(|throw new Error\(/.test(lineAt(e));
      const said = list.filter(e => !searched(e) && /\bsync|\bcloud\b/i.test(words(e.text)) && !/^(sync|cloud)[-.]/.test(e.text) && !logged(e));
      ok(!said.length, '4. nothing a lifter reads says "sync" or "cloud"', said.map(e => `${e.file}:${e.line}: ${e.text.slice(0, 120)}`));
    }
    if (run(5)) {
      // A message drawn with a marked name shows it bold, the marks gone.
      const P = await phone(demo);
      const m = await P.page.evaluate(() => { const L = window.__ironlog; L.toast('Hidden. **Install** stays in the menu.'); const t = document.getElementById('toast'); return { text: t.innerText, bold: [...t.querySelectorAll('b')].map(b => b.textContent) }; });
      ok(m.bold.join() === 'Install' && !/\*/.test(m.text), '5. a message that marks a name draws it bold, the marks gone', m);
      // No mark drawn as stars: every tab with its sections open, a question and a tip opened, read in their text and
      // in every attribute a lifter or a screen reader meets (a tip's own data-tip holds its marks until it is drawn).
      const stars = [];
      const scan = where => P.page.evaluate(where => {
        const out = [];
        if (/\*\*/.test(document.body.innerText)) out.push(where + ': text ' + (document.body.innerText.match(/.{0,40}\*\*.{0,40}/) || [''])[0]);
        for (const el of document.querySelectorAll('*')) for (const a of el.attributes) if (a.name !== 'data-tip' && /\*\*/.test(a.value)) out.push(`${where}: ${el.tagName.toLowerCase()} ${a.name}="${a.value.slice(0, 60)}"`);
        return out;
      }, where);
      for (const tab of ['today', 'program', 'dash', 'history', 'settings']) {
        await P.page.evaluate(t => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.ui.tab = t; L.render(); document.querySelectorAll('#view details').forEach(d => { d.open = true; }); }, tab);
        await wait(250);
        stars.push(...(await scan(tab)));
      }
      await P.page.evaluate(() => { const L = window.__ironlog; L.ui.tab = 'settings'; L.render(); L.ACT.resetAll(); }); await wait(250);
      stars.push(...(await scan('Erase Everything?')));
      const q = await P.page.evaluate(() => { const m = document.querySelector('#modal .sheet'); return m ? m.querySelectorAll('p').length : 0; });
      ok(q >= 2, '5. a question with a blank line in it is drawn in paragraphs (Erase Everything?)', q);
      await P.page.evaluate(() => { const L = window.__ironlog; L.ACT.mClose(); L.ui.tab = 'settings'; L.render(); L.ACT.setOpen({ dataset: { g: 'workout' } }); }); await wait(200);
      // Tapped as a lifter taps it.
      const has = await P.page.evaluate(() => { const b = [...document.querySelectorAll('.tipi[data-tip*="**"]')].find(e => e.getClientRects().length); if (!b) return false; b.setAttribute('data-wtip', '1'); b.scrollIntoView({ block: 'center' }); return true; });
      if (has) { await wait(200); await P.page.click('[data-wtip]'); await wait(300); }
      const tipped = has ? await P.page.evaluate(() => { const t = document.getElementById('tip'); return t && !t.hidden ? { text: t.innerText, bold: t.querySelectorAll('b').length } : null; }) : null;
      ok(tipped && tipped.bold > 0 && !/\*/.test(tipped.text), '5. a tip that marks a name draws it bold, the marks gone', tipped);
      ok(!stars.length, '5. no mark is drawn as stars, in any text or attribute', stars);
      await P.browser.close();
    }
    if (run(5)) {
      // The names of the app's screens and buttons, marked wherever the app's words name them in a message, a question,
      // a tip or a help line (W-2). Read from the source; a name that opens its text is a label or a title, not a mention,
      // and so is a text of three words or fewer, or a short title ending in a question mark.
      // The names: the tabs and the one-word buttons, then every row, switch, choice, button and sheet the source itself
      // names in two words or more, so a name changed in the app is looked for under its new words.
      const ROWS = /^text \((navRow|row|op|setRow|setSwitch|setChoice|setMenu|setBox|switchRow|button|rowHead|sheet|title|group)\)$/, TITLED = /^[A-Z][\w'-]*(?: (?:a|an|the|and|as|by|for|from|in|of|on|or|to|up|with|[A-Z][\w'-]*))+$/;
      const NAMES = [...new Set(['Plan', 'Stats', 'History', 'Settings', 'Undo', 'Discard', 'Resume', 'Guide', 'Apply', 'Complete Workout', 'Skip Remaining', 'Take a Break', 'Your Gym', 'Your Data', 'Weekly Set Targets', 'Default Targets', 'Rewards', 'Records', 'Muscle Map', 'Short on Time', ...list.filter(e => ROWS.test(e.kind) && TITLED.test(e.text.trim())).map(e => e.text.trim())])];
const source = list.map(e => e.text).join('\n');
      ok(NAMES.length > 130 && NAMES.every(n => source.includes(n)), '5. the names looked for are the app\'s own', NAMES.filter(n => !source.includes(n)));
      const KINDS = /^message$|toast|confirmBox|\bask\b|tip|help|howText|noteOnce|syncAndSay|setCloud|text \((msg|why)\)/;
      const bare = t => t.replace(/\*\*[^*]+\*\*/g, m => ' '.repeat(m.length)).replace(/<b>.*?<\/b>/g, m => ' '.repeat(m.length));
      const plain = [];
      for (const e of list) {
        if (!KINDS.test(e.kind)) continue;
        const n = words(e.text).split(/\s+/).filter(w => /[A-Za-z]/.test(w)).length;
        if (n <= 3 || (n <= 6 && /\?$/.test(e.text.trim()))) continue;
        for (const name of NAMES) {
          const re = new RegExp(`(?<![A-Za-z*])${name.replace(/ /g, '\\s+')}(?![A-Za-z])`, 'g');
          for (const m of bare(e.text).matchAll(re)) if (m.index > 0) plain.push(`${e.file}:${e.line}: ${name}`);
        }
      }
      ok(!plain.length, '5. every screen or button name in a message, question, tip or help line is marked bold', [...new Set(plain)]);
    }
  }
  if (run(6)) {
    const RX = /\bRIR\b|in reserve|\bRPE\b/i;
    const hits = [];
    // Everything drawn in the open sheet, else the page: text shown or folded (a help line behind ?, a closed fold),
    // and each element's tip, label, placeholder and title. What turns reps in reserve on is left out.
    const said = async (P, where) => {
      const found = await P.page.evaluate(rx => {
        const re = new RegExp(rx, 'i'), out = [];
        // The setting itself, the line of Settings that leads to it, and its switch in the workout's menu.
        const turnsOn = el => !!el.closest('#set-rirMode, #rirTip, [data-act="rirSwitch"]') || !!(el.closest('.swr, .nav, label') || el).querySelector('[data-act="wkRir"]') || el.textContent.trim() === 'Rest timer, sets, reps in reserve';
        const m = document.getElementById('modal');
        const root = m && !m.hidden && m.childElementCount ? m : document.getElementById('view');
        const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let n = w.nextNode(); n; n = w.nextNode()) if (re.test(n.textContent) && !turnsOn(n.parentElement)) out.push(n.parentElement.closest('p,li,label,h3,h4,div,span,button,td,option') .textContent.replace(/\s+/g, ' ').trim().slice(0, 170));
        for (const el of root.querySelectorAll('[data-tip],[aria-label],[placeholder],[title]'))
          for (const a of ['data-tip', 'aria-label', 'placeholder', 'title']) { const v = el.getAttribute(a); if (v && re.test(v) && !turnsOn(el)) out.push(`[${a}] ${v.slice(0, 170)}`); }
        // A note the app wrote into the workout (a lighter day's or a deload's).
        const d = window.__ironlog.state.draft;
        if (d && d.notes && re.test(d.notes)) out.push(`[the workout's note] ${d.notes}`);
        return [...new Set(out)];
      }, RX.source);
      for (const f of found) hits.push(`${where}: ${f}`);
    };
    const ev = (P, f, a) => P.page.evaluate(f, a);
    const tabs = async (P, tag) => {
      for (const tab of ['today', 'program', 'dash', 'history', 'settings']) {
        await ev(P, t => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.ui.tab = t; L.render(); document.querySelectorAll('#view details').forEach(d => { d.open = true; }); }, tab);
        await wait(250);
        await said(P, `${tag} ${tab}`);
      }
    };
    const workout = async (P, tag, ds) => {
      await ev(P, ds => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.state.draft = null; L.ui.tab = 'today'; L.render(); L.ACT.startSession({ dataset: { day: '0', ...ds } }); }, ds);
      await wait(400);
      await said(P, `${tag} workout`);
    };
    // A new install, as shipped: the first pages, the routine picker and the first Today.
    const N = await phone(() => {});
    await wait(800);
    ok(await ev(N, () => window.__ironlog.state.settings.rirMode) === 'off', '6. a new install starts with reps in reserve off');
    await said(N, 'first page');
    await N.page.click('[data-act="obAcctLater"]').catch(() => {}); await wait(300);
    await said(N, 'Set up');
    await N.page.click('[data-act="obSample"]').catch(() => {}); await wait(400);
    await said(N, 'Pick a Routine');
    await N.page.click('[data-act="tplPick"]').catch(() => {}); await N.page.click('[data-act="whenAny"]').catch(() => {}); await wait(500);
    await tabs(N, 'new install');
    await N.browser.close();
    // A lifter with a log who keeps it off: every tab, screen and sheet, a workout, a low check-in and its recap.
    const P = await phone(demo);
    await ev(P, () => { const L = window.__ironlog; L.state.settings.rirMode = 'off'; L.saveNow(); L.invalidate(); L.render(); });
    await tabs(P, 'with a log');
    // Every screen there is, but the Guide and the calibration set's own, which only a lifter who rates sets is offered.
    await every(P, async name => { if (!/calibration set|effort rating|^the Guide/.test(name)) await said(P, name); });
    await workout(P, 'a', {});
    await ev(P, () => { const L = window.__ironlog; L.state.draft.chk = { sleep: 1 }; L.render(); }); await wait(200);
    await said(P, 'a low check-in');
    await ev(P, () => { const L = window.__ironlog; L.state.draft.ex.forEach(b => b.sets.forEach(s => { if (s.w === '' || s.w == null) s.w = 50; s.r = 8; s.done = true; })); L.saveNow(); L.render(); }); await wait(200);
    await P.page.click('#view .fin-row [data-act="finish"]').catch(() => {}); await wait(500);
    await said(P, 'Finish');
    // The days whose lines speak of effort.
    await workout(P, 'a lighter day', { light: '1' });
    await ev(P, () => { const L = window.__ironlog; L.state.draft = null; L.state.breaks = L.withSpan(L.state.breaks || [], { k: 'deload', from: L.weekStart(L.today()), to: L.addDays(L.weekStart(L.today()), 6) }); L.saveNow(); L.invalidate(); L.render(); });
    await tabs(P, 'a deload week');
    await workout(P, 'a deload', {});
    await ev(P, () => { const L = window.__ironlog; L.state.draft = null; L.state.deloadWeek = null; delete L.state.breaks; L.state.injuries = [{ id: 'inj1', m: 'chest', note: '', date: L.today() }]; L.saveNow(); L.invalidate(); L.render(); });
    await tabs(P, 'an injury');
    await workout(P, 'an injury', {});
    await ev(P, () => { const L = window.__ironlog; L.state.draft = null; L.state.injuries = []; const back = 50 * 86400000; for (const s of L.state.sessions) s.date = new Date(Date.parse(s.date + 'T12:00:00') - back).toISOString().slice(0, 10); L.state = L.normalize(L.state); L.saveNow(); L.invalidate(); L.render(); });
    await tabs(P, 'back after a break');
    await workout(P, 'back after a break', {});
    await P.browser.close();
    // Each on its own line, since the failure's own line is cut short.
    for (const h of hits) console.log('     ', h);
    ok(!hits.length, '6. with reps in reserve off, nothing a lifter reads names it, outside what turns it on and the Guide', hits);
  }
  if (run(7)) {
    const { DEMO, START } = require('./sheetstates');
    // Each name as the test reads it: drawn names in the page or the open sheet, data masked as ⟨x⟩.
    const NAMES_DRAWN = () => {
      const L = window.__ironlog, st = L.state;
      const lift = [...new Set([...L.libExercises().map(e => e.name), ...st.exercises.map(e => e.name), ...st.exercises.flatMap(e => Object.values(e.machines || {})), ...st.routines.map(r => r.name), ...L.TEMPLATES.map(t => t.name), ...L.TEMPLATES.map(t => `${t.name}, trained`)].filter(x => typeof x === 'string' && x.length > 1))].sort((a, b) => b.length - a.length);
      const days = new Set(st.routines.flatMap(r => r.days.map(d => d.name)));
      const mask = t => { let o = t; for (const d of lift) o = o.split(d).join('⟨x⟩'); return o; };
      const m = document.getElementById('modal');
      const root = m && !m.hidden && m.childElementCount ? m : document.getElementById('view');
      const out = [];
      const clean = t => t.replace(/\s+/g, ' ').replace(/[›⌄▾▴]/g, '').replace(/^[+⠿]\s*/, '').trim();
      const push = (kind, el, text) => {
        const t = clean(text == null ? el.textContent : text);
        // Not a name: a sentence, a figure (a count or a load leading the words), the lifter's day.
        if (t.length < 2 || !/[A-Za-z]/.test(t) || days.has(t) || /[?.]$/.test(t) || /^[0-9]/.test(t)) return;
        // In bold, a number, an address or an email is data the line points to, not a name.
        if (kind.startsWith('bold') && /[0-9@/]/.test(t)) return;
        out.push([kind, mask(t)]);
      };
      // What a bold name says without the i of its tip, and a label's own words: its text and inline marks, never a field, a tip's i or a control inside it.
      const bold = el => { const c = el.cloneNode(true); c.querySelectorAll('.tipi').forEach(x => x.remove()); return c.textContent; };
      // Where a lifter stands, said in a line of its own, is no name: a notice's, the streak's, a lift's in the recap, the Coach's.
      const says = el => !!el.closest('.msg .t, .rwd, .rc, .rcd, [data-mkey="coach"] .sec-s, #dashSummary > b, #muscleChange > b') || ['Best since your break', 'Tap a muscle'].includes(el.textContent.trim());
      const own = el => el.querySelector(':scope > b, :scope > .a > b') ? bold(el.querySelector(':scope > b, :scope > .a > b')) : [...el.childNodes].filter(n => n.nodeType === 3 || (n.nodeType === 1 && /^(B|STRONG|SPAN|EM)$/.test(n.tagName) && !n.matches('.tipi,.muted,.small,.sec-s'))).map(n => n.textContent).join('');
      for (const el of root.querySelectorAll('.sec-t,.subsec-t,h1,h2,.ph .kick,.eyebrow,.sheet-h h3,h3,h4')) push('heading', el, own(el));
      for (const el of root.querySelectorAll('button')) {
        if (el.closest('.sg,.rirstrip,.wkbar,.cal,.wk7,.days7') || el.classList.contains('tipi')) continue;
        // A button whose words are its label: plain text and marks, not a card holding data in parts.
        if ([...el.children].some(c => !/^(B|STRONG|SVG|I)$/.test(c.tagName) && !c.matches('.chev,[aria-hidden="true"]'))) continue;
        push(el.classList.contains('chip') ? 'chip' : 'button', el);
      }
      for (const el of root.querySelectorAll('.tag')) if (!says(el)) push('tag', el);
      // A setting's label above its chips: the words with a tip under them, or the line just above the chips.
      for (const el of root.querySelectorAll('.hastip')) if (!/\d/.test(el.textContent)) push('label', el);
      for (const el of root.querySelectorAll('.chips, .ob-units, .seg')) { const p = el.previousElementSibling; if (p && !says({ closest: x => p.closest(x), textContent: own(p) }) && ((p.tagName === 'P' && p.classList.contains('muted')) || p.tagName === 'SPAN') && !/\d/.test(p.textContent)) push('label', p, own(p)); }
      for (const el of root.querySelectorAll('label.field > span:first-child, span[id^="lt-"]')) push('label', el, own(el));
      // A field's label written straight into it, and a label that is a button (a file to choose).
      for (const el of root.querySelectorAll('label.field, label.btn')) if (!el.querySelector(':scope > span:first-child, span[id^="lt-"]')) push('label', el, own(el));
      for (const el of root.querySelectorAll('label.check-inline')) if (!el.querySelector('span[id^="lt-"]')) push('label', el, own(el));
      // Bold is a name or a heading run into its paragraph; emphasis is strong, and what a lifter would type is kbd.
      for (const el of root.querySelectorAll('b')) if (!el.closest('button,h3,h4,.sec-t,label') && !says(el)) push('bold', el, bold(el));
      for (const el of root.querySelectorAll('[data-tip]')) for (const mm of el.getAttribute('data-tip').matchAll(/\*\*([^*]+)\*\*/g)) push('bold in a tip', null, mm[1]);
      if (root.id === 'view') for (const el of document.querySelectorAll('#tabs button')) push('tab', el);
      // A number and its unit drawn with a plain space between them, which a line can break at (keepUnits, view.ts).
      for (const g of root.innerText.match(/\S*\d (lb|kg|km|mi|cm|min|sec)\b/g) || []) out.push(['unit gap', g]);
      return out;
    };
    const got = new Map();
    const take = (where, list) => { for (const [k, t] of list) { const key = `${k}: ${t}`; if (!got.has(key)) got.set(key, where); } };
    const helpOpen = () => document.querySelectorAll('#view [id^="help-"][hidden]').forEach(h => { h.hidden = false; });
    // Every screen, sheet and page, in the states a lifter meets it in.
    const B = await (require('./h').engine).launch();
    const E = await open(FILE, { browser: B, clock: '2026-10-11T12:00:00' });
    await every(E, async name => take(name, await E.page.evaluate(NAMES_DRAWN)));
    await E.ctx.close();
    // Every tab, its folds and help open; a workout, its sheets, a lighter day, Finish; a first run.
    const P = await open(FILE, { browser: B, clock: '2026-10-11T12:00:00' });
    await P.page.evaluate(DEMO => { const L = window.__ironlog; new Function('L', DEMO)(L); L.render(); }, DEMO);
    for (const tab of ['today', 'program', 'dash', 'history', 'settings']) {
      await P.page.evaluate(t => { const L = window.__ironlog; L.ui.tab = t; L.render(); document.querySelectorAll('#view details').forEach(d => { d.open = true; }); }, tab);
      await wait(250);
      await P.page.evaluate(helpOpen);
      take(tab, await P.page.evaluate(NAMES_DRAWN));
    }
    await P.page.evaluate(START => { const L = window.__ironlog; new Function('L', START)(L); L.render(); }, START);
    await wait(350);
    await P.page.evaluate(helpOpen);
    take('a workout', await P.page.evaluate(NAMES_DRAWN));
    await P.page.evaluate(() => { const L = window.__ironlog; L.state.draft.ex.forEach(b => b.sets.forEach(x => { if (x.w === '' || x.w == null) x.w = 50; x.r = 8; x.done = true; })); L.saveNow(); L.render(); });
    await P.page.click('#view .fin-row [data-act="finish"]').catch(() => {}); await wait(450);
    take('Finish', await P.page.evaluate(NAMES_DRAWN));
    // The Guide, every topic open.
    await P.page.evaluate(() => { const L = window.__ironlog; if (L.ui.modal) L.ACT.mClose(); L.openModal({ kind: 'guide', open: '' }); });
    await wait(250);
    await P.page.evaluate(() => document.querySelectorAll('#modal details').forEach(x => { x.open = true; }));
    await wait(150);
    take('the Guide', await P.page.evaluate(NAMES_DRAWN));
    await P.ctx.close();
    const N = await open(FILE, { browser: B, realStarter: true, clock: '2026-10-11T12:00:00' });
    await wait(500); take('the first page', await N.page.evaluate(NAMES_DRAWN));
    await N.page.click('[data-act="obAcctLater"]').catch(() => {}); await wait(250); take('Set up', await N.page.evaluate(NAMES_DRAWN));
    await N.page.click('[data-act="obSample"]').catch(() => {}); await wait(350); take('Pick a Routine', await N.page.evaluate(NAMES_DRAWN));
    // The library's lifts are names too: read here, since the walk keeps them apart as the lifter's data.
    for (const nm of await N.page.evaluate(() => window.__ironlog.libExercises().map(e => e.name))) { const key = `a library lift: ${nm}`; if (!got.has(key)) got.set(key, 'the library'); }
    await N.ctx.close();
    await B.close();
    // The names in bold in the app's messages, questions and tips, read from its source: a placeholder is data.
    const list = JSON.parse(require('child_process').execFileSync(process.execPath, [require('path').join(__dirname, '..', 'scripts', 'copy.js')], { encoding: 'utf8', maxBuffer: 64 << 20 }));
    for (const e of list) for (const mm of e.text.matchAll(/\*\*([^*]+)\*\*/g)) if (!/\$\{/.test(mm[1]) && !/[0-9@/]/.test(mm[1])) { const key = `bold in a message: ${mm[1]}`; if (!got.has(key)) got.set(key, `${e.file}:${e.line}`); }
    /* Names in states the walk does not reach, read from the source: the words written inside a heading, a button, a
       summary, a field's or a button's label, a tag and an eyebrow, and a sheet's title, a choice between written words
       read as each of them and anything else as data. Text that is a sentence, or led by data, is not a name. */
    const fs = require('fs'), dirApp = require('path').join(__dirname, '..', 'src', 'app');
    const OPEN = /<(h[1-4]|button|summary|label)\b([^>]*)>|<(span|p|div|small)\b([^>]*class="[^"]*\b(tag|eyebrow|kick|hastip)\b[^"]*"[^>]*)>/g;
    for (const f of fs.readdirSync(dirApp).filter(f => f.endsWith('.ts'))) {
      const t = fs.readFileSync(require('path').join(dirApp, f), 'utf8');
      const at = i => `${f}:${t.slice(0, i).split('\n').length}`;
      const name = (s, where) => { s = s.replace(/\s+/g, ' ').replace(/[›⌄▾▴✕×+…↑↓]/g, '').trim();
        if (s && /[A-Za-z]/.test(s) && s.split(' ').length > 1 && !/[?.]$/.test(s) && !/\. /.test(s) && /^[A-Z]/.test(s)) { const key = `written: ${s}`; if (!got.has(key)) got.set(key, where); } };
      for (const m of t.matchAll(OPEN)) {
        const tag = m[1] || m[3]; const attrs = m[2] || m[4] || '';
        if (tag === 'label' && !/class="[^"]*\b(field|btn|check-inline)\b/.test(attrs)) continue;
        let i = m.index + m[0].length, body = '', depth = 0;
        for (; i < t.length && i < m.index + m[0].length + 600; i++) {
          if (t.startsWith('${', i)) { depth++; body += t[i]; continue; }
          if (depth && t[i] === '}') { depth--; body += t[i]; continue; }
          if (!depth && (t[i] === '<' || t[i] === '`')) break;
          body += t[i];
        }
        let texts = [''];
        for (const p of body.split(/(\$\{(?:[^{}]|\{[^{}]*\})*\})/)) {
          if (!p.startsWith('${')) { texts = texts.map(x => x + p); continue; }
          const strs = [...p.matchAll(/'([^'$]*)'/g)].map(q => q[1]);
          const choice = strs.length && /^\$\{[^'`]*\?\s*'[^']*'\s*:\s*('[^']*'|[^'`]*\?\s*'[^']*'\s*:\s*'[^']*')\s*\}$/.test(p);
          texts = choice ? texts.flatMap(x => strs.map(s => x + s)) : texts.map(x => x + ' ⟨x⟩ ');
        }
        for (const s of texts) name(s, at(m.index));
      }
      // A group's label written as the line just above its chips.
      for (const m of t.matchAll(/<p class="[^"]*\bmuted\b[^"]*">([^<$]+)<\/p>\s*<div class="(?:chips|ob-units|seg)\b/g)) name(m[1], at(m.index));
      // A notice's title is a line that says something, not a name.
      if (f !== 'notices.ts') for (const m of t.matchAll(/\btitle: ([^,\n]*)/g)) for (const q of m[1].matchAll(/'([^'$]+)'/g)) name(q[1], at(m.index));
      // Every sheet that asks before an action (confirmBox, ask): its title and its buttons, read by the TypeScript parser.
      const ts = require('typescript');
      const sf = ts.createSourceFile(f, t, ts.ScriptTarget.Latest, true);
      const said = n => !n ? [] : ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) ? [n.text]
        : ts.isTemplateExpression(n) ? [n.head.text + n.templateSpans.map(x => ' ⟨x⟩ ' + x.literal.text).join('')]
        : ts.isConditionalExpression(n) ? [...said(n.whenTrue), ...said(n.whenFalse)] : ts.isParenthesizedExpression(n) ? said(n.expression)
        : ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.BarBarToken ? [...said(n.left), ...said(n.right)] : [];
      const visit = node => {
        if (ts.isCallExpression(node) && /(^|\.)(confirmBox|ask)$/.test(node.expression.getText(sf))) {
          const isAsk = /ask$/.test(node.expression.getText(sf)); const where = at(node.getStart(sf));
          const alt = isAsk ? node.arguments[3] : node.arguments[5];
          const alts = alt && ts.isObjectLiteralExpression(alt) ? alt.properties.filter(p => p.name && p.name.getText(sf) === 'label').flatMap(p => said(p.initializer)) : said(alt);
          for (const x of [...said(node.arguments[0]), ...said(node.arguments[2]), ...alts]) name(x.replace(/\*\*/g, ''), where);
        }
        ts.forEachChild(node, visit);
      };
      visit(sf);
    }
    const gaps = [...got].filter(([key]) => key.startsWith('unit gap: ')).map(([key, where]) => `${key.slice(10)} (${where})`);
    ok(!gaps.length, '7. no number is drawn apart from its unit by a space a line can break at, on any screen or sheet read here', gaps.slice(0, 20));
    for (const [key] of [...got]) if (key.startsWith('unit gap: ')) got.delete(key);
    const bad = [...got].filter(([key]) => { const t = key.slice(key.indexOf(': ') + 2); return titleStyle(t) !== t; }).map(([key, where]) => { const t = key.slice(key.indexOf(': ') + 2); return `${key} (${where}): ${titleStyle(t)}`; });
    for (const b of bad) console.log('     ', b);
    ok(!bad.length, `7. every name is in Apple's title style: tabs, titles, buttons, chips, tags, setting labels and bold names (${got.size} read)`, bad.length);
  }
  if (run(8)) {
    const list = JSON.parse(require('child_process').execFileSync(process.execPath, [require('path').join(__dirname, '..', 'scripts', 'copy.js')], { encoding: 'utf8', maxBuffer: 64 << 20 }));
    // Workout and training apps a lifter may know by name; a file of one is read by import without naming it.
    const APPS = /\b(Strong|Hevy|StrengthLog|Strength Log|Fitbod|JEFIT|Jefit|Liftosaur|Boostcamp|Alpha Progression|RP Hypertrophy|Juggernaut|MyFitnessPal|Strava|Gravitus|FitNotes|StrongLifts|Stronglifts|Setgraph|RepCount)\b/;
    const named = list.filter(e => APPS.test(e.text)).map(e => `${e.file}:${e.line}: ${e.text.match(APPS)[0]}: ${e.text.slice(0, 120)}`);
    ok(!named.length, `8. no other workout app is named in anything a lifter reads (${list.length} texts read)`, named);
  }
  if (run(9)) {
    const P = await phone(demo);
    const ev = (f, a) => P.page.evaluate(f, a);
    // Stats: no row of buttons whose names are its sections' titles.
    const st = await ev(() => { const L = window.__ironlog; L.ui.tab = 'dash'; L.render(); const titles = new Set([...document.querySelectorAll('#view details.sec > summary .sec-t')].map(e => e.textContent.trim())); return { titles: titles.size, repeated: [...document.querySelectorAll('#view button')].filter(b => titles.has(b.textContent.trim())).map(b => b.textContent.trim()) }; });
    ok(st.titles > 3 && !st.repeated.length, '9. Stats has no row of buttons repeating its sections\' names', st);
    // Plan, a 4-day cycle of training days: its length said once on the whole page.
    const pl = await ev(() => { const L = window.__ironlog; const R = L.state.routines.find(r => r.id === L.state.activeRoutineId); L.act(() => { R.name = 'Mine'; R.schedule = 'cycle'; R.days = R.days.filter(d => !d.rest).slice(0, 4); while (R.days.length < 4) R.days.push({ ...R.days[0], id: 'x' + R.days.length }); }); L.ui.tab = 'program'; L.render(); return document.getElementById('view').innerText.replace(/\s+/g, ' '); });
    ok((pl.match(/\b4[- ]days?\b/gi) || []).length === 1, "9. Plan says a 4-day cycle's length once", pl.slice(0, 500));
    // Take a Break's Deload: what its share is of.
    const dl = await ev(async () => { window.__ironlog.ACT.brkOpen({ dataset: {} }); await new Promise(r => setTimeout(r, 300)); const k = document.querySelector('#modal .sheet'); return k ? k.textContent.replace(/\s+/g, ' ').trim() : null; });
    ok(!!dl && /about \d+% less weight/.test(dl), "9. Take a Break's Deload says what its share is of", dl);
    await P.browser.close();
  }
  if (run(10)) {
    const list = JSON.parse(require('child_process').execFileSync(process.execPath, [require('path').join(__dirname, '..', 'scripts', 'copy.js')], { encoding: 'utf8', maxBuffer: 64 << 20 }));
    // Terms a lifter agrees to, kept whole: the privacy notes (noteLine) and the safety text (SAFETY_TXT).
    const terms = e => /\(noteLine\)/.test(e.kind) || /^\$\{APP_NAME\} works out suggested loads/.test(e.text);
    const count = t => t.replace(/\$\{[^{}]*(\{[^{}]*\}[^{}]*)*\}/g, 'x').split(/\s+/).filter(w => /[A-Za-z0-9]/.test(w)).length;
    const long = list
      .filter(e => !/guide\.ts$/.test(e.file) && e.kind !== 'screen' && !/^\s*</.test(e.text) && !terms(e))
      .map(e => ({ e, n: count(e.text) }))
      .filter(x => x.n > WORDS.help);
    ok(!long.length, `10. no help text outside the Guide and the terms runs past ${WORDS.help} words (${list.length} read)`, long.map(x => `${x.e.file}:${x.e.line}: ${x.n}: ${x.e.text.slice(0, 100)}`));
  }
  if (run(11)) {
    // 11. The glossary's rules over every text a lifter reads (2.92; items 9, 96 and 110; docs/GLOSSARY.md), read from the
    // source as scripts/copy.js lists it, the Guide included. Each is a count of the breaks there are today that may only
    // fall: a release that rewrites text lowers its ceiling here (scripts/testtrust.js reads a lowered ceiling as a
    // tightened check, needing no reason), and one that adds a break fails. A placeholder (${...}) is read as one word,
    // never as text: what it stands for is the lifter's or a number.
    const list = JSON.parse(require('child_process').execFileSync(process.execPath, [require('path').join(__dirname, '..', 'scripts', 'copy.js')], { encoding: 'utf8', maxBuffer: 64 << 20 }));
    const bare = t => t.replace(/\$\{(?:[^{}]|\{[^{}]*\})*\}/g, 'x');
    const hits = re => list.flatMap(e => (bare(e.text).match(re) || []).map(m => `${e.file}:${e.line}: ${m}`));
    // No bracketed aside (V, 2026-12-19 and 2026-12-20): "(Optional)", "(5 to 10, in halves)", "(kept for next time)".
    const asides = hits(/\([^()]*[A-Za-z]{2}[^()]*\)/g);
    console.log(`note 11. bracketed asides ${asides.length}`);
    ok(asides.length <= 47, '11. bracketed asides in what a lifter reads: no more than in 2.92, and falling', [asides.length, ...asides.slice(0, 20)]);
    // Never "as shown" or any shorthand for which numbers are recorded (V, 2026-12-14): say them.
    const asShown = hits(/\bas shown\b/gi);
    ok(asShown.length <= 0, '11. "as shown" in what a lifter reads: no more than in 2.92, and falling', [asShown.length, ...asShown]);
    // US spelling (V, 2026-12-20: "license").
    const brit = hits(/\b(grey(?:s|ed|ing)?|colour(?:s|ed|ing|ful)?|favour\w*|behaviour\w*|organis(?:e|ed|es|ing|ation)|recognis(?:e|ed|es|ing)|realis(?:e|ed|es|ing)|centre\w*|metres?|litres?|programmes?|analys(?:e|ed|es|ing)|optimis(?:e|ed|es|ing|ation)|minimis\w*|maximis\w*|prioritis\w*|customis\w*|summaris\w*|labelled|labelling|cancelled|cancelling|travelled|modelled|honour\w*|neighbour\w*|licence|defence|practise[sd]?|catalogue|whilst|amongst)\b/gi);
    console.log(`note 11. British spellings ${brit.length}`);
    ok(brit.length <= 4, '11. British spellings in what a lifter reads: no more than in 2.92, and falling', [brit.length, ...brit]);
    // One word for one thing: "workout" on screen, never "session" (docs/GLOSSARY.md).
    const session = hits(/\bsessions?\b/gi);
    console.log(`note 11. "session" ${session.length}`);
    ok(session.length <= 0, '11. "session" where the glossary says "workout": no more than in 2.92, and falling', [session.length, ...session.slice(0, 20)]);
    // No em dash and no exclamation mark anywhere a lifter reads (Copy, CLAUDE.md): none today, and none may come.
    const loud = hits(/—|!(?=\s|$)/g);
    ok(!loud.length, '11. no em dash and no exclamation mark in anything a lifter reads', loud);
    // No sentence runs into the next: a full stop after a word is followed by a space (3.0; "a rule of thumb.3 lb", in the
    // Guide, where a line put in had split a number). A web address and a file's name keep their dots.
    const plain = t => { let o = '', d = 0; for (let i = 0; i < t.length; i++) { if (t.startsWith('${', i)) { d++; i++; o += d === 1 ? '…' : ''; } else if (d && t[i] === '{') d++; else if (d && t[i] === '}') d--; else if (!d) o += t[i]; } return o.replace(/<[^>]*>/g, ' '); };
    const ran = list.flatMap(e => { const t = plain(e.text); return [...t.matchAll(/\b(?!three|ironapp|github|claude|supabase)[a-z]{3,}\.(?!(?:csv|json|xlsx|txt|org|com|io)\b)[A-Za-z0-9]/g)].map(m => `${e.file}:${e.line}: ${t.slice(Math.max(0, m.index - 30), m.index + 30)}`); });
    ok(!ran.length, '11. no sentence runs into the next', ran);
    // No date with its weekday is written by the browser's own rule, which puts a comma after the day (V, item 169): fmtDayDate
    // and fmtDateLong write them (NEW-581).
    const { readdirSync, readFileSync } = require('fs'), dir = require('path').join(__dirname, '..', 'src', 'app');
    const comma = readdirSync(dir).filter(f => f.endsWith('.ts')).flatMap(f => [...readFileSync(require('path').join(dir, f), 'utf8').matchAll(/\{[^{}]*\bweekday:[^{}]*\bmonth:[^{}]*\}[^;]*;/g)].filter(m => !/\.replace\(',', ''\)/.test(m[0])).map(m => `${f}: ${m[0].slice(0, 90)}`));
    ok(!comma.length, '11. no date is written with a comma after its weekday', comma);
    // The serial comma in any list of three (docs/RULES.md, Copy): "a, b, and c". The phrases left out are no list of three.
    const NO_LIST = /build, your device|workouts, one machine|streak, your last deload|means, bodyweight or|call, including grip|service, sends the|owner, can see|assword, 8 or more|cells, sets or|lift, another grip|a plate or a|stop, note that|training, relaxed or/;
    const three = list.flatMap(e => [...e.text.replace(/\s+/g, ' ').matchAll(/[\w'’%-]+, (?!(?:then|so|with|for|like|not|to|after|before|in|on|as|at|by|from|which|when|where|or|and|if|its|it|no|never|sign|copy|close|scroll|press|readable|going|without|such|both|up|the most|safety|that|the other|the new one|give|one good|one heavy|under|day|marked|even|unless|until|per|but|too|kept|counted|once|still|two|more|less|over|your log|end|open|change|use|type)\b)(?:[\w'’%-]+ ){0,3}[\w'’%-]+ (?:and|or) [\w'’-]+/gi)].map(m => m[0]).filter(t => !NO_LIST.test(t)).map(t => `${e.file}:${e.line}: ${t}`));
    ok(!three.length, '11. a list of three has its last comma: "a, b, and c"', three);
    // "Weekly sets" is the word on screen; a "hard set" is said only by the Guide, which defines it, and by a rating
    // (docs/GLOSSARY.md; NEW-371).
    const hard = list.filter(e => /\bhard sets?\b/i.test(e.text) && !/guide\.ts$/.test(e.file) && !searched(e)).map(e => `${e.file}:${e.line}: ${e.text.slice(0, 90)}`);
    ok(!hard.length, '11. "weekly sets" on screen, never "hard sets"', hard);
    // 2.93 (V, 2026-12-20: rules a script can hold, not a chat): lb and kg only, never "lbs" or "kgs"; and none of the
    // words that make text read as written by an AI or an advert. None today, and none may come. (A neck harness and a
    // phone's unlock are things, not slogans, so neither word is on the list.)
    const units = list.filter(e => !searched(e)).flatMap(e => (bare(e.text).match(/\b(lbs|kgs)\b/gi) || []).map(m => `${e.file}:${e.line}: ${m}`));
    ok(!units.length, '11. lb and kg only: no "lbs" or "kgs" in anything a lifter reads', units);
    const slogan = hits(/\b(seamless(ly)?|leverag(e|es|ed|ing)|delv(e|es|ing)|robust|elevat(e|es|ed|ing)|empower\w*|game[- ]chang\w*|streamlin\w*|effortless\w*|cutting[- ]edge|tailored|supercharg\w*|level up|journey|holistic|synerg\w*|revolutioni[sz]\w*|transformative|unleash\w*|curated|dive into|deep dive|crush (it|your)|beast mode|you'?ve got this|whether you'?re)\b/gi);
    ok(!slogan.length, '11. none of the words that read as written by an AI or an advert (seamless, leverage, journey, unleash and the like)', slogan);
  }
  if (run(12)) {
    // 12. The effort scale's choices in Settings name the scale and its range in words, no brackets (2.94, V's item 96:
    // "RPE (5 to 10, in halves)" read as an aside).
    const P = await phone(demo);
    const opts = await P.page.evaluate(() => { const L = window.__ironlog; L.state.settings.rirMode = 'on'; L.ui.tab = 'settings'; L.render(); L.ACT.setOpen({ dataset: { g: 'workout' } });
      return [...document.querySelectorAll('[data-act="setTo"][data-s="rirScale"]')].map(o => o.textContent.trim()); });
    ok(opts.join(' | ') === 'RIR | RIR, Halves | RPE' && !opts.some(o => /[()]/.test(o)), '12. the effort scale\'s choices say the scale and its range, with no brackets', opts);
    await P.browser.close();
  }
  if (run(13)) {
    // 13. One of a thing is said as one: a day of one exercise with one set, done once, on every tab and in the sheets
    // that list days ("1 exercises", "1 sets" on 2.96).
    const P = await phone(demo);
    const hits = await P.page.evaluate(async () => {
      const L = window.__ironlog, s = L.normalize(null);
      s.settings.onboarded = true;
      s.routines = [{ id: 'R', name: 'One', schedule: 'cycle', days: [{ id: 'D', name: 'Press', items: [{ uid: 'u', exId: 'bench', sets: 1, repMin: 5, repMax: 8, rir: 1, rest: 120 }] }] }];
      s.activeRoutineId = 'R';
      const d = new Date(Date.now() - 864e5), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      s.sessions = [{ id: 's1', date: day, dayIdx: 0, dayId: 'D', dayName: 'Press', routineId: 'R', notes: '', ex: [{ exId: 'bench', rr: [5, 8], ps: 1, sets: [{ w: 60, r: 6, rir: null }] }] }];
      L.state = L.normalize(s); L.saveNow(); L.invalidate();
      const out = [], look = where => { const t = document.getElementById(/^sheet/.test(where) ? 'modal' : 'view').innerText.replace(/\s+/g, ' ');
        for (const m of t.matchAll(/(?<![\d.,/×+–-])\b1 (sets|exercises|workouts|sessions|reps|lifts|days|weeks|PRs|muscles)\b/g)) out.push(`${where}: ${t.slice(Math.max(0, m.index - 30), m.index + 20)}`); };
      for (const tab of ['today', 'program', 'history', 'dash', 'settings']) { L.ui.tab = tab; L.ui.todayDay = null; L.render(); document.querySelectorAll('#view details').forEach(x => { x.open = true; }); await new Promise(r => setTimeout(r, 40)); look(tab); }
      L.ui.tab = 'today'; L.render();
      for (const m of [{ kind: 'past', date: day }, { kind: 'pickToday' }, { kind: 'wkmenu' }, { kind: 'exhist', exId: 'bench' }]) { L.ui.modal = m; L.render(); await new Promise(r => setTimeout(r, 40)); look(`sheet ${m.kind}`); L.ui.modal = null; L.render(); }
      return out;
    });
    ok(!hits.length, '13. one set, one exercise and one workout are said as one, on every tab and in the sheets that list days', hits);
    await P.browser.close();
  }
  console.log(fails.length ? `\n${fails.length} FAILED` : '\nALL PASS');
  process.exit(fails.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
