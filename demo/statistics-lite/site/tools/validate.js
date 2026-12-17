// Check every page and data file. Usage: node tools/validate.js
// Errors (exit code 1): broken JS, missing files, bad quiz answers, duplicate ids, external resources,
// and unsafe HTML (event-handler attributes, javascript: links, scripts or frames inside data files).
// Warnings: answer-position bias, explanations that name option letters, questions without a source,
// terms missing from the glossary, untranslated UI strings, style rules.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const SITE = path.resolve(__dirname, '..');
let errors = 0, warnings = 0;
const err = (where, msg) => { errors++; console.log(`  ERROR ${where}: ${msg}`); };
const BLOOM = ['remember', 'understand', 'apply', 'analyze', 'evaluate', 'create'];
const allObjectives = new Set(); // "dataId.objId", for "needs" links between objectives
const needsRefs = [];             // [where, "dataId.objId"]
const warn = (where, msg) => { warnings++; console.log(`  warn  ${where}: ${msg}`); };

function loadConfig() {
  const ctx = { window: {} };
  try { vm.runInNewContext(fs.readFileSync(path.join(SITE, 'course.js'), 'utf8'), ctx); }
  catch (e) { console.log('ERROR course.js: ' + e.message); process.exit(1); }
  return ctx.window.COURSE_CONFIG || {};
}
const CFG = loadConfig();
const STYLE = CFG.style || {};
const LETTER_REF = /(排除|選項|答案是?)\s*[A-F]\b|(選項|答案)\s*[A-F]\s*[、和與]\s*[A-F]\b|\b[A-F]\s*(才?正確|錯誤|不對)|\b(option|answer|choice|eliminate|rule out)\s+[A-F]\b|\b[A-F]\s+(is|was)\s+(correct|wrong|right|incorrect)\b|(^|[^A-Za-z0-9_|\\])\([A-F]\)/i;

function loadData(file) {
  const reg = [];
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), { COURSE: { register: (d) => reg.push(d) } }, { filename: file });
  return reg[0] || {};
}

// Course materials can contain text written to manipulate the model that builds the site
// (prompt injection). Generated HTML must never carry code, so refuse anything that could run.
const UNSAFE = [
  [/<\s*(script|iframe|object|embed|form|meta|link|base|frame|svg[^>]*\son)/i, 'contains a <$1> tag'],
  [/\son[a-z]+\s*=/i, 'contains an event-handler attribute (onclick=, onerror=, ...)'],
  [/(href|src|action|formaction)\s*=\s*["']?\s*(javascript|vbscript|data:text\/html)/i, 'contains a javascript:/data: URL'],
  [/(src|href)\s*=\s*["']?\s*(https?:)?\/\//i, 'points to another website (the site must work offline)'],
];
function unsafeHtml(str) {
  for (const [re, msg] of UNSAFE) { const m = str.match(re); if (m) return msg.replace('$1', (m[1] || '').toLowerCase()); }
  return null;
}
function scanStrings(v, where, trail) {
  if (typeof v === 'string') { const bad = unsafeHtml(v); if (bad) err(where, `${trail} ${bad}`); }
  else if (Array.isArray(v)) v.forEach((x, i) => scanStrings(x, where, `${trail}[${i}]`));
  else if (v && typeof v === 'object') Object.keys(v).forEach((k) => scanStrings(v[k], where, trail ? `${trail}.${k}` : k));
}

const allTerms = new Set();
const termsByData = {};
const usedTerms = [];
const positions = {};
let noSrc = 0, quizTotal = 0;

function checkData(id) {
  const file = path.join(SITE, 'data', id + '.js');
  const where = 'data/' + id + '.js';
  if (!fs.existsSync(file)) { err(where, 'missing'); return; }
  let d;
  try { d = loadData(file); } catch (e) { err(where, e.message); return; }
  if (d.id !== id) err(where, `registers id "${d.id}", expected "${id}"`);
  scanStrings(d, where, '');
  if (STYLE.noDash) {
    const dashed = [];
    (function walk(v, trail) {
      if (typeof v === 'string') { if (/[—–]/.test(v)) dashed.push(trail); }
      else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${trail}[${i}]`));
      else if (v && typeof v === 'object') Object.keys(v).forEach((k) => walk(v[k], trail ? `${trail}.${k}` : k));
    })(d, '');
    if (dashed.length) warn(where, `em or en dash in ${dashed.length} string(s) (style.noDash is on), e.g. ${dashed.slice(0, 3).join(', ')}`);
  }
  termsByData[id] = new Set();
  (d.glossary || []).forEach((g) => { if (g.en) { allTerms.add(g.en.toLowerCase()); termsByData[id].add(g.en.toLowerCase()); } if (!g.def) warn(where, `glossary "${g.term || g.zh || g.en}" has no def`); });
  const quiz = d.quiz || [];
  const mc = quiz.filter((q) => q.options);
  const pos = {};
  const objIds = new Set();
  (d.objectives || []).forEach((o, i) => {
    if (!o || !o.id || !o.text) err(where, `objectives[${i}] needs id and text`);
    else if (objIds.has(o.id)) err(where, `duplicate objective id "${o.id}"`);
    else { objIds.add(o.id); allObjectives.add(id + '.' + o.id); }
    if (o && o.needs !== undefined) {
      if (!Array.isArray(o.needs)) err(where, `objective "${o.id}": needs must be a list of objective ids`);
      else o.needs.forEach((n) => needsRefs.push([where, String(n).includes('.') ? String(n) : id + '.' + n, o.id]));
    }
  });
  const objUsed = new Set();
  const objCount = {};
  quiz.forEach((q, i) => {
    const tag = `${where} quiz ${i + 1}`;
    if (!q.q) err(tag, 'no question text');
    quizTotal++;
    if (!q.src) noSrc++;
    if (q.bloom !== undefined && !BLOOM.includes(q.bloom)) err(tag, `bloom must be one of ${BLOOM.join(', ')} (got "${q.bloom}")`);
    [].concat(q.obj || []).forEach((o) => { if (!objIds.has(o)) err(tag, `obj "${o}" is not in this file's objectives`); else { objUsed.add(o); if (q.set !== 'pre' && !q.retired && (q.options || q.rubric || q.accept)) objCount[o] = (objCount[o] || 0) + 1; } });
    if (q.rubric !== undefined && (!Array.isArray(q.rubric) || !q.rubric.length || q.rubric.some((r) => typeof r !== 'string'))) err(tag, 'rubric must be a list of short strings');
    if (q.rubric && q.options) warn(tag, 'rubric is only used by open questions (no options)');
    if (q.accept !== undefined) {
      if (!Array.isArray(q.accept) || !q.accept.length || q.accept.some((a) => typeof a !== 'string' || !a.trim())) err(tag, 'accept must be a list of accepted answers (strings)');
      if (q.options || q.rubric) err(tag, 'accept is for typed answers: leave out options and rubric');
      if (q.tol !== undefined && (typeof q.tol !== 'number' || q.tol < 0)) err(tag, 'tol must be a number of 0 or more');
      if (!q.explain) warn(tag, 'no explain (say why the answer is right)');
    }
    if (!q.options && !q.rubric && !q.accept && q.obj) warn(tag, 'open question with obj but no rubric: it cannot be scored, so it does not count toward the objective');
    if (q.options) {
      if (typeof q.answer !== 'number' || q.answer < 0 || q.answer >= q.options.length) err(tag, 'answer index out of range');
      if (q.why && q.why.length !== q.options.length) err(tag, `why has ${q.why.length} entries for ${q.options.length} options`);
      if (!q.explain) warn(tag, 'no explain (say why the right answer is right)');
      if (LETTER_REF.test(String(q.explain || '') + ' ' + (q.why || []).join(' '))) warn(tag, 'explanation names an option letter, so this question will not be shuffled');
      pos[q.answer] = (pos[q.answer] || 0) + 1;
      positions[q.answer] = (positions[q.answer] || 0) + 1;
    } else if (!q.answer && !q.accept) warn(tag, 'open question without a model answer');
  });
  objIds.forEach((o) => {
    if (!objUsed.has(o)) warn(where, `objective "${o}" has no quiz question (tag questions with obj: '${o}')`);
    else if ((objCount[o] || 0) < 2) warn(where, `objective "${o}" has ${objCount[o] || 0} scored question(s); give it at least 2 (pretest items do not count)`);
  });
  const tagged = quiz.filter((q) => q.bloom && q.set !== 'pre' && !q.retired);
  if (tagged.length >= 4 && !tagged.some((q) => BLOOM.indexOf(q.bloom) >= 2)) warn(where, `all ${tagged.length} questions tagged with bloom are remember or understand; add some that ask the learner to apply or analyze`);
  if (mc.length >= 6) {
    const top = Math.max(...Object.values(pos));
    if (top / mc.length > 0.5) warn(where, `answer positions are lopsided: ${JSON.stringify(pos)} (shuffling hides it on screen, but fix it in the data too)`);
  }
  return { glossary: (d.glossary || []).length, cards: (d.cards || []).length, quiz: quiz.length, mc: mc.length };
}

function checkHtml(rel, opts) {
  const file = path.join(SITE, rel);
  if (!fs.existsSync(file)) { err(rel, 'missing'); return null; }
  const html = fs.readFileSync(file, 'utf8');
  const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  scripts.forEach((s, i) => { try { new vm.Script(s); } catch (e) { err(rel, `inline script #${i + 1}: ${e.message}`); } });
  if (!/<article id="page"/.test(html)) err(rel, 'missing <article id="page">');
  // The page's own <script> blocks are checked by node above; look at the markup around them.
  const markup = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
  const pageBad = [
    [/<\s*(iframe|object|embed|form|base|frame)\b/i, 'contains an <iframe>/<object>/<embed>/<form>/<base> tag'],
    [/\son[a-z]+\s*=/i, 'contains an event-handler attribute (onclick=, onerror=, ...); use addEventListener in a <script>'],
    [/(href|src|action)\s*=\s*["']?\s*(javascript|vbscript|data:text\/html)/i, 'contains a javascript:/data: URL'],
    [/<(img|audio|video|source|iframe)[^>]+src\s*=\s*["']?\s*(https?:)?\/\//i, 'loads media from another website (the site must work offline)'],
  ].find(([re]) => re.test(markup));
  if (pageBad) err(rel, pageBad[1]);
  if (/<(script|link)[^>]+(src|href)="https?:\/\//i.test(html)) err(rel, 'loads an external script or stylesheet (the site must work offline)');
  if (!/src="(\.\.\/)*course\.js"/.test(html)) err(rel, 'does not load course.js');
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  const dup = ids.filter((x, i) => ids.indexOf(x) !== i);
  if (dup.length) err(rel, 'duplicate ids: ' + [...new Set(dup)].join(', '));
  if (opts && opts.module) {
    if (!new RegExp(`data-module="${opts.module}"`).test(html)) err(rel, `<html> should have data-module="${opts.module}"`);
    if (!new RegExp(`data/${opts.module}\\.js`).test(html)) err(rel, `does not load data/${opts.module}.js`);
  }
  [...html.matchAll(/class="term"[^>]*data-en="([^"]+)"/g)].forEach((m) => usedTerms.push([rel, m[1]]));
  const text = html.replace(/<(script|pre|code|style)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, '');
  if (STYLE.noDash && /[—–]/.test(text)) warn(rel, 'contains an em or en dash (style.noDash is on)');
  const unsure = (markup.match(/class="cert unsure"/g) || []).length;
  if (unsure) warn(rel, `${unsure} claim(s) still marked "unconfirmed" (cert unsure); ask the user whether each is a fact, news or their own guess`);
  if (/\bAUTHOR\b/.test(markup.replace(/<!--[\s\S]*?-->/g, ''))) warn(rel, 'still shows AUTHOR placeholder text; replace it');
  // Strings in the page's own scripts usually end up on screen (widget output), so check them too.
  // Comments are dropped first; a dash left anywhere else is almost always in a displayed string.
  const noComments = (sc) => sc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\])\/\/.*$/gm, '$1');
  if (STYLE.noDash && scripts.some((sc) => /[\u2014\u2013]/.test(noComments(sc)))) warn(rel, 'an inline script contains an em or en dash outside comments (style.noDash is on); widget output shows it');
  // How much the learner reads: visible text without comments and tags. A CJK character carries
  // about as much as two Latin letters, so it counts twice (counting string length made a full
  // Chinese page look like a stub).
  const shown = markup.replace(/<!--[\s\S]*?-->/g, '').replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const cjk = (shown.match(/[　-鿿가-힯＀-￯]/g) || []).length;
  return {
    kb: Math.round(Buffer.byteLength(html, 'utf8') / 1024),
    weight: shown.length + cjk,
    h2: (html.match(/<h2[\s>]/g) || []).length,
    widgets: (html.match(/class="widget"/g) || []).length,
    diagrams: (html.match(/class="mermaid"|<svg/g) || []).length,
    quiz: /class="quiz"/.test(html),
  };
}

console.log('PAGES');
['index.html', 'glossary.html', 'review.html'].concat(CFG.roadmap === false ? [] : ['roadmap.html']).forEach((p) => checkHtml(p));
(CFG.extras || []).forEach((x) => { if (/\.html$/.test(x.href)) checkHtml(x.href, { track: true }); });
(CFG.modules || []).forEach((m) => {
  const r = checkHtml('modules/' + m.id + '.html', { module: m.id });
  if (r) {
    console.log(`  ${m.id.padEnd(8)} ${String(r.kb).padStart(4)}KB h2=${r.h2} widgets=${r.widgets} diagrams=${r.diagrams}${r.quiz ? '' : ' (no quiz block)'}`);
    if (r.weight < 1500) warn('modules/' + m.id + '.html', 'looks like an unwritten stub');
  }
});

console.log('\nDATA');
(CFG.modules || []).map((m) => m.data || m.id).concat(CFG.extraData || []).forEach((id) => {
  const r = checkData(id);
  if (r) console.log(`  ${id.padEnd(8)} glossary=${r.glossary} cards=${r.cards} quiz=${r.quiz} (multiple choice ${r.mc})`);
});

const modIds = new Set((CFG.modules || []).map((m) => m.id));
(CFG.modules || []).forEach((m) => [].concat(m.prereq || []).forEach((id) => { if (!modIds.has(id)) err('course.js', `module "${m.id}" prereq "${id}" is not a module id`); }));
needsRefs.forEach(([where, ref, from]) => { if (!allObjectives.has(ref)) err(where, `objective "${from}" needs "${ref}", which is not an objective in any data file`); });
if (quizTotal && noSrc) warn('data', `${noSrc} of ${quizTotal} questions have no src (where in the course materials the answer comes from)`);

// Languages other than English and Traditional Chinese need CFG.strings (scaffold.py strings <site> --write).
function uiStrings() {
  const out = new Set();
  const re = /\bT\(\s*'((?:\\.|[^'\\])*)'\s*,\s*'((?:\\.|[^'\\])*)'/g;
  ['app.js', 'chat.js'].forEach((f) => {
    const file = path.join(SITE, 'assets', f);
    if (fs.existsSync(file)) for (const m of fs.readFileSync(file, 'utf8').matchAll(re)) out.add(m[2].replace(/\\(.)/g, '$1'));
  });
  return [...out];
}
function builtIn(lang) { const l = String(lang || 'en').toLowerCase(); return l.startsWith('en') || (l.startsWith('zh') && !/^zh-(hans|cn|sg|my)\b/.test(l)); }
[['course.js strings', CFG.lang, CFG.strings], ['course.js mirror.strings', CFG.mirror && CFG.mirror.lang, CFG.mirror && CFG.mirror.strings]].forEach(([where, lang, table]) => {
  if (!lang || builtIn(lang)) return;
  const keys = uiStrings(); const t = table || {};
  const left = keys.filter((k) => !t[k]);
  if (left.length) warn(where, `${left.length} of ${keys.length} UI strings are not translated to ${lang} (they show in English). Run: python <skill>/scripts/scaffold.py strings . --write`);
});

const missing = usedTerms.filter(([, en]) => !allTerms.has(en.toLowerCase()));
if (missing.length) warn('glossary', `${missing.length} term(s) used on pages but not in any glossary, e.g. ` + missing.slice(0, 6).map(([p, en]) => `${en} (${p})`).join(', '));
// A module page loads only its own data file, so a term defined only in another module shows no definition there.
(CFG.modules || []).forEach((m) => {
  const own = termsByData[m.data || m.id]; if (!own) return;
  const rel = 'modules/' + m.id + '.html';
  const elsewhere = [...new Set(usedTerms.filter(([p, en]) => p === rel && !own.has(en.toLowerCase()) && allTerms.has(en.toLowerCase())).map(([, en]) => en))];
  if (elsewhere.length) warn(rel, `${elsewhere.length} term(s) defined only in another module's glossary show no definition on this page; add them to this module's glossary too (the glossary page merges them): ` + elsewhere.slice(0, 6).join(', '));
});
const total = Object.values(positions).reduce((a, b) => a + b, 0);
if (total) console.log(`\nAnswer positions across the site: ${JSON.stringify(positions)} of ${total}`);
console.log(`\n${errors} error(s), ${warnings} warning(s)`);
process.exit(errors ? 1 : 0);
