/* Course study site: shared runtime.
 * Load order in <head>: course.js (window.COURSE_CONFIG) -> assets/app.js -> data/<id>.js (COURSE.register)
 * Page scripts wrap widget code in UI.ready(fn).
 * Everything course-specific lives in course.js; this file should not need edits per course.
 */
(function () {
  'use strict';
  var CFG = window.COURSE_CONFIG || {};
  var LS = (CFG.id || 'study-site') + ':';
  // A stored value is used only if it has the same kind as the default (object, array, string...), so a
  // damaged or hand-edited entry can never break a page.
  function sameKind(v, d) { return d == null ? v != null : (v != null && typeof v === typeof d && Array.isArray(v) === Array.isArray(d)); }
  function lsGet(k, d) { try { var v = localStorage.getItem(LS + k); v = v ? JSON.parse(v) : null; return sameKind(v, d) ? v : d; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(LS + k, JSON.stringify(v)); } catch (e) {} }

  /* ---------- theme (set early to avoid a flash) ---------- */
  document.documentElement.setAttribute('data-theme', lsGet('theme', null) || CFG.theme || 'dark');

  /* ---------- language ----------
   * The page's <html lang> (a BCP 47 tag such as "en", "zh-Hant", "ja", "es", "ar") picks the UI language.
   * English and Traditional Chinese are built in. Any other language reads CFG.strings, a map from the
   * English text to its translation (run `scaffold.py strings <site>` to list them); anything missing
   * falls back to English. Placeholders such as {n} are filled from T's third argument.
   * Optional mirror: the same site in a second language under CFG.mirror.dir (e.g. "en/"), sharing assets/;
   * its UI strings come from CFG.mirror.strings.
   */
  function langKey(l) {
    l = String(l || 'en').toLowerCase();
    if (/^zh/.test(l)) return /^zh-(hans|cn|sg|my)\b/.test(l) ? 'zh-hans' : 'zh';
    return l.split('-')[0];
  }
  var pageLang = document.documentElement.getAttribute('lang') || CFG.lang || 'en';
  var LANG = langKey(pageLang);
  var MIRROR = CFG.mirror && CFG.mirror.dir ? CFG.mirror : null;
  var onMirror = !!(MIRROR && LANG === langKey(MIRROR.lang) && LANG !== langKey(CFG.lang));
  var STR = (onMirror ? MIRROR.strings : CFG.strings) || {};
  function fill(s, v) { return v ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return v[k] != null ? v[k] : m; }) : s; }
  function T(zh, en, v) {
    var s = LANG === 'zh' ? zh : LANG === 'en' ? en : (STR[en] ? STR[en] : en);
    return fill(s, v);
  }
  var RTL = /^(ar|he|fa|ur|ps|yi|dv|ckb|sd|ug)$/.test(LANG);
  if (RTL && !document.documentElement.getAttribute('dir')) document.documentElement.setAttribute('dir', 'rtl');
  function langLabel(tag, label) {
    if (label) return label;
    var k = langKey(tag);
    return k === 'zh' ? '中文' : k === 'zh-hans' ? '简体' : k.toUpperCase();
  }

  var MODULES = (CFG.modules || []).map(function (m, i) { var c = {}; for (var k in m) c[k] = m[k]; if (c.n == null) c.n = i + 1; return c; });
  var EXTRA = CFG.extras || [];
  var LABEL = CFG.moduleLabel || 'M';
  function nm(x) { return onMirror ? (x.title_alt || x.title) : x.title; }
  function desc(x) { return onMirror ? (x.desc_alt || x.desc || '') : (x.desc || ''); }
  function modLabel(m) { return LABEL + m.n + ' ' + nm(m); }
  // "Week" -> "Week 3"; "第 {n} 週" -> "第 3 週".
  function numbered(word, n) { word = String(word); return word.indexOf('{n}') >= 0 ? word.replace('{n}', n) : word + ' ' + n; }
  var MINE = '~mine';  // the learner's own flashcards (not a valid module id, so it cannot clash)
  function displayName(id) {
    if (id === MINE) return T('我的卡片', 'My cards');
    for (var i = 0; i < MODULES.length; i++) if (MODULES[i].id === id) return modLabel(MODULES[i]);
    for (var j = 0; j < EXTRA.length; j++) if (EXTRA[j].id === id) return nm(EXTRA[j]);
    return (CFG.dataNames && CFG.dataNames[id]) || id;
  }
  function hrefFor(id) {
    for (var i = 0; i < MODULES.length; i++) if (MODULES[i].id === id) return 'modules/' + id + '.html';
    for (var j = 0; j < EXTRA.length; j++) if (EXTRA[j].id === id) return EXTRA[j].href;
    return null;
  }

  var COURSE = { config: CFG, lang: LANG, rtl: RTL, T: T, name: nm, label: modLabel, displayName: displayName, modules: MODULES, extras: EXTRA, data: {}, glossary: [], cards: [], quiz: [] };
  COURSE.register = function (d) {
    if (!d || !d.id || COURSE.data[d.id]) return;
    COURSE.data[d.id] = d;
    (d.glossary || []).forEach(function (g) { g.module = d.id; if (g.term == null) g.term = g.zh || g.en; COURSE.glossary.push(g); });
    // Without an explicit key an item is known by its position, so items are never reordered or deleted:
    // a removed item stays in place with retired: true (see references/quiz-and-cards.md).
    (d.cards || []).forEach(function (c, i) { c.module = d.id; c.key = c.key || (d.id + ':' + i); if (!c.retired) COURSE.cards.push(c); });
    (d.quiz || []).forEach(function (q, i) { q.module = d.id; q.key = q.key || (d.id + ':' + i); if (!q.retired) COURSE.quiz.push(q); });
  };
  COURSE.lookup = function (en) {
    if (!en) return null; var k = en.toLowerCase();
    for (var i = 0; i < COURSE.glossary.length; i++) { if ((COURSE.glossary[i].en || '').toLowerCase() === k) return COURSE.glossary[i]; }
    return null;
  };
  window.COURSE = COURSE;

  /* ---------- UI helpers ---------- */
  var readyQ = [], isReady = false;
  var SVGNS = 'http://www.w3.org/2000/svg';
  var UI = {};
  UI.ready = function (fn) { if (isReady) { try { fn(); } catch (e) { console.error(e); } } else readyQ.push(fn); };
  UI.$ = function (s, r) { return (r || document).querySelector(s); };
  UI.$$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  UI.el = function (tag, attrs) {
    var e = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      if (k === 'text') e.textContent = attrs[k];
      else if (k === 'html') e.innerHTML = attrs[k];
      else if (k === 'class') e.className = attrs[k];
      else if (k.slice(0, 2) === 'on' && typeof attrs[k] === 'function') e.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== undefined && attrs[k] !== null) e.setAttribute(k, attrs[k]);
    }
    for (var i = 2; i < arguments.length; i++) { var c = arguments[i]; if (c == null) continue; e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); }
    return e;
  };
  UI.svg = function (tag, attrs) {
    var e = document.createElementNS(SVGNS, tag);
    if (attrs) for (var k in attrs) { if (k === 'text') e.textContent = attrs[k]; else e.setAttribute(k, attrs[k]); }
    return e;
  };
  UI.color = function (i) { return 'var(--c' + ((i % 6) + 1) + ')'; };
  UI.fmt = function (x, d) { if (typeof x !== 'number' || !isFinite(x)) return String(x); d = d == null ? 3 : d; return (Math.round(x * Math.pow(10, d)) / Math.pow(10, d)).toString(); };
  /* small math helpers that many widgets need */
  UI.softmax = function (arr, t) { t = t || 1; var m = Math.max.apply(null, arr); var ex = arr.map(function (v) { return Math.exp((v - m) / t); }); var s = ex.reduce(function (a, b) { return a + b; }, 0); return ex.map(function (v) { return v / s; }); };
  UI.dot = function (a, b) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
  UI.norm = function (a) { return Math.sqrt(UI.dot(a, a)); };
  UI.cosine = function (a, b) { var n = UI.norm(a) * UI.norm(b); return n ? UI.dot(a, b) / n : 0; };
  UI.sum = function (a) { return a.reduce(function (x, y) { return x + y; }, 0); };
  UI.mean = function (a) { return a.length ? UI.sum(a) / a.length : 0; };

  /* slider: returns the <input>; calls onInput(value) immediately and on change */
  UI.slider = function (parent, o) {
    var wrap = UI.el('label', { class: 'ui-slider' });
    var input = UI.el('input', { type: 'range', min: o.min, max: o.max, step: o.step || 1, value: o.value });
    var val = UI.el('span', { class: 'val' });
    wrap.appendChild(UI.el('span', { html: o.label || '' })); wrap.appendChild(input); wrap.appendChild(val);
    var fmt = o.fmt || function (v) { return v; };
    function upd() { var v = parseFloat(input.value); val.textContent = fmt(v); if (o.onInput) o.onInput(v); }
    input.addEventListener('input', upd);
    (typeof parent === 'string' ? UI.$(parent) : parent).appendChild(wrap);
    setTimeout(upd, 0);
    return input;
  };

  /* chips (tokens, items, categories) */
  UI.tokens = function (container, toks, opts) {
    container = typeof container === 'string' ? UI.$(container) : container; opts = opts || {};
    container.innerHTML = '';
    toks.forEach(function (t, i) {
      var label = typeof t === 'string' ? t : t.text;
      var cls = 'tok t' + (((opts.colorBy ? opts.colorBy(t, i) : i) % 6) + 1);
      container.appendChild(UI.el('span', { class: cls, title: (t && t.title) || '' }, label === ' ' ? '␣' : label));
    });
    return container;
  };

  /* horizontal bar chart. data: [{label, value, color?, note?, dim?}] */
  UI.bars = function (container, data, o) {
    container = typeof container === 'string' ? UI.$(container) : container; o = o || {};
    var W = o.width || 640, rowH = o.rowH || 28, lw = o.labelWidth || 120, pad = 8;
    var H = data.length * rowH + pad * 2;
    var max = o.max != null ? o.max : Math.max.apply(null, data.map(function (d) { return Math.abs(d.value); }).concat([1e-9]));
    var s = UI.svg('svg', { viewBox: '0 0 ' + W + ' ' + H, width: '100%', role: 'img' });
    data.forEach(function (d, i) {
      var y = pad + i * rowH, bw = Math.max(0, (W - lw - 70) * Math.abs(d.value) / max);
      s.appendChild(UI.svg('text', { x: lw - 8, y: y + rowH * 0.65, 'text-anchor': 'end', 'font-size': 13, text: d.label }));
      s.appendChild(UI.svg('rect', { x: lw, y: y + 4, width: bw, height: rowH - 8, rx: 4, fill: d.color || o.color || 'var(--c1)', opacity: d.dim ? 0.35 : 0.9 }));
      s.appendChild(UI.svg('text', { x: lw + bw + 6, y: y + rowH * 0.65, 'font-size': 12, class: 'muted', text: (o.fmt ? o.fmt(d.value) : UI.fmt(d.value)) + (d.note ? '  ' + d.note : '') }));
    });
    container.innerHTML = ''; container.classList.add('chart'); container.appendChild(s);
    return s;
  };

  /* heatmap. matrix[r][c]; o.rows, o.cols labels; o.min/o.max */
  UI.heatmap = function (container, M, o) {
    container = typeof container === 'string' ? UI.$(container) : container; o = o || {};
    var rows = o.rows || M.map(function (_, i) { return String(i); });
    var cols = o.cols || M[0].map(function (_, i) { return String(i); });
    var cell = o.cell || 46, lw = o.labelWidth || 80, th = o.topHeight || 70;
    var W = lw + cols.length * cell + 10, H = th + rows.length * cell + 10;
    var flat = [].concat.apply([], M);
    var mn = o.min != null ? o.min : Math.min.apply(null, flat), mx = o.max != null ? o.max : Math.max.apply(null, flat);
    var s = UI.svg('svg', { viewBox: '0 0 ' + W + ' ' + H, width: Math.min(W, o.maxWidth || 700), role: 'img', style: 'max-width:100%;height:auto' });
    cols.forEach(function (c, j) {
      var x = lw + j * cell + cell / 2;
      s.appendChild(UI.svg('text', { x: x, y: th - 8, 'font-size': 13, 'text-anchor': 'start', transform: 'rotate(-40 ' + x + ' ' + (th - 8) + ')', text: c }));
    });
    rows.forEach(function (r, i) {
      s.appendChild(UI.svg('text', { x: lw - 8, y: th + i * cell + cell * 0.6, 'font-size': 13, 'text-anchor': 'end', text: r }));
      M[i].forEach(function (v, j) {
        var a = mx > mn ? (v - mn) / (mx - mn) : 0;
        var rect = UI.svg('rect', { x: lw + j * cell + 1, y: th + i * cell + 1, width: cell - 2, height: cell - 2, rx: 4, fill: o.color || 'var(--c1)', 'fill-opacity': 0.08 + 0.92 * a });
        rect.appendChild(UI.svg('title', { text: r + ' → ' + cols[j] + ': ' + UI.fmt(v) }));
        s.appendChild(rect);
        if (o.showValues !== false) s.appendChild(UI.svg('text', { x: lw + j * cell + cell / 2, y: th + i * cell + cell * 0.6, 'font-size': 11, 'text-anchor': 'middle', style: 'fill:' + (a > 0.55 ? '#fff' : 'var(--text)'), text: o.fmt ? o.fmt(v) : UI.fmt(v, 2) }));
      });
    });
    container.innerHTML = ''; container.classList.add('chart'); container.appendChild(s);
    return s;
  };

  function scales(pts, o, W, H, m) {
    var xs = pts.map(function (p) { return p[0]; }), ys = pts.map(function (p) { return p[1]; });
    var x0 = o.xmin != null ? o.xmin : Math.min.apply(null, xs), x1 = o.xmax != null ? o.xmax : Math.max.apply(null, xs);
    var y0 = o.ymin != null ? o.ymin : Math.min.apply(null, ys), y1 = o.ymax != null ? o.ymax : Math.max.apply(null, ys);
    if (x1 === x0) { x1 += 1; x0 -= 1; } if (y1 === y0) { y1 += 1; y0 -= 1; }
    var px = (x1 - x0) * 0.08, py = (y1 - y0) * 0.08;
    if (o.xmin == null) x0 -= px; if (o.xmax == null) x1 += px; if (o.ymin == null) y0 -= py; if (o.ymax == null) y1 += py;
    return { sx: function (x) { return m.l + (x - x0) / (x1 - x0) * (W - m.l - m.r); }, sy: function (y) { return H - m.b - (y - y0) / (y1 - y0) * (H - m.t - m.b); }, x0: x0, x1: x1, y0: y0, y1: y1 };
  }
  function axes(s, sc, W, H, m, o) {
    s.appendChild(UI.svg('line', { x1: m.l, y1: H - m.b, x2: W - m.r, y2: H - m.b, stroke: 'var(--border)' }));
    s.appendChild(UI.svg('line', { x1: m.l, y1: m.t, x2: m.l, y2: H - m.b, stroke: 'var(--border)' }));
    for (var i = 0; i <= 4; i++) {
      var xv = sc.x0 + (sc.x1 - sc.x0) * i / 4, yv = sc.y0 + (sc.y1 - sc.y0) * i / 4;
      s.appendChild(UI.svg('text', { x: sc.sx(xv), y: H - m.b + 16, 'font-size': 11, 'text-anchor': 'middle', class: 'muted', text: UI.fmt(xv, 2) }));
      s.appendChild(UI.svg('text', { x: m.l - 6, y: sc.sy(yv) + 4, 'font-size': 11, 'text-anchor': 'end', class: 'muted', text: UI.fmt(yv, 2) }));
    }
    if (o.xlab) s.appendChild(UI.svg('text', { x: (W + m.l) / 2, y: H - 4, 'font-size': 13, 'text-anchor': 'middle', text: o.xlab }));
    if (o.ylab) s.appendChild(UI.svg('text', { x: 14, y: H / 2, 'font-size': 13, 'text-anchor': 'middle', transform: 'rotate(-90 14 ' + H / 2 + ')', text: o.ylab }));
  }

  /* scatter. points: [{x, y, label, group}]; o.arrows: [[from, to]]; o.origin: draw vectors from (0,0) */
  UI.scatter = function (container, points, o) {
    container = typeof container === 'string' ? UI.$(container) : container; o = o || {};
    var W = o.width || 640, H = o.height || 400, m = { l: 48, r: 20, t: 16, b: 40 };
    var pts = points.map(function (p) { return [p.x, p.y]; }); if (o.origin) pts.push([0, 0]);
    var sc = scales(pts, o, W, H, m);
    var s = UI.svg('svg', { viewBox: '0 0 ' + W + ' ' + H, width: '100%', role: 'img' });
    var defs = UI.svg('defs'); var mk = UI.svg('marker', { id: 'arr' + Math.random().toString(36).slice(2, 7), viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' });
    mk.appendChild(UI.svg('path', { d: 'M0,0 L10,5 L0,10 z', fill: 'var(--muted)' })); defs.appendChild(mk); s.appendChild(defs);
    axes(s, sc, W, H, m, o);
    var groups = {}; var gi = 0;
    points.forEach(function (p) { if (p.group != null && !(p.group in groups)) groups[p.group] = gi++; });
    if (o.origin) points.forEach(function (p, i) { s.appendChild(UI.svg('line', { x1: sc.sx(0), y1: sc.sy(0), x2: sc.sx(p.x), y2: sc.sy(p.y), stroke: p.color || UI.color(groups[p.group] || i), 'stroke-width': 2, 'marker-end': 'url(#' + mk.id + ')' })); });
    (o.arrows || []).forEach(function (a) { var p = points[a[0]], q = points[a[1]]; s.appendChild(UI.svg('line', { x1: sc.sx(p.x), y1: sc.sy(p.y), x2: sc.sx(q.x), y2: sc.sy(q.y), stroke: 'var(--muted)', 'stroke-dasharray': '4 3', 'marker-end': 'url(#' + mk.id + ')' })); });
    points.forEach(function (p) {
      var c = p.color || (p.group != null ? UI.color(groups[p.group]) : 'var(--c1)');
      s.appendChild(UI.svg('circle', { cx: sc.sx(p.x), cy: sc.sy(p.y), r: p.r || 5, fill: c, opacity: p.dim ? 0.3 : 0.9 }));
      if (p.label) s.appendChild(UI.svg('text', { x: sc.sx(p.x) + 7, y: sc.sy(p.y) - 6, 'font-size': 13, text: p.label, opacity: p.dim ? 0.4 : 1 }));
    });
    container.innerHTML = ''; container.classList.add('chart'); container.appendChild(s);
    return s;
  };

  /* line chart. series: [{name, points:[[x,y],...], color?, dash?}]; o.marks: [{x, label}] */
  UI.line = function (container, series, o) {
    container = typeof container === 'string' ? UI.$(container) : container; o = o || {};
    var W = o.width || 640, H = o.height || 320, m = { l: 52, r: 110, t: 16, b: 40 };
    var all = [].concat.apply([], series.map(function (se) { return se.points; }));
    var sc = scales(all, o, W, H, m);
    var s = UI.svg('svg', { viewBox: '0 0 ' + W + ' ' + H, width: '100%', role: 'img' });
    axes(s, sc, W, H, m, o);
    series.forEach(function (se, i) {
      var c = se.color || UI.color(i);
      var d = se.points.map(function (p, k) { return (k ? 'L' : 'M') + sc.sx(p[0]).toFixed(1) + ',' + sc.sy(p[1]).toFixed(1); }).join(' ');
      s.appendChild(UI.svg('path', { d: d, fill: 'none', stroke: c, 'stroke-width': 2.5, 'stroke-dasharray': se.dash || '' }));
      if (o.dots) se.points.forEach(function (p) { s.appendChild(UI.svg('circle', { cx: sc.sx(p[0]), cy: sc.sy(p[1]), r: 3, fill: c })); });
      var last = se.points[se.points.length - 1];
      if (se.name) s.appendChild(UI.svg('text', { x: sc.sx(last[0]) + 6, y: sc.sy(last[1]) + 4, 'font-size': 12.5, style: 'fill:' + c, text: se.name }));
    });
    (o.marks || []).forEach(function (mk) { s.appendChild(UI.svg('line', { x1: sc.sx(mk.x), y1: m.t, x2: sc.sx(mk.x), y2: H - m.b, stroke: 'var(--muted)', 'stroke-dasharray': '3 3' })); if (mk.label) s.appendChild(UI.svg('text', { x: sc.sx(mk.x) + 4, y: m.t + 12, 'font-size': 12, class: 'muted', text: mk.label })); });
    container.innerHTML = ''; container.classList.add('chart'); container.appendChild(s);
    return s;
  };

  /* ---------- statistics charts. They only draw: compute bins, quartiles and fences yourself with the
   * course's own method (methods differ between textbooks and software) and pass the numbers in. ---------- */
  function niceTicks(lo, hi, want) {
    if (!(hi > lo)) { hi = lo + 1; }
    var raw = (hi - lo) / (want || 5), mag = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10)), r = raw / mag;
    var step = (r < 1.5 ? 1 : r < 3 ? 2 : r < 7 ? 5 : 10) * mag;
    var out = [], start = Math.ceil(lo / step - 1e-9) * step;
    for (var v = start; v <= hi + step * 1e-9; v += step) out.push(Math.round(v / step) * step);
    return out;
  }
  function xAxis(s, sx, ticks, y, W, m, o) {
    s.appendChild(UI.svg('line', { class: 'axis', x1: m.l, y1: y, x2: W - m.r, y2: y, stroke: 'var(--border)' }));
    ticks.forEach(function (t) {
      s.appendChild(UI.svg('line', { x1: sx(t), y1: y, x2: sx(t), y2: y + 4, stroke: 'var(--border)' }));
      s.appendChild(UI.svg('text', { x: sx(t), y: y + 16, 'font-size': 11, 'text-anchor': 'middle', class: 'muted', text: o.fmt ? o.fmt(t) : UI.fmt(t, 2) }));
    });
    if (o.xlab) s.appendChild(UI.svg('text', { x: (W + m.l - m.r) / 2, y: y + 34, 'font-size': 13, 'text-anchor': 'middle', text: o.xlab }));
  }
  function marksAt(s, sx, marks, top, bottom) {
    (marks || []).forEach(function (mk) {
      s.appendChild(UI.svg('line', { x1: sx(mk.x), y1: top, x2: sx(mk.x), y2: bottom, stroke: mk.color || 'var(--muted)', 'stroke-dasharray': '4 3' }));
      if (mk.label) s.appendChild(UI.svg('text', { x: sx(mk.x) + 4, y: top + 11, 'font-size': 11.5, style: 'fill:' + (mk.color || 'var(--muted)'), text: mk.label }));
    });
  }

  /* histogram. bins: [{from, to, count}] in order (touching bars); o.relative: heights as count/n;
   * o.polygon: frequency polygon through the midpoints, closed at zero one bin width beyond each end. */
  UI.histogram = function (container, bins, o) {
    container = typeof container === 'string' ? UI.$(container) : container; o = o || {};
    var W = o.width || 640, H = o.height || 300, m = { l: 52, r: 16, t: 14, b: o.xlab ? 50 : 32 };
    var n = UI.sum(bins.map(function (b) { return b.count; })) || 1;
    var val = function (b) { return o.relative ? b.count / n : b.count; };
    var x0 = bins[0].from, x1 = bins[bins.length - 1].to, w = bins[0].to - bins[0].from;
    if (o.polygon) { x0 -= w; x1 += w; }
    var top = Math.max.apply(null, bins.map(val).concat([o.relative ? 0.01 : 1])) * 1.1;
    var sx = function (x) { return m.l + (x - x0) / (x1 - x0) * (W - m.l - m.r); };
    var sy = function (y) { return H - m.b - y / top * (H - m.t - m.b); };
    var s = UI.svg('svg', { viewBox: '0 0 ' + W + ' ' + H, width: '100%', role: 'img' });
    niceTicks(0, top, 4).forEach(function (t) {
      s.appendChild(UI.svg('line', { x1: m.l, y1: sy(t), x2: W - m.r, y2: sy(t), stroke: 'var(--border)', opacity: 0.4 }));
      s.appendChild(UI.svg('text', { x: m.l - 6, y: sy(t) + 4, 'font-size': 11, 'text-anchor': 'end', class: 'muted', text: UI.fmt(t, 3) }));
    });
    bins.forEach(function (b, i) {
      var r = UI.svg('rect', { x: sx(b.from), y: sy(val(b)), width: Math.max(0, sx(b.to) - sx(b.from)), height: Math.max(0, sy(0) - sy(val(b))), fill: b.color || o.color || 'var(--c1)', 'fill-opacity': 0.75, stroke: 'var(--surface)', 'stroke-width': 1 });
      r.appendChild(UI.svg('title', { text: UI.fmt(b.from, 3) + ' to ' + UI.fmt(b.to, 3) + ': ' + (o.relative ? UI.fmt(val(b), 3) : b.count) }));
      s.appendChild(r);
      if (o.showValues !== false && b.count) s.appendChild(UI.svg('text', { x: (sx(b.from) + sx(b.to)) / 2, y: sy(val(b)) - 4, 'font-size': 11, 'text-anchor': 'middle', class: 'muted', text: o.relative ? UI.fmt(val(b), 2) : String(b.count) }));
    });
    if (o.polygon) {
      var pts = [[bins[0].from - w / 2, 0]].concat(bins.map(function (b) { return [(b.from + b.to) / 2, val(b)]; }), [[bins[bins.length - 1].to + w / 2, 0]]);
      s.appendChild(UI.svg('path', { d: pts.map(function (p, k) { return (k ? 'L' : 'M') + sx(p[0]).toFixed(1) + ',' + sy(p[1]).toFixed(1); }).join(' '), fill: 'none', stroke: o.polygonColor || 'var(--c2)', 'stroke-width': 2.5 }));
      pts.forEach(function (p) { s.appendChild(UI.svg('circle', { cx: sx(p[0]), cy: sy(p[1]), r: 3, fill: o.polygonColor || 'var(--c2)' })); });
    }
    var edges = o.ticks || bins.map(function (b) { return b.from; }).concat([bins[bins.length - 1].to]);
    xAxis(s, sx, edges, sy(0), W, m, o);
    marksAt(s, sx, o.marks, m.t, sy(0));
    if (o.ylab) s.appendChild(UI.svg('text', { x: 14, y: (H - m.b + m.t) / 2, 'font-size': 13, 'text-anchor': 'middle', transform: 'rotate(-90 14 ' + (H - m.b + m.t) / 2 + ')', text: o.ylab }));
    container.innerHTML = ''; container.classList.add('chart'); container.appendChild(s);
    return s;
  };

  /* box plots on one shared axis. rows: [{label, min, q1, median, q3, max, outliers?: [..], color?}].
   * Whiskers go to min and max as given: pass the most extreme non-outlier values there if the course
   * draws outliers separately. o.marks: [{x, label}] for fences or a mean. */
  UI.boxplot = function (container, rows, o) {
    container = typeof container === 'string' ? UI.$(container) : container; o = o || {};
    var lw = rows.some(function (r) { return r.label; }) ? (o.labelWidth || 90) : 16;
    var rowH = o.rowH || 54, W = o.width || 640, m = { l: lw, r: 18, t: 12, b: o.xlab ? 50 : 32 };
    var H = m.t + rows.length * rowH + m.b;
    var all = [].concat.apply([], rows.map(function (r) { return [r.min, r.max].concat(r.outliers || []); })).concat((o.marks || []).map(function (k) { return k.x; }));
    var lo = o.xmin != null ? o.xmin : Math.min.apply(null, all), hi = o.xmax != null ? o.xmax : Math.max.apply(null, all);
    var ticks = niceTicks(lo, hi, 6); lo = Math.min(lo, ticks[0]); hi = Math.max(hi, ticks[ticks.length - 1]);
    var sx = function (x) { return m.l + (x - lo) / ((hi - lo) || 1) * (W - m.l - m.r); };
    var s = UI.svg('svg', { viewBox: '0 0 ' + W + ' ' + H, width: '100%', role: 'img' });
    rows.forEach(function (r, i) {
      var cy = m.t + i * rowH + rowH / 2, h = Math.min(30, rowH * 0.55), c = r.color || UI.color(i);
      if (r.label) s.appendChild(UI.svg('text', { x: lw - 8, y: cy + 4, 'font-size': 13, 'text-anchor': 'end', text: r.label }));
      s.appendChild(UI.svg('line', { x1: sx(r.min), y1: cy, x2: sx(r.q1), y2: cy, stroke: c, 'stroke-width': 2 }));
      s.appendChild(UI.svg('line', { x1: sx(r.q3), y1: cy, x2: sx(r.max), y2: cy, stroke: c, 'stroke-width': 2 }));
      [r.min, r.max].forEach(function (v) { s.appendChild(UI.svg('line', { x1: sx(v), y1: cy - h / 4, x2: sx(v), y2: cy + h / 4, stroke: c, 'stroke-width': 2 })); });
      var box = UI.svg('rect', { x: sx(r.q1), y: cy - h / 2, width: Math.max(1, sx(r.q3) - sx(r.q1)), height: h, fill: c, 'fill-opacity': 0.18, stroke: c, 'stroke-width': 2, rx: 2 });
      box.appendChild(UI.svg('title', { text: 'min ' + UI.fmt(r.min) + ', Q1 ' + UI.fmt(r.q1) + ', median ' + UI.fmt(r.median) + ', Q3 ' + UI.fmt(r.q3) + ', max ' + UI.fmt(r.max) }));
      s.appendChild(box);
      s.appendChild(UI.svg('line', { x1: sx(r.median), y1: cy - h / 2, x2: sx(r.median), y2: cy + h / 2, stroke: c, 'stroke-width': 3 }));
      (r.outliers || []).forEach(function (v) { s.appendChild(UI.svg('circle', { cx: sx(v), cy: cy, r: 4, fill: 'none', stroke: c, 'stroke-width': 2 })); });
    });
    xAxis(s, sx, ticks, H - m.b + 6, W, m, o);
    marksAt(s, sx, o.marks, m.t, H - m.b + 6);
    container.innerHTML = ''; container.classList.add('chart'); container.appendChild(s);
    return s;
  };

  /* dot plot: one dot per value, equal values stacked. values: numbers; o.step: round values to this
   * before stacking (default: exact values); o.highlight(v, i) -> true draws that dot in o.highlightColor. */
  UI.dotplot = function (container, values, o) {
    container = typeof container === 'string' ? UI.$(container) : container; o = o || {};
    var W = o.width || 640, r = o.r || 5, m = { l: 20, r: 20, t: 12, b: o.xlab ? 50 : 32 };
    var key = function (v) { return o.step ? Math.round(v / o.step) * o.step : v; };
    var stacks = {}, maxStack = 1;
    values.forEach(function (v) { var k = key(v); stacks[k] = (stacks[k] || 0) + 1; if (stacks[k] > maxStack) maxStack = stacks[k]; });
    var H = Math.max(o.height || 0, m.t + maxStack * (2 * r + 2) + 14 + m.b);
    var all = values.concat((o.marks || []).map(function (k) { return k.x; }));
    var lo = o.xmin != null ? o.xmin : Math.min.apply(null, all), hi = o.xmax != null ? o.xmax : Math.max.apply(null, all);
    var ticks = niceTicks(lo, hi, 6); lo = Math.min(lo, ticks[0]); hi = Math.max(hi, ticks[ticks.length - 1]);
    var sx = function (x) { return m.l + (x - lo) / ((hi - lo) || 1) * (W - m.l - m.r); };
    var base = H - m.b, s = UI.svg('svg', { viewBox: '0 0 ' + W + ' ' + H, width: '100%', role: 'img' });
    var seen = {};
    values.forEach(function (v, i) {
      var k = key(v); seen[k] = (seen[k] || 0) + 1;
      var hit = o.highlight && o.highlight(v, i);
      var dot = UI.svg('circle', { cx: sx(k), cy: base - 4 - r - (seen[k] - 1) * (2 * r + 2), r: r, fill: hit ? (o.highlightColor || 'var(--c2)') : (o.color || 'var(--c1)'), opacity: 0.9 });
      dot.appendChild(UI.svg('title', { text: UI.fmt(v, 4) }));
      s.appendChild(dot);
    });
    xAxis(s, sx, ticks, base, W, m, o);
    marksAt(s, sx, o.marks, m.t, base);
    container.innerHTML = ''; container.classList.add('chart'); container.appendChild(s);
    return s;
  };

  /* simple HTML table */
  UI.table = function (container, header, rows) {
    container = typeof container === 'string' ? UI.$(container) : container;
    var t = UI.el('table'); var tr = UI.el('tr'); header.forEach(function (h) { tr.appendChild(UI.el('th', { html: String(h) })); }); t.appendChild(tr);
    rows.forEach(function (r) { var row = UI.el('tr'); r.forEach(function (c) { row.appendChild(UI.el('td', { html: String(c) })); }); t.appendChild(row); });
    container.innerHTML = ''; container.appendChild(t); return t;
  };
  window.UI = UI;

  /* ---------- paths ---------- */
  var root = document.documentElement.getAttribute('data-root') || '';
  var aroot = root + (onMirror ? '../' : '');  // assets/ and course.js always sit at the site root
  function altHref() {
    var depth = (root.match(/\.\.\//g) || []).length;
    var rel = location.pathname.split('/').slice(-(depth + 1)).join('/') || 'index.html';
    return (onMirror ? aroot : root + MIRROR.dir.replace(/\/?$/, '/')) + rel + location.hash;
  }
  COURSE.root = root; COURSE.assetRoot = aroot;
  var pageId = document.documentElement.getAttribute('data-module') || document.documentElement.getAttribute('data-page') || '';

  /* load every data file (for glossary, review and mixed quizzes). Works from file:// too. */
  COURSE.loadAll = function (cb) {
    var ids = MODULES.map(function (m) { return m.data || m.id; }).concat(CFG.extraData || []);
    var left = 0;
    function done() { if (--left <= 0 && cb) { var f = cb; cb = null; f(); } }
    ids.forEach(function (id) {
      if (COURSE.data[id]) return;
      left++;
      var s = document.createElement('script'); s.src = root + 'data/' + id + '.js';
      s.onload = done; s.onerror = function () { console.warn('missing data file: data/' + id + '.js'); done(); };
      document.head.appendChild(s);
    });
    if (!left && cb) cb();
  };

  function moduleProgress(id) {
    var d = lsGet('done', {})[id] || [], total = lsGet('total', {})[id] || 0;
    return { done: d.length, total: total };
  }
  COURSE.progress = moduleProgress;

  /* ---------- study days and exam date ----------
   * days: { 'YYYY-MM-DD': actions } in local time, for the streak on the home page.
   * exam: 'YYYY-MM-DD' set by the learner (or course.js examDate); reviews are pulled in so that
   * nothing is scheduled after the day before the exam.
   */
  function dayKey(d) { d = d || new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function noteActivity() { var d = lsGet('days', {}), k = dayKey(); d[k] = (+d[k] || 0) + 1; lsSet('days', d); }
  function streak() {
    var d = lsGet('days', {}), n = 0, day = new Date();
    if (!d[dayKey(day)]) day.setDate(day.getDate() - 1);  // today not started yet: the streak is still alive
    while (d[dayKey(day)]) { n++; day.setDate(day.getDate() - 1); }
    return n;
  }
  function examDate() {
    var s = lsGet('exam', '');
    if (s === '-') return null;  // the learner removed the course's default date
    s = s || CFG.examDate || '';
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
  }
  function capDue(t) {
    var ex = examDate(), now = Date.now(); if (!ex || now >= ex.getTime()) return t;
    return Math.min(t, Math.max(now + 10 * 60e3, ex.getTime() - 864e5));
  }
  function daysLeft() { var ex = examDate(); if (!ex) return null; var t = new Date(); t.setHours(0, 0, 0, 0); return Math.round((ex - t) / 864e5); }
  function scorable(q) { return !!(q.options || (q.rubric && q.rubric.length) || (q.accept && q.accept.length)); }

  /* ---------- layout ---------- */
  function navLink(href, id, icon, label, extra) {
    return UI.el('a', { href: root + href, class: pageId === id ? 'active' : '', 'aria-current': pageId === id ? 'page' : null }, UI.el('span', { class: 'num' }, icon), UI.el('span', null, label), extra || null);
  }
  function buildLayout() {
    var page = document.getElementById('page');
    if (!page) return;
    var dark = document.documentElement.getAttribute('data-theme') === 'dark';
    var brand = (onMirror ? (CFG.title_alt || CFG.title) : CFG.title) || T('學習網站', 'Study Site');
    // Narrow screens: the menu slides over the page. Wide screens: it can be hidden to give the page
    // (and its diagrams) more room; the choice is remembered.
    var narrow = window.matchMedia ? window.matchMedia('(max-width: 820px)') : { matches: false };
    if (lsGet('navHidden', false)) document.body.classList.add('nav-hidden');
    var navBtn = UI.el('button', { id: 'navToggle', type: 'button', 'aria-label': T('選單', 'Menu'), title: T('顯示或隱藏選單', 'Show or hide the menu'), 'aria-controls': 'sidenav', onclick: function () {
      if (narrow.matches) { var open = document.body.classList.toggle('nav-open'); navBtn.setAttribute('aria-expanded', open ? 'true' : 'false'); return; }
      var hid = document.body.classList.toggle('nav-hidden'); lsSet('navHidden', hid); navBtn.setAttribute('aria-expanded', hid ? 'false' : 'true');
    } }, '☰');
    navBtn.setAttribute('aria-expanded', !narrow.matches && !document.body.classList.contains('nav-hidden') ? 'true' : 'false');
    var otherLang = onMirror ? CFG.lang : (MIRROR && MIRROR.lang);
    var top = UI.el('header', { class: 'topbar' },
      UI.el('a', { class: 'skip-link', href: '#page' }, T('跳到主要內容', 'Skip to content')),
      navBtn,
      UI.el('a', { class: 'brand', href: root + 'index.html' }, brand, ' ', UI.el('span', null, T('互動學習', 'Interactive Study'))),
      UI.el('div', { class: 'spacer' }),
      MIRROR ? UI.el('a', { id: 'langBtn', class: 'btn small', href: altHref(), hreflang: otherLang, lang: otherLang, 'aria-label': T('切換語言', 'Switch language') + ': ' + langLabel(otherLang, onMirror ? CFG.langLabel : MIRROR.label) }, langLabel(otherLang, onMirror ? CFG.langLabel : MIRROR.label)) : null,
      UI.el('button', { id: 'themeBtn', type: 'button', title: T('切換深色／淺色', 'Toggle dark/light'), onclick: function () {
        var cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', cur); lsSet('theme', cur); location.reload();
      } }, dark ? '☀️' : '🌙', UI.el('span', { class: 'lbl' }, ' ' + (dark ? T('淺色', 'Light') : T('深色', 'Dark'))))
    );
    var side = UI.el('nav', { class: 'sidebar', id: 'sidenav', 'aria-label': T('課程目錄', 'Course contents') });
    side.appendChild(navLink('index.html', 'home', '🏠', T('首頁：怎麼使用這個網站', 'Home: How to Use This Site')));
    if (EXTRA.length) {
      side.appendChild(UI.el('h4', { text: (onMirror ? CFG.extrasHeading_alt : CFG.extrasHeading) || T('重點專區', 'Highlights') }));
      EXTRA.forEach(function (x) { side.appendChild(navLink(x.href, x.id, x.icon || '⭐', nm(x))); });
    }
    side.appendChild(UI.el('h4', { text: T('課程單元', 'Modules') }));
    MODULES.forEach(function (m) {
      var p = moduleProgress(m.id); var pct = p.total ? Math.round(100 * p.done / p.total) : 0;
      side.appendChild(navLink('modules/' + m.id + '.html', m.id, String(m.n), nm(m),
        UI.el('span', { class: 'prog' + (pct === 100 ? ' done' : '') }, p.total ? (pct === 100 ? '✓' : pct + '%') : '')));
    });
    side.appendChild(UI.el('h4', { text: T('複習', 'Review') }));
    side.appendChild(navLink('review.html', 'review', '🃏', T('記憶卡與綜合測驗', 'Flashcards & Mixed Quiz')));
    side.appendChild(navLink('glossary.html', 'glossary', '📖', T('術語表', 'Glossary')));
    if (CFG.roadmap !== false) side.appendChild(navLink('roadmap.html', 'roadmap', '🗺️', T('整門課的地圖', 'Course Map')));
    var layout = UI.el('div', { class: 'layout' });
    var main = UI.el('main', { class: 'content' }); var inner = UI.el('div', { class: 'content-inner' });
    var toc = UI.el('aside', { class: 'toc' });
    page.parentNode.insertBefore(top, page);
    page.parentNode.insertBefore(layout, page);
    inner.appendChild(page); main.appendChild(inner);
    layout.appendChild(side); layout.appendChild(main); layout.appendChild(toc);
    main.addEventListener('click', function () { document.body.classList.remove('nav-open'); navBtn.setAttribute('aria-expanded', 'false'); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && document.body.classList.contains('nav-open')) { document.body.classList.remove('nav-open'); navBtn.setAttribute('aria-expanded', 'false'); navBtn.focus(); } });
    page.setAttribute('tabindex', '-1');
    buildTOC(page, toc);
    buildPager(page);
    inner.appendChild(buildFooter(page));
  }

  /* The notice every page carries: the content is AI-written, so check it, and report what looks wrong. */
  function buildFooter(page) {
    var foot = UI.el('footer', { class: 'site-foot' });
    foot.appendChild(UI.el('p', { text: CFG.aiNotice || T('這個網站是 AI（Claude）根據你的課程資料寫的，可能有錯。重要的數字、日期、公式和引文，請對照標示的出處。', 'This site was written by AI (Claude) from your course materials and can contain mistakes. Check important numbers, dates, formulas and quotations against the cited sources.') }));
    var report = UI.el('button', { class: 'btn small', type: 'button' }, T('⚑ 回報這一頁的問題', '⚑ Report a problem on this page'));
    report.addEventListener('click', function () {
      var hs = UI.$$('h2', page), cur = null;
      hs.forEach(function (h) { if (h.getBoundingClientRect().top < 160) cur = h; });
      var where = cur ? (cur.childNodes[0] ? cur.childNodes[0].textContent.trim() : cur.textContent.trim()) : document.title;
      if (addFlag({ key: 'page:' + (pageId || location.pathname) + '#' + (cur ? cur.id : ''), module: pageId, kind: 'page', text: where })) {
        report.textContent = T('⚑ 已記下，可在複習頁查看', '⚑ Saved. See the review page');
      }
    });
    foot.appendChild(UI.el('p', null, report, ' ', UI.el('a', { href: root + 'review.html#reports' }, T('查看已回報的問題', 'See reported problems'))));
    return foot;
  }

  function buildTOC(page, toc) {
    var hs = UI.$$('h2', page); if (!hs.length) { toc.style.visibility = 'hidden'; return; }
    toc.appendChild(UI.el('div', { class: 'toc-title', text: T('本頁目錄', 'On this page') }));
    var links = [];
    hs.forEach(function (h, i) {
      if (!h.id) h.id = 'sec-' + (i + 1);
      var a = UI.el('a', { href: '#' + h.id }); a.textContent = h.childNodes[0] ? h.childNodes[0].textContent.trim() : h.textContent;
      a.dataset.target = h.id; toc.appendChild(a); links.push(a);
    });
    function onScroll() {
      var y = window.scrollY + 90, cur = null;
      hs.forEach(function (h) { if (h.offsetTop <= y) cur = h.id; });
      links.forEach(function (a) { a.classList.toggle('active', a.dataset.target === cur); });
    }
    window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
    COURSE._tocLinks = links;
  }

  function buildPager(page) {
    var idx = -1; MODULES.forEach(function (m, i) { if (m.id === pageId) idx = i; });
    if (idx < 0) return;
    var pager = UI.el('div', { class: 'pager' });
    var prev = MODULES[idx - 1], next = MODULES[idx + 1], after = CFG.afterLast;
    pager.appendChild(prev ? UI.el('a', { href: prev.id + '.html', class: 'prev' }, UI.el('small', { text: T('← 上一單元', '← Previous') }), modLabel(prev)) : UI.el('span'));
    if (next) pager.appendChild(UI.el('a', { href: next.id + '.html', class: 'next' }, UI.el('small', { text: T('下一單元 →', 'Next →') }), modLabel(next)));
    else if (after) pager.appendChild(UI.el('a', { href: root + after.href, class: 'next' }, UI.el('small', { text: T('最後一步 →', 'Last step →') }), nm(after)));
    else pager.appendChild(UI.el('a', { href: root + 'review.html', class: 'next' }, UI.el('small', { text: T('全部讀完了 →', 'All done →') }), T('記憶卡與綜合測驗', 'Flashcards & Mixed Quiz')));
    page.appendChild(pager);
  }

  /* ---------- section "got it" buttons (module pages, or any page with data-track) ---------- */
  function buildDoneButtons() {
    var html = document.documentElement;
    if (!html.hasAttribute('data-module') && !html.hasAttribute('data-track')) return;
    var page = document.getElementById('page');
    var hs = UI.$$('h2', page); if (!hs.length) return;
    var mine = lsGet('done', {})[pageId] || [];
    var total = lsGet('total', {}); total[pageId] = hs.length; lsSet('total', total);
    hs.forEach(function (h, i) {
      var next = hs[i + 1];
      var bar = UI.el('div', { class: 'done-bar' });
      var btn = UI.el('button', { class: 'done-btn' + (mine.indexOf(h.id) >= 0 ? ' on' : ''), type: 'button' });
      function label() {
        var on = btn.classList.contains('on');
        btn.textContent = on ? T('✓ 這一節我懂了', '✓ Got this section') : T('這一節我懂了？點我標記', 'Got this section? Click to mark');
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      }
      label();
      btn.addEventListener('click', function () {
        btn.classList.toggle('on'); label();
        var d = lsGet('done', {}); var arr = d[pageId] || [];
        if (btn.classList.contains('on')) { if (arr.indexOf(h.id) < 0) arr.push(h.id); noteActivity(); } else arr = arr.filter(function (x) { return x !== h.id; });
        d[pageId] = arr; lsSet('done', d); markToc();
      });
      bar.appendChild(btn);
      if (next) next.parentNode.insertBefore(bar, next); else { var pager = UI.$('.pager', page); if (pager) page.insertBefore(bar, pager); else page.appendChild(bar); }
    });
    function markToc() { var arr = lsGet('done', {})[pageId] || []; (COURSE._tocLinks || []).forEach(function (a) { a.classList.toggle('done', arr.indexOf(a.dataset.target) >= 0); }); }
    markToc();
  }

  /* ---------- glossary term tooltips (hover, keyboard focus or tap; Esc closes) ---------- */
  function buildTerms() {
    var tip = null, owner = null;
    function hide() { if (tip) { tip.remove(); tip = null; } if (owner) { owner.removeAttribute('aria-describedby'); owner = null; } }
    UI.$$('.term').forEach(function (t) {
      t.setAttribute('tabindex', '0');
      function show() {
        hide();
        var en = t.getAttribute('data-en'); var g = COURSE.lookup(en);
        var def = t.getAttribute('data-def') || (g && g.def) || '';
        tip = UI.el('div', { class: 'term-tip', role: 'tooltip', id: 'term-tip' });
        var head = (g && g.term) || t.textContent;
        tip.appendChild(UI.el('b', { text: head }));
        if (en && en.toLowerCase() !== String(head).toLowerCase()) tip.appendChild(UI.el('span', { class: 'tip-en', text: en }));
        if (def) tip.appendChild(UI.el('div', { text: def }));
        document.body.appendChild(tip);
        owner = t; t.setAttribute('aria-describedby', 'term-tip');
        var r = t.getBoundingClientRect(); var tw = tip.offsetWidth;
        var left = Math.min(Math.max(8, r.left + window.scrollX), window.scrollX + document.documentElement.clientWidth - tw - 8);
        tip.style.left = left + 'px'; tip.style.top = (r.bottom + window.scrollY + 6) + 'px';
      }
      t.addEventListener('mouseenter', show); t.addEventListener('mouseleave', hide);
      t.addEventListener('focus', show); t.addEventListener('blur', hide);
      t.addEventListener('keydown', function (e) { if (e.key === 'Escape') hide(); });
    });
  }

  /* ---------- "report a problem" ----------
   * The site is written by AI from the learner's materials and can be wrong. Learners flag a question,
   * a card or a section; the review page lists the reports and turns them into a message for Claude Code.
   */
  function plain(html) {
    // DOMParser documents are inert: nothing in them loads or runs.
    var doc = new DOMParser().parseFromString('<body>' + (html || ''), 'text/html');
    return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
  }
  function flags() { return lsGet('flags', []).filter(function (f) { return f && typeof f === 'object' && typeof f.key === 'string'; }); }
  function isFlagged(key) { return flags().some(function (f) { return f.key === key; }); }
  function addFlag(f) {
    var note = window.prompt(T('哪裡有問題？（例如：答案錯了、和講義不一樣、說明看不懂）', 'What is wrong? (for example: wrong answer, differs from the slides, explanation unclear)'), '');
    if (note === null) return false;
    f.note = note.trim().slice(0, 500); f.time = new Date().toISOString();
    var list = flags().filter(function (x) { return x.key !== f.key; }); list.push(f); lsSet('flags', list);
    return true;
  }
  function flagButton(f) {
    var b = UI.el('button', { class: 'flag-btn', type: 'button', title: T('回報這一題有問題', 'Report a problem with this item') }, UI.el('span', { 'aria-hidden': 'true', text: '⚑' }), UI.el('span', { class: 'sr-only', text: T('回報問題', 'Report a problem') }));
    function paint() { var on = isFlagged(f.key); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }
    b.addEventListener('click', function (e) { e.stopPropagation(); if (addFlag(f)) paint(); });
    paint();
    return b;
  }
  COURSE.flags = flags;

  /* ---------- quiz ----------
   * Options are shuffled at render time so the right answer does not sit in the same slot.
   * A question is left unshuffled if q.noShuffle is set, or its explanation names an option by letter.
   * Scoring: only the first answer each time a question is shown counts ("Try again" changes nothing),
   * and the first answer ever is kept as the learner's first-try result. Each question also has a
   * Leitner box, so the review page brings missed questions back (right away, then 1, 3, 7, 21, 60 days).
   */
  var LETTER_REF = /(排除|選項|答案是?)\s*[A-F]\b|(選項|答案)\s*[A-F]\s*[、和與]\s*[A-F]\b|\b[A-F]\s*(才?正確|錯誤|不對)|\b(option|answer|choice|eliminate|rule out)\s+[A-F]\b|\b[A-F]\s+(is|was)\s+(correct|wrong|right|incorrect)\b|(^|[^A-Za-z0-9_|\\])\([A-F]\)/i;
  var Q_INTERVAL = [0, 864e5, 3 * 864e5, 7 * 864e5, 21 * 864e5, 60 * 864e5];
  function maybeShuffle(q) {
    if (!q.options || q.noShuffle || CFG.shuffleQuiz === false) return q;
    if (LETTER_REF.test(String(q.explain || '') + ' ' + (q.why || []).join(' '))) return q;
    var idx = q.options.map(function (_, i) { return i; });
    for (var i = idx.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = idx[i]; idx[i] = idx[j]; idx[j] = t; }
    var c = {}; for (var k in q) c[k] = q[k];
    c.options = idx.map(function (n) { return q.options[n]; });
    if (q.why) c.why = idx.map(function (n) { return q.why[n]; });
    c.answer = idx.indexOf(q.answer);
    return c;
  }
  function quizLog() {  // drop entries that are not objects (a damaged or hand-edited backup)
    var log = lsGet('quizlog', {}), out = {};
    Object.keys(log).forEach(function (k) { var e = log[k]; if (e && typeof e === 'object' && !Array.isArray(e)) { e.t = +e.t || 0; e.b = +e.b || 0; out[k] = e; } });
    return out;
  }
  (function migrateOldScores() {  // sites made before the quiz log kept only the last result per question
    var old = lsGet('quiz', null); if (!old || lsGet('quizlog', null)) return;
    var log = {};
    Object.keys(old).forEach(function (k) { var v = old[k] ? 1 : 0; log[k] = { f: v, last: v, n: 1, b: v, t: 0, m: k.indexOf(':') > 0 ? k.split(':')[0] : undefined }; });
    lsSet('quizlog', log);
  })();
  function recordAnswer(q, score) {  // score: 1 right, 0 wrong, or a fraction for a self-checked open question
    var log = quizLog(), e = log[q.key];
    if (!e || typeof e !== 'object') e = { n: 0, b: 0 };
    if (e.f == null && q.set !== 'pre') e.f = score;  // a pretest is meant to be missed; it is not the first try
    e.n++; e.last = score; e.m = q.module;
    if (score < 1 && q.set !== 'pre') e.w = (+e.w || 0) + 1;  // times missed: the review page groups these by objective
    e.b = score >= 1 ? Math.min(Q_INTERVAL.length - 1, (e.b || 0) + 1) : 0;
    e.t = capDue(Date.now() + Q_INTERVAL[e.b]);
    log[q.key] = e; lsSet('quizlog', log); noteActivity();
    var s = lsGet('quiz', {}); s[q.key] = score >= 1 ? 1 : 0; lsSet('quiz', s);  // last result, kept for older pages
  }
  COURSE.quizLog = quizLog;
  // The learner says a typed answer the list did not expect was right: rewrite the last result.
  function markRight(q) {
    var log = quizLog(), e = log[q.key]; if (!e) return;
    if (e.f === 0 && e.n === 1) e.f = 1;
    if (e.last < 1 && e.w) e.w--;
    e.last = 1; e.b = Math.min(Q_INTERVAL.length - 1, (e.b || 0) + 1); e.t = capDue(Date.now() + Q_INTERVAL[e.b]);
    log[q.key] = e; lsSet('quizlog', log);
    var s = lsGet('quiz', {}); s[q.key] = 1; lsSet('quiz', s);
  }
  function norm(s) {
    s = String(s == null ? '' : s);
    try { s = s.normalize('NFKC'); } catch (e) {}
    return s.toLowerCase().replace(/<[^>]*>/g, '').replace(/[\s　]+/g, ' ').replace(/^[\s"'“”「」]+|[\s"'“”「」.。!！?？,，;；:：]+$/g, '').trim();
  }
  function editDistance(a, b) {
    if (Math.abs(a.length - b.length) > 1) return 2;
    var pp = [], prev = [], cur, i, j;  // edit distance, counting two swapped letters as one edit
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      cur = [i];
      for (j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], pp[j - 2] + 1);
      }
      pp = prev; prev = cur;
    }
    return prev[b.length];
  }
  // 1: right, 2: right apart from one typo, 0: wrong.
  function matchBlank(v, q) {
    var a = norm(v), num = parseFloat(a.replace(/,/g, '')), typo = false;
    for (var i = 0; i < q.accept.length; i++) {
      var want = norm(q.accept[i]);
      if (a === want) return 1;
      var wn = parseFloat(want.replace(/,/g, ''));
      if (/^-?[\d.,]+%?$/.test(a) && /^-?[\d.,]+%?$/.test(want) && !isNaN(num) && !isNaN(wn) && Math.abs(num - wn) <= (+q.tol || 0)) return 1;
      if (!q.exact && want.length >= 5 && !/^-?[\d.,]+$/.test(want) && editDistance(a, want) <= 1) typo = true;
    }
    return typo ? 2 : 0;
  }
  COURSE.matchBlank = matchBlank;
  function mark(score) { return score >= 1 ? '✓' : score > 0 ? Math.round(score * 100) + '%' : '✗'; }
  function srcHtml(src) { return src ? '<p class="src-line">' + T('出處：', 'Source: ') + '<span class="src">' + src + '</span></p>' : ''; }
  function renderQuizItem(q, n) {
    q = maybeShuffle(q);
    var item = UI.el('div', { class: 'quiz-item' });
    var head = UI.el('div', { class: 'q-head' }, UI.el('div', { class: 'q', html: (n ? n + '. ' : '') + q.q }),
      flagButton({ key: q.key, module: q.module, kind: 'quiz', text: plain(q.q).slice(0, 240) }));
    item.appendChild(head);
    var counted = false;
    function done(score) {
      if (counted) return; counted = true;
      recordAnswer(q, score);
      item.dispatchEvent(new CustomEvent('answered', { bubbles: true }));
    }
    var log = quizLog()[q.key];
    if (q.options && q.options.length) {
      var opts = UI.el('div', { class: 'opts', role: 'group', 'aria-label': T('選項', 'Options') });
      var exp = UI.el('div', { class: 'explain', role: 'status', 'aria-live': 'polite' });
      q.options.forEach(function (o, i) {
        var b = UI.el('button', { class: 'opt', type: 'button', html: String.fromCharCode(65 + i) + '. ' + o });
        b.addEventListener('click', function () {
          var ok = i === q.answer;
          UI.$$('.opt', opts).forEach(function (x, j) {
            x.disabled = true;
            if (j === q.answer) { x.classList.add('correct'); x.appendChild(UI.el('span', { class: 'sr-only', text: T('（正確答案）', ' (correct answer)') })); }
          });
          if (!ok) { b.classList.add('wrong'); b.appendChild(UI.el('span', { class: 'sr-only', text: T('（你的答案）', ' (your answer)') })); }
          var why = (q.why && q.why[i]) ? '<p>' + q.why[i] + '</p>' : '';
          var whyRight = (!ok && q.why && q.why[q.answer]) ? '<p>' + q.why[q.answer] + '</p>' : '';
          exp.innerHTML = '<span class="verdict ' + (ok ? 'ok' : 'no') + '">' + (ok ? T('答對了！', 'Correct!') : T('再想想：正確答案是 {x}', 'Not quite. The answer is {x}', { x: String.fromCharCode(65 + q.answer) })) + '</span>' + why + whyRight + (q.explain ? '<p>' + q.explain + '</p>' : '') + srcHtml(q.src);
          item.classList.add('answered');
          done(ok ? 1 : 0);
          typeset(exp);
          exp.appendChild(UI.el('button', { class: 'btn small', type: 'button', style: 'margin-top:8px', onclick: function () {
            item.classList.remove('answered'); exp.innerHTML = '';
            UI.$$('.opt', opts).forEach(function (x) { x.disabled = false; x.classList.remove('correct', 'wrong'); UI.$$('.sr-only', x).forEach(function (s) { s.remove(); }); });
            UI.$('.opt', opts).focus();
          } }, T('重新作答（不重新計分）', 'Try again (not scored)')));
        });
        opts.appendChild(b);
      });
      if (q.hint) item.appendChild(UI.el('details', { class: 'hint' }, UI.el('summary', { text: T('提示', 'Hint') }), UI.el('div', { html: q.hint })));
      item.appendChild(opts); item.appendChild(exp);
    } else if (q.accept && q.accept.length) {
      // Typed answer (recall, not recognition): accept lists the right answers; small typos in longer
      // words are forgiven; a number in accept also matches within tol.
      var inp = UI.el('input', { type: 'text', class: 'blank-in', autocomplete: 'off', spellcheck: 'false', 'aria-label': T('你的答案', 'Your answer') });
      var chk = UI.el('button', { class: 'btn small primary', type: 'button' }, T('對答案', 'Check'));
      var bexp = UI.el('div', { class: 'explain', role: 'status', 'aria-live': 'polite' });
      var check = function () {
        var v = inp.value; if (!norm(v)) { inp.focus(); return; }
        var r = matchBlank(v, q);
        inp.disabled = true; chk.disabled = true; item.classList.add('answered');
        inp.classList.add(r ? 'correct' : 'wrong');
        var ans = '<b>' + q.accept[0] + '</b>' + (q.accept.length > 1 ? T('（也接受：{a}）', ' (also accepted: {a})', { a: q.accept.slice(1).join(T('、', ', ')) }) : '');
        bexp.innerHTML = '<span class="verdict ' + (r ? 'ok' : 'no') + '">' + (r === 2 ? T('答對了！注意拼字：', 'Correct! Check the spelling: ') + ans : r ? T('答對了！', 'Correct!') : T('再想想：答案是 ', 'Not quite. The answer is ') + ans) + '</span>' + (q.explain ? '<p>' + q.explain + '</p>' : '') + srcHtml(q.src);
        done(r ? 1 : 0);
        typeset(bexp);
        if (!r) bexp.appendChild(UI.el('button', { class: 'btn small', type: 'button', style: 'margin-top:8px', onclick: function () {
          markRight(q); this.remove(); inp.classList.remove('wrong'); inp.classList.add('correct');
          item.dispatchEvent(new CustomEvent('answered', { bubbles: true }));
          bexp.appendChild(UI.el('p', { class: 'muted', text: T('已改記為答對。如果答案清單漏了這種寫法，可以按 ⚑ 回報。', 'Counted as right. If the answer list is missing this wording, report it with ⚑.') }));
        } }, T('我的答案意思一樣，算我對', 'My answer means the same: count it')));
      };
      chk.onclick = check;
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); check(); } });
      if (q.hint) item.appendChild(UI.el('details', { class: 'hint' }, UI.el('summary', { text: T('提示', 'Hint') }), UI.el('div', { html: q.hint })));
      item.appendChild(UI.el('div', { class: 'blank-row' }, inp, chk)); item.appendChild(bexp);
    } else {
      var ma = UI.el('div', { class: 'model-answer', html: '<b>' + T('參考答案：', 'Model answer: ') + '</b>' + (q.answer || '') + (q.explain ? '<p>' + q.explain + '</p>' : '') + srcHtml(q.src) });
      var rb = UI.el('button', { class: 'btn small reveal', type: 'button', 'aria-expanded': 'false', onclick: function () {
        var on = item.classList.toggle('shown'); rb.setAttribute('aria-expanded', on ? 'true' : 'false'); typeset(ma);
      } }, T('先自己想，再點我看參考答案', 'Think first, then click to see the model answer'));
      if (q.rubric && q.rubric.length) {
        var rub = UI.el('fieldset', { class: 'rubric' }, UI.el('legend', { text: T('對照參考答案：你的回答包含了哪幾點？', 'Compare with the model answer: which points did your answer include?') }));
        var boxes = q.rubric.map(function (r) { var c = UI.el('input', { type: 'checkbox' }); rub.appendChild(UI.el('label', null, c, UI.el('span', { html: ' ' + r }))); return c; });
        var res = UI.el('span', { class: 'quiz-score', role: 'status' });
        rub.appendChild(UI.el('div', null, UI.el('button', { class: 'btn small', type: 'button', onclick: function () {
          var got = boxes.filter(function (c) { return c.checked; }).length;
          var first = !counted; done(got / boxes.length);
          res.textContent = first ? T('記下了：{got} / {n} 點', 'Saved: {got} of {n} points', { got: got, n: boxes.length }) : T('這次只記第一次自評', 'Only your first self-check is saved this time');
        } }, T('記下自評', 'Save my self-check')), ' ', res));
        ma.appendChild(rub);
      }
      item.appendChild(rb); item.appendChild(ma);
    }
    if (log) item.appendChild(UI.el('div', { class: 'quiz-score', text: T('第一次作答：{first} · 最近一次：{last}', 'First try: {first} · Last: {last}', { first: mark(log.f), last: mark(log.last) }) }));
    return item;
  }
  COURSE.renderQuizItem = renderQuizItem;
  COURSE.clearQuizScores = function (keys) {
    var s = lsGet('quiz', {}), log = quizLog();
    keys.forEach(function (k) { delete s[k]; delete log[k]; });
    lsSet('quiz', s); lsSet('quizlog', log);
  };
  COURSE.quizScores = function () { return lsGet('quiz', {}); };
  function quizSummary(items) {
    var log = quizLog(), tried = 0, sum = 0;
    items.forEach(function (q) { var e = log[q.key]; if (q.set !== 'pre' && e && typeof e.f === 'number') { tried++; sum += e.f; } });
    return { tried: tried, total: items.length, score: Math.round(sum * 10) / 10 };
  }
  function buildQuizzes() {
    UI.$$('.quiz').forEach(function (box) {
      var set = box.getAttribute('data-set'); var mod = box.getAttribute('data-module') || pageId;
      var items = COURSE.quiz.filter(function (q) { return (mod === '*' || q.module === mod) && (set ? String(q.set) === set : q.set !== 'pre'); });
      if (!items.length) return;
      if (set === 'pre') box.appendChild(UI.el('p', { class: 'pretest-note', text: T('先試試看，答錯沒關係：這幾題是讓你知道這一課要注意什麼。讀完後再回來做一次。', 'Try these before reading. Wrong answers are fine: they show what to watch for in this lesson. Come back after reading and try again.') }));
      items.forEach(function (q, i) { box.appendChild(renderQuizItem(q, items.length > 1 ? i + 1 : 0)); });
      if (items.length > 1) {
        var sum = UI.el('div', { class: 'quiz-summary', role: 'status' });
        var paint = function () {
          var s = quizSummary(items);
          sum.textContent = s.tried ? T('第一次作答成績：{score} / {tried}（共 {total} 題）', 'First-try score: {score} / {tried} ({total} questions)', s) : '';
        };
        box.addEventListener('answered', paint); paint();
        box.appendChild(sum);
      }
    });
  }

  /* ---------- learning objectives and prerequisites ----------
   * data file: objectives: [{ id: 'o1', text: '...' }]; quiz items: obj: 'o1' (or ['o1', 'o2']).
   * course.js module: prereq: ['m01'] adds a "before this" box that shows how the learner did there.
   */
  function objectiveStatus(id) {
    var d = COURSE.data[id]; if (!d || !d.objectives) return [];
    var log = quizLog();
    return d.objectives.map(function (o) {
      var qs = COURSE.quiz.filter(function (q) { return q.module === id && q.set !== 'pre' && scorable(q) && [].concat(q.obj || []).indexOf(o.id) >= 0; });
      var tried = qs.filter(function (q) { return log[q.key]; });
      var avg = tried.length ? tried.reduce(function (a, q) { return a + (+log[q.key].last || 0); }, 0) / tried.length : 0;
      var state = !qs.length ? 'none' : tried.length < qs.length ? 'todo' : avg >= 0.8 ? 'ok' : 'weak';
      return { id: o.id, text: o.text, module: id, state: state, n: qs.length, tried: tried.length };
    });
  }
  COURSE.objectiveStatus = objectiveStatus;
  var OBJ_LABEL = function (s) {
    return s === 'ok' ? T('✓ 掌握了', '✓ solid') : s === 'weak' ? T('再複習', 'review again') : s === 'todo' ? T('還沒測完', 'not tested yet') : '';
  };
  function buildObjectives() {
    var box = UI.$('.objectives'); if (!box || !COURSE.data[pageId] || !COURSE.data[pageId].objectives) return;
    var ul = UI.$('ul', box) || box.appendChild(UI.el('ul'));
    function paint() {
      ul.innerHTML = '';
      objectiveStatus(pageId).forEach(function (o) {
        ul.appendChild(UI.el('li', null, UI.el('span', { html: o.text }), o.state !== 'none' ? UI.el('span', { class: 'obj-state ' + o.state, text: OBJ_LABEL(o.state) }) : null));
      });
      typeset(ul);
    }
    paint();
    document.addEventListener('answered', paint);
  }
  function buildPrereq() {
    var m = null; MODULES.forEach(function (x) { if (x.id === pageId) m = x; });
    if (!m || !m.prereq || !m.prereq.length) return;
    var page = document.getElementById('page'), hero = UI.$('.module-hero', page);
    var log = quizLog();
    var box = UI.el('div', { class: 'box prereq' }, UI.el('b', { text: T('先備知識：', 'Before this: ') }));
    [].concat(m.prereq).forEach(function (id, i) {
      var h = hrefFor(id); if (i) box.appendChild(document.createTextNode(T('、', ', ')));
      box.appendChild(h ? UI.el('a', { href: root + h, text: displayName(id) }) : document.createTextNode(displayName(id)));
      var tried = 0, sum = 0; Object.keys(log).forEach(function (k) { if (log[k].m === id && log[k].f != null) { tried++; sum += log[k].f; } });
      if (tried) box.appendChild(UI.el('span', { class: 'muted', text: T('（那一課第一次作答 {s}/{n}）', ' (first try there: {s}/{n})', { s: Math.round(sum * 10) / 10, n: tried }) }));
    });
    page.insertBefore(box, hero ? hero.nextSibling : page.firstChild);
  }

  /* ---------- flashcards (Leitner boxes: 10 min, 1 d, 3 d, 7 d, 21 d). Keys: Space flips, 1 = not yet, 2 = got it ---------- */
  COURSE.flashcards = function (container, cards) {
    container = typeof container === 'string' ? UI.$(container) : container;
    var state = lsGet('cards', {});
    function box(c) { return (state[c.key] && state[c.key].b) || 0; }
    function due(c) { var s = state[c.key]; return !s || !s.t || s.t <= Date.now(); }
    var INTERVAL = [0, 10 * 60e3, 864e5, 3 * 864e5, 7 * 864e5, 21 * 864e5];
    var queue = [];
    function rebuild() { queue = cards.filter(due); queue.sort(function (a, b) { return box(a) - box(b) || Math.random() - 0.5; }); }
    rebuild();
    container.innerHTML = '';
    var wrap = UI.el('div', { class: 'fc-wrap' });
    var card = UI.el('div', { class: 'fc-card', tabindex: '0', role: 'button', 'aria-label': T('記憶卡：按空白鍵翻面', 'Flashcard: press Space to flip') });
    var inner = UI.el('div', { class: 'fc-inner' }); var front = UI.el('div', { class: 'fc-face front', 'aria-live': 'polite' }); var back = UI.el('div', { class: 'fc-face back', 'aria-hidden': 'true' });
    inner.appendChild(front); inner.appendChild(back); card.appendChild(inner);
    var ctr = UI.el('div', { class: 'fc-controls' });
    var stats = UI.el('div', { class: 'fc-stats', role: 'status' });
    var cur = null, flagSlot = UI.el('span');
    function flip(on) {
      card.classList.toggle('flip', on);
      var f = card.classList.contains('flip');
      front.setAttribute('aria-hidden', f ? 'true' : 'false'); back.setAttribute('aria-hidden', f ? 'false' : 'true');
      back.setAttribute('aria-live', f ? 'polite' : 'off');
    }
    function show() {
      flip(false);
      flagSlot.innerHTML = '';
      if (!queue.length) { front.innerHTML = '<div class="fc-main">' + T('🎉 今天到期的卡片都複習完了', '🎉 All cards due today are done') + '</div><div class="fc-sub">' + T('可以按「全部重來」再刷一輪', 'Press Start over to go through them again') + '</div>'; back.innerHTML = ''; cur = null; }
      else {
        cur = queue[0];
        front.innerHTML = '<span class="fc-tag">' + displayName(cur.module) + '</span><div class="fc-main">' + cur.front + '</div>' + (cur.hint ? '<div class="fc-sub">' + cur.hint + '</div>' : '') + '<div class="fc-sub" style="font-size:13px;margin-top:14px">' + T('點卡片翻面', 'Click the card to flip') + '</div>';
        back.innerHTML = '<div>' + cur.back + '</div>' + (cur.src ? '<div class="fc-sub"><span class="src">' + cur.src + '</span></div>' : '');
        typeset(front); typeset(back);
        if (!cur.mine) flagSlot.appendChild(flagButton({ key: 'card:' + cur.key, module: cur.module, kind: 'card', text: plain(cur.front).slice(0, 240) }));
      }
      var learned = cards.filter(function (c) { return box(c) >= 3; }).length;
      stats.textContent = T('剩下 {due} 張到期 · 已熟悉 {n} / {total} 張', '{due} due · {n} / {total} learned', { due: queue.length, n: learned, total: cards.length });
    }
    function grade(ok) {
      if (!cur) return;
      var b = ok ? Math.min(5, box(cur) + 1) : 0;
      state[cur.key] = { b: b, t: capDue(Date.now() + INTERVAL[b]) }; lsSet('cards', state); noteActivity();
      queue.shift(); if (!ok) queue.splice(Math.min(3, queue.length), 0, cur);
      show();
    }
    card.addEventListener('click', function () { flip(); });
    wrap.addEventListener('keydown', function (e) {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if ((e.key === ' ' || e.key === 'Enter') && e.target === card) { e.preventDefault(); flip(); }
      else if (e.key === '1') grade(false);
      else if (e.key === '2') grade(true);
    });
    ctr.appendChild(UI.el('button', { class: 'btn again', type: 'button', title: T('快捷鍵 1', 'Shortcut: 1'), onclick: function () { grade(false); } }, T('😵 還不熟', '😵 Not yet')));
    ctr.appendChild(UI.el('button', { class: 'btn good', type: 'button', title: T('快捷鍵 2', 'Shortcut: 2'), onclick: function () { grade(true); } }, T('😎 記得了', '😎 Got it')));
    ctr.appendChild(UI.el('button', { class: 'btn', type: 'button', onclick: function () { if (!window.confirm(T('要讓這個範圍的 {n} 張卡片全部重新到期嗎？目前的複習間隔會重設。', 'Make all {n} cards in this scope due again? Their review spacing is reset.', { n: cards.length }))) return; cards.forEach(function (c) { if (state[c.key]) state[c.key].t = 0; }); lsSet('cards', state); rebuild(); show(); } }, T('🔁 全部重來', '🔁 Start over')));
    ctr.appendChild(flagSlot);
    wrap.appendChild(card); wrap.appendChild(ctr); wrap.appendChild(stats); container.appendChild(wrap);
    show();
  };
  function buildFlashcards() {
    UI.$$('.flashcards').forEach(function (box) {
      var mod = box.getAttribute('data-module') || pageId;
      var cards = COURSE.cards.filter(function (c) { return mod === '*' || c.module === mod; });
      if (cards.length) COURSE.flashcards(box, cards);
    });
  }

  /* ---------- stepper. A step with class "try" hides its worked answer until the learner has tried it (fading). ---------- */
  function buildSteppers() {
    UI.$$('.stepper').forEach(function (st) {
      var steps = UI.$$('.step', st); if (!steps.length) return; var i = 0;
      steps.forEach(function (s) {
        if (!s.classList.contains('try')) return;
        var btn = UI.el('button', { class: 'btn small try-btn', type: 'button', 'aria-expanded': 'false' }, T('先自己做這一步，再點我看解法', 'Do this step yourself first, then click to see it worked out'));
        btn.addEventListener('click', function () { s.classList.add('revealed'); btn.setAttribute('aria-expanded', 'true'); btn.remove(); typeset(s); });
        var prompt = UI.$('.try-prompt', s);
        if (prompt) prompt.parentNode.insertBefore(btn, prompt.nextSibling); else s.insertBefore(btn, s.firstChild);
      });
      var nav = UI.el('div', { class: 'steps-nav' });
      var prev = UI.el('button', { class: 'btn small', type: 'button' }, T('← 上一步', '← Back')), next = UI.el('button', { class: 'btn small primary', type: 'button' }, T('下一步 →', 'Next →')), ctr = UI.el('span', { class: 'counter', 'aria-live': 'polite' });
      function go(k) { i = Math.max(0, Math.min(steps.length - 1, k)); steps.forEach(function (s, j) { s.classList.toggle('on', j === i); }); ctr.textContent = T('步驟 {i} / {n}', 'Step {i} / {n}', { i: i + 1, n: steps.length }); prev.disabled = i === 0; next.disabled = i === steps.length - 1; st.dispatchEvent(new CustomEvent('step', { detail: i })); }
      prev.onclick = function () { go(i - 1); }; next.onclick = function () { go(i + 1); };
      nav.appendChild(prev); nav.appendChild(next); nav.appendChild(ctr); st.appendChild(nav); go(0);
    });
  }

  /* ---------- code walkthrough (data-lang="python" gets light highlighting; other languages are plain) ---------- */
  var PY_KW = /\b(def|class|return|if|elif|else|for|while|in|not|and|or|import|from|as|with|try|except|finally|raise|lambda|yield|None|True|False|is|pass|break|continue|global|assert|async|await)\b/g;
  function escapeHtml(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function hlPlain(s) { return escapeHtml(s).replace(PY_KW, '<span class="py-kw">$1</span>').replace(/\b(\d+\.?\d*)\b/g, '<span class="py-num">$1</span>').replace(/\b([A-Za-z_]\w*)(?=\()/g, '<span class="py-fn">$1</span>'); }
  function hlPy(line) {
    var out = '', re = /(#.*$)|("""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')/g, m, last = 0;
    while ((m = re.exec(line))) {
      out += hlPlain(line.slice(last, m.index));
      out += m[1] ? '<span class="py-com">' + escapeHtml(m[1]) + '</span>' : '<span class="py-str">' + escapeHtml(m[2]) + '</span>';
      last = re.lastIndex;
    }
    return out + hlPlain(line.slice(last));
  }
  function parseLines(spec) { var set = []; String(spec).split(',').forEach(function (p) { var ab = p.split('-').map(function (x) { return parseInt(x, 10); }); var a = ab[0], b = ab[1] || ab[0]; for (var k = a; k <= b; k++) set.push(k); }); return set; }
  function buildCodewalks() {
    UI.$$('.codewalk').forEach(function (cw) {
      var pre = UI.$('pre', cw); if (!pre) return; var code = UI.$('code', pre) || pre;
      var start = parseInt(cw.getAttribute('data-start') || '1', 10);
      var raw = code.textContent.replace(/^\n/, '').replace(/\s+$/, '');
      var lang = cw.getAttribute('data-lang') || 'python';
      code.innerHTML = raw.split('\n').map(function (l, i) { return '<span class="ln" data-n="' + (start + i) + '">' + (lang === 'python' ? hlPy(l) : escapeHtml(l)) + (l ? '' : ' ') + '</span>'; }).join('');
      pre.classList.add('cw-code');
      var file = cw.getAttribute('data-file'); if (file) pre.insertBefore(UI.el('div', { class: 'cw-file', text: '📄 ' + file }), pre.firstChild);
      var notes = UI.$$('ol.cw-notes > li', cw);
      notes.forEach(function (li) {
        li.addEventListener('click', function () {
          notes.forEach(function (x) { x.classList.remove('active'); }); li.classList.add('active');
          var want = parseLines(li.getAttribute('data-lines')), first = null;
          UI.$$('.ln', code).forEach(function (ln) { var on = want.indexOf(parseInt(ln.getAttribute('data-n'), 10)) >= 0; ln.classList.toggle('hl', on); if (on && !first) first = ln; });
          if (first) pre.scrollTop = first.offsetTop - pre.offsetTop - 40;
        });
      });
    });
  }

  /* ---------- math & diagrams ---------- */
  function typeset(el) {
    if (window.renderMathInElement) {
      try { window.renderMathInElement(el || document.body, { delimiters: [{ left: '$$', right: '$$', display: true }, { left: '\\[', right: '\\]', display: true }, { left: '\\(', right: '\\)', display: false }], throwOnError: false, ignoredClasses: ['codewalk', 'no-math'] }); } catch (e) { console.warn(e); }
    }
  }
  COURSE.typeset = typeset;
  var mermaidReady = false;
  function mermaidInit() {
    if (mermaidReady || !window.mermaid) return !!window.mermaid;
    var dark = document.documentElement.getAttribute('data-theme') === 'dark';
    window.mermaid.initialize({ startOnLoad: false, theme: dark ? 'dark' : 'neutral', securityLevel: 'strict', fontFamily: 'system-ui, sans-serif', flowchart: { htmlLabels: true, curve: 'basis' } });
    mermaidReady = true;
    return true;
  }
  // Mermaid is 3 MB; load it only on a page that draws a diagram, so other pages (and their quizzes)
  // do not wait for it. Pages built before this still load it from <head>; then it is already here.
  var mermaidQueue = null;
  function withMermaid(cb) {
    var run = function () { try { mermaidInit(); cb(); } catch (e) { console.warn(e); } };
    if (window.mermaid) { run(); return; }
    if (mermaidQueue) { mermaidQueue.push(run); return; }
    mermaidQueue = [run];
    var s = document.createElement('script');
    s.src = aroot + 'assets/vendor/mermaid.min.js';
    s.onload = function () { var q = mermaidQueue; mermaidQueue = []; q.forEach(function (f) { f(); }); };
    s.onerror = function () { mermaidQueue = []; };  // no vendor files: diagrams stay as text
    document.head.appendChild(s);
  }
  function buildMermaid() {
    var nodes = UI.$$('.mermaid');  // only the diagrams on the page now; the objective map runs its own
    if (!nodes.length) return;
    withMermaid(function () { window.mermaid.run({ nodes: nodes }); });
  }

  /* ---------- objective map on the course map page ----------
   * Every objective of every module, grouped by module, coloured by how the learner is doing on its
   * questions. Arrows come from "needs" in the data files: { id: 'o3', text: '...', needs: ['o1', 'ch1.o2'] }.
   */
  function buildObjectiveMap() {
    var page = document.getElementById('page');
    if (!page || document.documentElement.getAttribute('data-page') !== 'roadmap') return;
    COURSE.loadAll(function () {
      var groups = [];
      MODULES.forEach(function (m) { var st = objectiveStatus(m.data || m.id); if (st.length) groups.push({ m: m, st: st }); });
      if (!groups.length) return;
      var nodeId = function (mod, obj) { return ('n_' + mod + '_' + obj).replace(/[^A-Za-z0-9_]/g, '_'); };
      var label = function (html) {
        var t = plain(html); if (t.length > 110) t = t.slice(0, 109) + '…';
        t = t.replace(/"/g, '#quot;').replace(/[<>{}\[\]|`]/g, ' ');
        var out = [], line = '';
        t.split(/\s+/).forEach(function (w) { if (line && (line + ' ' + w).length > 32) { out.push(line); line = w; } else line = line ? line + ' ' + w : w; });
        if (line) out.push(line);
        return out.join('<br/>');
      };
      // One small diagram per module, stacked down the page (a single diagram for the whole course gets
      // too wide to read). An objective from another module that one here needs is a dotted grey box.
      var texts = {};
      groups.forEach(function (g) { g.st.forEach(function (o) { texts[(g.m.data || g.m.id) + '.' + o.id] = o.text; }); });
      page.appendChild(UI.el('h2', { id: 'objective-map', text: T('學習目標地圖', 'Objective Map') }));
      page.appendChild(UI.el('p', { class: 'muted', text: T('每一格是一個學習目標，顏色依你在相關題目的表現：綠色＝掌握了，紅色＝再複習，虛線＝還沒測完，灰色點線＝其他章節的目標。箭頭表示「先學這個」。', 'Each box is a learning objective, coloured by how you did on its questions: green = solid, red = review again, dashed = not tested yet, grey dotted = an objective from another module. Arrows mean "learn this first".') }));
      var pres = [];
      groups.forEach(function (g) {
        var mod = g.m.data || g.m.id, lines = ['flowchart LR'], ext = {};
        g.st.forEach(function (o) { lines.push('  ' + nodeId(mod, o.id) + '["' + label(o.text) + '"]:::' + (o.state === 'none' ? 'todo' : o.state)); });
        ((COURSE.data[mod] || {}).objectives || []).forEach(function (o) {
          [].concat(o.needs || []).forEach(function (n) {
            var ref = String(n).indexOf('.') > 0 ? String(n) : mod + '.' + n;
            if (!texts[ref]) return;
            var from = ref.split('.')[0], fid = nodeId(from, ref.split('.').slice(1).join('.'));
            if (from !== mod && !ext[fid]) { ext[fid] = 1; lines.push('  ' + fid + '["' + label(displayName(from) + ': ' + texts[ref]) + '"]:::ext'); }
            lines.push('  ' + fid + ' --> ' + nodeId(mod, o.id));
          });
        });
        lines.push('  classDef ok fill:#1f7a4d,color:#fff,stroke:#1f7a4d', '  classDef weak fill:#b3412e,color:#fff,stroke:#b3412e',
                   '  classDef todo fill:transparent,stroke:#888,stroke-dasharray:4 3', '  classDef ext fill:transparent,color:#888,stroke:#888,stroke-dasharray:1 3');
        page.appendChild(UI.el('h3', { text: plain(modLabel(g.m)) }));
        var box = UI.el('div', { class: 'objective-map' }), pre = UI.el('pre', { class: 'mermaid' });
        pre.textContent = lines.join('\n'); box.appendChild(pre); page.appendChild(box); pres.push(pre);
      });
      // Shrink a diagram to the page width only while its text stays readable; otherwise keep its
      // natural size and let the box scroll sideways.
      withMermaid(function () {
        Promise.resolve(window.mermaid.run({ nodes: pres })).then(function () {
          pres.forEach(function (pre) {
            var svg = pre.querySelector('svg'), vb = svg && svg.viewBox && svg.viewBox.baseVal;
            if (vb && vb.width > pre.clientWidth * 1.4) { svg.style.maxWidth = 'none'; svg.setAttribute('width', Math.ceil(vb.width)); svg.setAttribute('height', Math.ceil(vb.height)); }
          });
        });
      });
    });
  }

  /* ---------- built-in pages: home module grid, glossary, review ---------- */
  /* Home page "Today" panel: streak, what is due, where to continue, days to the exam. */
  function buildToday(grid) {
    var page = document.getElementById('page'); if (!page || UI.$('.today', page)) return;
    var hero = UI.$('.module-hero', page);
    var box = UI.el('section', { class: 'today', 'aria-labelledby': 'todayH' });
    if (hero && hero.parentNode === page) page.insertBefore(box, hero.nextSibling); else grid.parentNode.insertBefore(box, grid);
    function paint() {
      box.innerHTML = '';
      box.appendChild(UI.el('h2', { id: 'todayH', text: T('今天', 'Today') }));
      var list = UI.el('ul', { class: 'today-list' });
      var s = streak(), days = lsGet('days', {});
      list.appendChild(UI.el('li', null, UI.el('span', { class: 'today-ico', 'aria-hidden': 'true', text: '🔥' }),
        s ? T('連續 {n} 天有讀書', '{n}-day study streak', { n: s }) : T('今天讀一點就開始連續紀錄', 'Study a little today to start a streak'),
        days[dayKey()] ? UI.el('span', { class: 'muted', text: T('（今天已讀 ✓）', ' (today ✓)') }) : null));
      var log = quizLog(), cs = lsGet('cards', {}), now = Date.now();
      var cDue = 0, cNew = 0; COURSE.cards.forEach(function (c) { var e = cs[c.key]; if (!e || !e.t) cNew++; else if (e.t <= now) cDue++; });
      var qDue = COURSE.quiz.filter(function (q) { var e = log[q.key]; return scorable(q) && q.set !== 'pre' && e && e.t <= now; }).length;
      if (COURSE.cards.length || qDue) {
        list.appendChild(UI.el('li', null, UI.el('span', { class: 'today-ico', 'aria-hidden': 'true', text: '🃏' }),
          UI.el('a', { href: root + 'review.html#cards', text: cDue || cNew ? T('記憶卡：{d} 張到期、{n} 張新卡', 'Flashcards: {d} due, {n} new', { d: cDue, n: cNew }) : T('記憶卡：今天沒有到期的', 'Flashcards: nothing due today') }),
          qDue ? ' · ' : null, qDue ? UI.el('a', { href: root + 'review.html#mixed', text: T('{n} 題該複習', '{n} questions to review', { n: qDue }) }) : null));
      }
      var next = null;
      MODULES.forEach(function (m) { if (next) return; var p = moduleProgress(m.id); if (!p.total || p.done < p.total) next = m; });
      if (next) {
        var p = moduleProgress(next.id);
        list.appendChild(UI.el('li', null, UI.el('span', { class: 'today-ico', 'aria-hidden': 'true', text: '📖' }),
          p.done ? T('接著讀：', 'Continue: ') : T('下一課：', 'Next: '), UI.el('a', { href: root + 'modules/' + next.id + '.html', text: modLabel(next) }),
          p.total ? UI.el('span', { class: 'muted', text: T('（{d}/{t} 節）', ' ({d}/{t} sections)', { d: p.done, t: p.total }) }) : null));
      }
      var left = daysLeft(), ex = examDate();
      var li = UI.el('li', null, UI.el('span', { class: 'today-ico', 'aria-hidden': 'true', text: '📅' }));
      if (ex && left >= 0) li.appendChild(document.createTextNode(left ? T('距離考試還有 {n} 天，複習會排在考前完成。', '{n} days to the exam. Reviews are scheduled to finish before it.', { n: left }) : T('今天考試，加油！', 'Exam day. Good luck!')));
      else li.appendChild(document.createTextNode(ex ? T('考試日已過。', 'The exam date has passed.') : T('有考試嗎？填日期，複習會排在考前完成：', 'Exam coming up? Set the date and reviews finish before it: ')));
      var inp = UI.el('input', { type: 'date', class: 'today-date', 'aria-label': T('考試日期', 'Exam date'), value: ex ? dayKey(ex) : '' });
      inp.addEventListener('change', function () { lsSet('exam', inp.value || '-'); pullIn(); paint(); });
      li.appendChild(document.createTextNode(' ')); li.appendChild(inp);
      list.appendChild(li);
      box.appendChild(list);
      var strip = UI.el('div', { class: 'today-days', 'aria-label': T('最近兩週', 'Last two weeks') });
      for (var i = 13; i >= 0; i--) { var d = new Date(); d.setDate(d.getDate() - i); var k = dayKey(d); strip.appendChild(UI.el('span', { class: days[k] ? 'on' : '', title: k + (days[k] ? ' ✓' : '') })); }
      box.appendChild(strip);
    }
    function pullIn() {  // a new exam date pulls already scheduled reviews in before it
      var cs = lsGet('cards', {}), log = quizLog();
      Object.keys(cs).forEach(function (k) { if (cs[k] && cs[k].t) cs[k].t = capDue(cs[k].t); });
      Object.keys(log).forEach(function (k) { if (log[k].t) log[k].t = capDue(log[k].t); });
      lsSet('cards', cs); lsSet('quizlog', log);
    }
    COURSE.loadAll(paint);
  }
  function buildModuleGrid() {
    var grid = UI.$('#moduleGrid'); if (!grid) return;
    if (CFG.today !== false) buildToday(grid);
    MODULES.forEach(function (m) {
      var p = moduleProgress(m.id); var pct = p.total ? Math.round(100 * p.done / p.total) : 0;
      grid.appendChild(UI.el('a', { class: 'card', href: root + 'modules/' + m.id + '.html' },
        UI.el('div', { class: 'c-num', text: numbered(CFG.moduleWord || T('單元', 'MODULE'), m.n) + (p.total ? ' · ' + pct + '%' : '') }),
        UI.el('div', { class: 'c-title', text: nm(m) }),
        m.subtitle ? UI.el('div', { class: 'c-en', text: m.subtitle }) : null,
        UI.el('div', { class: 'c-desc', text: desc(m) }),
        quizChip(m.data || m.id),
        UI.el('div', { class: 'bar', role: 'progressbar', 'aria-valuenow': pct, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-label': T('已讀完的小節', 'Sections done') }, UI.el('i', { style: 'width:' + pct + '%' }))));
    });
    function quizChip(id) {
      var log = quizLog(), tried = 0, sum = 0;
      Object.keys(log).forEach(function (k) { if (log[k].m === id && log[k].f != null) { tried++; sum += log[k].f; } });
      return tried ? UI.el('div', { class: 'c-quiz', text: T('測驗第一次作答 {s} / {n}', 'Quiz, first try: {s} / {n}', { s: Math.round(sum * 10) / 10, n: tried }) }) : null;
    }
  }
  function hero(page, kicker, title, lead) {
    page.insertBefore(UI.el('header', { class: 'module-hero' }, UI.el('div', { class: 'kicker', text: kicker }), UI.el('h1', { text: title }), UI.el('p', { class: 'lead', text: lead })), page.firstChild);
  }
  function scopeIds() {  // modules, then any extra data files
    return MODULES.map(function (m) { return m.data || m.id; }).concat(CFG.extraData || []);
  }
  function buildGlossaryPage(page) {
    hero(page, T('術語表', 'GLOSSARY'), T('術語表', 'Glossary'), T('所有單元出現過的重要術語。可以搜尋，點單元名稱會回到那一課。', 'Every key term from every module. Search it, or click a module name to go back to that lesson.'));
    var q = UI.el('input', { class: 'searchbox', type: 'search', placeholder: T('搜尋術語…', 'Search terms…'), 'aria-label': T('搜尋術語', 'Search terms') });
    var filters = UI.el('div', { style: 'display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px' });
    var count = UI.el('div', { class: 'lead', style: 'font-size:14px' }); var tbl = UI.el('div');
    page.appendChild(q); page.appendChild(filters); page.appendChild(count); page.appendChild(tbl);
    COURSE.loadAll(function () {
      var map = {};
      COURSE.glossary.forEach(function (g) {
        var k = (g.en || g.term).toLowerCase();
        if (!map[k]) map[k] = { term: g.term, en: g.en, def: g.def, mods: [] };
        if (map[k].mods.indexOf(g.module) < 0) map[k].mods.push(g.module);
      });
      var list = Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) { return (a.en || a.term).localeCompare(b.en || b.term); });
      var bilingual = list.some(function (g) { return g.en && g.en.toLowerCase() !== String(g.term).toLowerCase(); });
      var active = null;
      scopeIds().forEach(function (id) {
        if (!list.some(function (g) { return g.mods.indexOf(id) >= 0; })) return;
        var b = UI.el('button', { class: 'btn small' }, displayName(id).split(' ')[0]);
        b.title = displayName(id);
        b.onclick = function () { active = active === id ? null : id; UI.$$('button', filters).forEach(function (x) { x.classList.remove('primary'); }); if (active) b.classList.add('primary'); render(); };
        filters.appendChild(b);
      });
      function render() {
        var s = q.value.trim().toLowerCase();
        var rows = list.filter(function (g) { return (!active || g.mods.indexOf(active) >= 0) && (!s || (g.term + ' ' + (g.en || '') + ' ' + (g.def || '')).toLowerCase().indexOf(s) >= 0); });
        count.textContent = T('共 {n} 個術語', '{n} terms', { n: rows.length });
        var links = function (g) { return g.mods.map(function (m) { var h = hrefFor(m); return h ? '<a href="' + root + h + '">' + displayName(m) + '</a>' : displayName(m); }).join('<br>'); };
        var t = bilingual
          ? UI.table(tbl, [T('術語', 'Term'), 'English', T('意思', 'Meaning'), T('出現在', 'Appears in')], rows.map(function (g) { return [g.term, g.en || '', g.def || '', links(g)]; }))
          : UI.table(tbl, [T('術語', 'Term'), T('意思', 'Meaning'), T('出現在', 'Appears in')], rows.map(function (g) { return [g.term, g.def || '', links(g)]; }));
        t.classList.add('glossary-table');
        typeset(tbl);
      }
      q.addEventListener('input', render);
      render();
    });
  }
  /* The learner's own cards: plain text only (shown escaped), one "front :: back" per line, kept in
   * localStorage and scheduled like the course's cards. */
  function myCardList() {
    return lsGet('mycards', []).filter(function (c) { return c && typeof c.f === 'string' && typeof c.b === 'string' && typeof c.id === 'string'; });
  }
  function cardId(text) { var h = 5381; for (var i = 0; i < text.length; i++) h = ((h * 33) ^ text.charCodeAt(i)) >>> 0; return h.toString(36); }
  function addMyCards() {
    myCardList().forEach(function (c) { COURSE.cards.push({ key: MINE + ':' + c.id, module: MINE, front: escapeHtml(c.f), back: escapeHtml(c.b), mine: true }); });
  }
  function buildMyCards(deck) {
    var list = myCardList();
    var box = UI.el('details', { class: 'my-cards' }, UI.el('summary', { text: T('自己寫卡片（{n} 張）', 'Write your own cards ({n})', { n: list.length }) }));
    box.appendChild(UI.el('p', { class: 'muted', text: T('一行一張，正面和背面用 :: 隔開，例如「光合作用的產物 :: 葡萄糖和氧氣」。自己寫卡片本身就是很好的複習。卡片只存在這個瀏覽器，匯出進度時會一起備份。', 'One card per line, front and back separated by ::, for example "Products of photosynthesis :: glucose and oxygen". Writing cards is good revision in itself. They are kept in this browser and included when you export your progress.') }));
    var ta = UI.el('textarea', { class: 'my-cards-text', rows: '6', 'aria-label': T('我的卡片', 'My cards'), spellcheck: 'true' });
    ta.value = list.map(function (c) { return c.f + ' :: ' + c.b; }).join('\n');
    var msg = UI.el('span', { class: 'muted', role: 'status' });
    var save = UI.el('button', { class: 'btn small primary', type: 'button' }, T('儲存', 'Save'));
    save.onclick = function () {
      var out = [], seen = {}, skipped = 0;
      ta.value.split(/\r?\n/).forEach(function (line) {
        if (!line.trim()) return;
        var at = line.indexOf('::');
        if (at < 0) { skipped++; return; }
        var f = line.slice(0, at).trim().slice(0, 500), b = line.slice(at + 2).trim().slice(0, 500);
        if (!f || !b) { skipped++; return; }
        var id = cardId(f); if (seen[id]) return; seen[id] = 1;
        out.push({ id: id, f: f, b: b });
      });
      lsSet('mycards', out.slice(0, 1000));
      msg.textContent = skipped ? T('已儲存 {n} 張；{s} 行沒有 :: 或缺一面，略過了。', 'Saved {n} cards; skipped {s} lines without :: or with an empty side.', { n: out.length, s: skipped }) : T('已儲存 {n} 張。', 'Saved {n} cards.', { n: out.length });
      setTimeout(function () { location.hash = 'cards'; location.reload(); }, skipped ? 2500 : 600);
    };
    box.appendChild(ta); box.appendChild(UI.el('div', { class: 'scope-row' }, save, msg));
    deck.parentNode.insertBefore(box, deck.nextSibling);
  }
  /* A paper sheet of the cards in the chosen scope (front | back), for revision away from the screen. */
  function printCards(cards, scope) {
    var sheet = UI.el('div', { class: 'print-sheet' }, UI.el('h2', { text: (CFG.title || '') + ' · ' + (scope === '*' ? T('全部記憶卡', 'All flashcards') : displayName(scope)) }));
    var tb = UI.el('table');
    cards.forEach(function (c) { tb.appendChild(UI.el('tr', null, UI.el('td', { html: c.front }), UI.el('td', { html: c.back + (c.src ? ' <span class="src">' + c.src + '</span>' : '') }))); });
    sheet.appendChild(tb);
    var page = document.getElementById('page'); page.appendChild(sheet); typeset(sheet);
    document.body.classList.add('printing-cards');
    var done = function () { document.body.classList.remove('printing-cards'); sheet.remove(); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    setTimeout(function () { window.print(); setTimeout(function () { if (sheet.parentNode) done(); }, 1000); }, 50);
  }
  /* Anki text import (docs.ankiweb.net/importing/text-files.html): tab separated, HTML kept, a stable
   * GUID per card so a second import updates instead of duplicating. $$..$$ becomes \[..\] for Anki. */
  function ankiExport(cards, scope) {
    function cell(h) { return String(h == null ? '' : h).replace(/\$\$([\s\S]+?)\$\$/g, '\\[$1\\]').replace(/[\t\r\n]+/g, ' '); }
    function tag(s) { return String(s).replace(/[\s　]+/g, '_'); }
    var site = CFG.id || 'study-site', deckName = String(CFG.title || site).replace(/[\t\r\n]+/g, ' ');
    var lines = ['#separator:tab', '#html:true', '#deck:' + deckName, '#guid column:1', '#tags column:4'];
    cards.forEach(function (c) {
      var back = c.back + (c.src ? '<br><small>' + c.src + '</small>' : '');
      var front = c.front + (c.hint ? '<br><small>' + c.hint + '</small>' : '');
      lines.push([tag(site + ':' + c.key), cell(front), cell(back), tag(site) + ' ' + tag(c.module || '')].join('\t'));
    });
    var blob = new Blob([lines.join('\n') + '\n'], { type: 'text/plain;charset=utf-8' });
    var a = UI.el('a', { href: URL.createObjectURL(blob), download: site + (scope && scope !== '*' ? '-' + scope : '') + '-anki.txt' });
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  COURSE.ankiExport = ankiExport;
  function buildReviewPage(page) {
    hero(page, T('間隔重複', 'SPACED REPETITION'), T('記憶卡與綜合測驗', 'Flashcards & Mixed Quiz'), T('先看正面自己回想，再翻面。按「記得了」的卡片會越來越晚才再出現（10 分鐘 → 1 天 → 3 天 → 7 天 → 21 天），按「還不熟」的會很快再出現。', 'Recall the answer before you flip. Cards you know come back later and later (10 min → 1 day → 3 days → 7 days → 21 days); cards you miss come back soon.'));
    var scope = UI.el('div', { class: 'scope-row', role: 'group', 'aria-label': T('範圍', 'Scope') }), deck = UI.el('div'), mixed = UI.el('div');
    var newQuiz = UI.el('button', { class: 'btn primary', type: 'button' }, T('抽 10 題', 'Draw 10 questions'));
    var clear = UI.el('button', { class: 'btn small', type: 'button' }, T('🧹 清除這個範圍的作答紀錄', '🧹 Clear answers in this scope'));
    var dueLine = UI.el('p', { class: 'muted', role: 'status' });
    page.appendChild(UI.el('h2', { id: 'cards', text: T('記憶卡', 'Flashcards') })); page.appendChild(scope); page.appendChild(deck);
    page.appendChild(UI.el('h2', { id: 'mixed', text: T('綜合測驗', 'Mixed Quiz') }));
    page.appendChild(UI.el('p', { text: T('從選定範圍抽 10 題：先抽到期該複習、上次答錯的，再抽沒做過的。答對的題目會隔 1、3、7、21 天再出現。', 'Draws 10 questions from the chosen scope: due questions you missed first, then ones you have not tried. Questions you get right come back after 1, 3, 7 and 21 days.') }));
    page.appendChild(dueLine);
    page.appendChild(UI.el('div', { class: 'scope-row' }, newQuiz, clear)); page.appendChild(mixed);
    var misH = UI.el('h2', { id: 'mistakes', text: T('錯在哪裡', 'Where your mistakes are') }), misBox = UI.el('div');
    page.appendChild(misH); page.appendChild(misBox);
    var objH = UI.el('h2', { id: 'objectives', text: T('還要加強的學習目標', 'Objectives to work on') }), objBox = UI.el('div');
    page.appendChild(objH); page.appendChild(objBox);
    page.appendChild(UI.el('h2', { id: 'reports', text: T('回報的問題', 'Reported problems') }));
    var reports = UI.el('div'); page.appendChild(reports);
    page.appendChild(UI.el('h2', { id: 'backup', text: T('備份學習進度', 'Back up your progress') }));
    var backup = UI.el('div'); page.appendChild(backup);
    buildReports(reports);
    buildBackup(backup);
    COURSE.loadAll(function () {
      var current = '*';
      function cardsFor(s) { return COURSE.cards.filter(function (c) { return s === '*' || c.module === s; }); }
      function quizFor(s) {
        var flagged = {}; flags().forEach(function (f) { flagged[f.key] = 1; });
        return COURSE.quiz.filter(function (q) { return scorable(q) && q.set !== 'pre' && !flagged[q.key] && (s === '*' || q.module === s); });
      }
      function rank(q, log, now) {  // lower is drawn first
        var e = log[q.key];
        if (!e) return 1;
        if (e.t <= now) return e.last < 1 ? 0 : 2;
        return 3 + (e.t - now) / 864e5 / 100;
      }
      function paintDue() {
        var log = quizLog(), now = Date.now(), qs = quizFor(current);
        var due = qs.filter(function (q) { var e = log[q.key]; return e && e.t <= now; }).length;
        var fresh = qs.filter(function (q) { return !log[q.key]; }).length;
        dueLine.textContent = T('這個範圍：{due} 題到期該複習，{fresh} 題還沒做過，共 {n} 題。', 'In this scope: {due} due for review, {fresh} not tried yet, {n} in all.', { due: due, fresh: fresh, n: qs.length });
      }
      var scopes = [['*', T('全部', 'All')]].concat(scopeIds().map(function (id) { return [id, displayName(id)]; })).concat([[MINE, displayName(MINE)]]);
      scopes.forEach(function (o) {
        var n = cardsFor(o[0]).length, nq = quizFor(o[0]).length; if (!n && !nq) return;
        var b = UI.el('button', { class: 'btn small' + (o[0] === current ? ' primary' : ''), type: 'button', 'aria-pressed': o[0] === current ? 'true' : 'false' }, o[1] + ' (' + n + ')');
        b.onclick = function () {
          current = o[0];
          UI.$$('button', scope).forEach(function (x) { x.classList.remove('primary'); x.setAttribute('aria-pressed', 'false'); });
          b.classList.add('primary'); b.setAttribute('aria-pressed', 'true');
          if (cardsFor(current).length) COURSE.flashcards(deck, cardsFor(current)); else deck.textContent = T('這個範圍沒有卡片。', 'No cards in this scope.');
          paintDue();
        };
        scope.appendChild(b);
      });
      if (COURSE.cards.length) COURSE.flashcards(deck, cardsFor(current)); else deck.textContent = T('目前還沒有卡片。', 'No cards yet.');
      paintDue();
      mixed.addEventListener('answered', paintDue);
      buildMyCards(deck);
      if (COURSE.cards.length) {
        var anki = UI.el('button', { class: 'btn small', type: 'button' }, T('匯出到 Anki', 'Export to Anki'));
        anki.onclick = function () { ankiExport(cardsFor(current), current); };
        var printBtn = UI.el('button', { class: 'btn small', type: 'button' }, T('列印', 'Print'));
        printBtn.onclick = function () { printCards(cardsFor(current), current); };
        deck.parentNode.insertBefore(UI.el('p', { class: 'muted anki-row' }, anki, ' ', printBtn, ' ', T('Anki：下載這個範圍的卡片，在 Anki 用「檔案 → 匯入」，再匯入一次會更新同一批卡片，不會重複。列印：印出正反面對照表。', 'Anki: downloads the cards in this scope; in Anki use File → Import. Importing again updates the same cards instead of adding copies. Print: a sheet of fronts and backs.')), deck.nextSibling);
      }
      function practise(qs) {
        var log = quizLog();
        qs = qs.slice().sort(function (a, b) { var ea = log[a.key] || {}, eb = log[b.key] || {}; return ((ea.last == null ? 0.5 : ea.last) - (eb.last == null ? 0.5 : eb.last)); });
        mixed.innerHTML = '';
        qs.slice(0, 10).forEach(function (q, i) { mixed.appendChild(renderQuizItem(q, i + 1)); });
        typeset(mixed); mixed.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      function paintMistakes() { buildMistakes(misBox, quizFor('*'), practise); }
      paintMistakes();
      mixed.addEventListener('answered', paintMistakes);
      newQuiz.onclick = function () {
        var log = quizLog(), now = Date.now();
        var pool = quizFor(current).map(function (q) { return { q: q, r: rank(q, log, now) + Math.random() * 0.5 }; });
        pool.sort(function (a, b) { return a.r - b.r; });
        mixed.innerHTML = '';
        pool.slice(0, 10).forEach(function (o, i) { mixed.appendChild(renderQuizItem(o.q, i + 1)); });
        typeset(mixed);
      };
      clear.onclick = function () {
        var keys = COURSE.quiz.filter(function (q) { return current === '*' || q.module === current; }).map(function (q) { return q.key; });
        if (!window.confirm(T('要清除這個範圍 {n} 題的作答紀錄嗎？記憶卡進度不受影響。', 'Clear the saved answers for {n} questions in this scope? Flashcard progress is kept.', { n: keys.length }))) return;
        COURSE.clearQuizScores(keys); mixed.innerHTML = ''; paintDue();
      };
      // objectives that need work, across the course
      var rows = [];
      MODULES.forEach(function (m) { objectiveStatus(m.data || m.id).forEach(function (o) { if (o.state === 'weak' || o.state === 'todo') rows.push({ o: o, m: m }); }); });
      if (!rows.length) {
        var any = MODULES.some(function (m) { var d = COURSE.data[m.data || m.id]; return d && d.objectives && d.objectives.length; });
        if (any) objBox.appendChild(UI.el('p', { text: T('目前沒有需要加強的目標。', 'Nothing to work on right now.') }));
        else { objH.remove(); objBox.remove(); }
      } else {
        var ul = UI.el('ul', { class: 'obj-list' });
        rows.forEach(function (r) {
          ul.appendChild(UI.el('li', null, UI.el('a', { href: root + 'modules/' + r.m.id + '.html' }, modLabel(r.m)), T('：', ': '), UI.el('span', { html: r.o.text }), UI.el('span', { class: 'obj-state ' + r.o.state, text: OBJ_LABEL(r.o.state) })));
        });
        objBox.appendChild(ul); typeset(ul);
      }
    });
  }

  /* Error log: wrong answers grouped by learning objective (or by module when a question has no obj),
   * so the learner sees which ideas keep tripping them up, plus first-try results by thinking level
   * when quiz items carry a "bloom" tag. Built from the quiz log; nothing extra is stored. */
  var BLOOM = ['remember', 'understand', 'apply', 'analyze', 'evaluate', 'create'];
  function bloomName(b) {
    return { remember: T('記憶', 'Remember'), understand: T('理解', 'Understand'), apply: T('應用', 'Apply'), analyze: T('分析', 'Analyze'), evaluate: T('評估', 'Evaluate'), create: T('創造', 'Create') }[b] || b;
  }
  function buildMistakes(box, qs, practise) {
    box.innerHTML = '';
    var log = quizLog(), groups = {}, order = [];
    qs.forEach(function (q) {
      var e = log[q.key]; if (!e || !(+e.w > 0)) return;
      var d = COURSE.data[q.module] || {}, objs = [].concat(q.obj || []);
      (objs.length ? objs : ['']).forEach(function (oid) {
        var k = q.module + '|' + oid;
        if (!groups[k]) {
          var o = (d.objectives || []).filter(function (x) { return x.id === oid; })[0];
          groups[k] = { module: q.module, oid: oid, text: o ? o.text : T('其他題目', 'Other questions'), misses: 0, open: 0, qs: [] };
          order.push(k);
        }
        var g = groups[k]; g.misses += +e.w; if (e.last < 1) g.open++; g.qs.push(q);
      });
    });
    if (!order.length) { box.appendChild(UI.el('p', { class: 'muted', text: T('還沒有答錯的題目。答錯的題目會依學習目標整理在這裡。', 'No wrong answers yet. Questions you miss are grouped here by learning objective.') })); }
    else {
      box.appendChild(UI.el('p', { text: T('依學習目標整理你答錯過的題目。「還沒答對」是最近一次仍然答錯的題數。', 'Questions you have missed, grouped by learning objective. "Still wrong" counts questions whose latest answer was wrong.') }));
      var rows = order.map(function (k) { return groups[k]; }).sort(function (a, b) { return b.open - a.open || b.misses - a.misses; });
      var ul = UI.el('ul', { class: 'mistake-list' });
      rows.slice(0, 15).forEach(function (g) {
        var all = qs.filter(function (q) { var o = [].concat(q.obj || []); return q.module === g.module && (g.oid ? o.indexOf(g.oid) >= 0 : !o.length); });
        var btn = UI.el('button', { class: 'btn small', type: 'button' }, T('練習這些', 'Practise these'));
        btn.onclick = function () { practise(all.length ? all : g.qs); };
        ul.appendChild(UI.el('li', null,
          UI.el('b', { text: displayName(g.module) }), T('：', ': '), UI.el('span', { html: g.text }), ' ',
          UI.el('span', { class: 'obj-state' + (g.open ? ' weak' : ' ok'), text: g.open ? T('還沒答對 {n} 題', '{n} still wrong', { n: g.open }) : T('都已答對', 'all fixed') }),
          UI.el('span', { class: 'muted', text: ' ' + T('（共錯 {n} 次）', '(missed {n} times)', { n: g.misses }) }), ' ', btn));
      });
      box.appendChild(ul); typeset(ul);
    }
    var levels = {};
    qs.forEach(function (q) { var e = log[q.key]; if (!q.bloom || !e || e.f == null) return; var l = levels[q.bloom] || (levels[q.bloom] = { n: 0, sum: 0 }); l.n++; l.sum += +e.f; });
    var used = BLOOM.filter(function (b) { return levels[b]; });
    if (used.length) {
      box.appendChild(UI.el('p', { class: 'muted', text: T('第一次作答的答對率，依思考層次：', 'Right on the first try, by thinking level:') }));
      var bl = UI.el('ul', { class: 'bloom-list' });
      used.forEach(function (b) { var l = levels[b]; bl.appendChild(UI.el('li', null, UI.el('b', { text: bloomName(b) }), ' ' + Math.round(l.sum / l.n * 100) + '% ', UI.el('span', { class: 'muted', text: '(' + l.n + ')' }))); });
      box.appendChild(bl);
    }
  }

  function buildReports(box) {
    function paint() {
      box.innerHTML = '';
      var list = flags();
      if (!list.length) { box.appendChild(UI.el('p', { text: T('還沒有回報。看到錯誤或看不懂的地方，按題目旁或頁尾的 ⚑。', 'Nothing reported yet. When something looks wrong or unclear, press ⚑ next to a question or at the bottom of a page.') })); return; }
      box.appendChild(UI.el('p', { text: T('把下面的訊息貼給 Claude Code（在課程資料夾開啟），它會對照原始教材檢查並修正。修好後可以按「全部清除」。', 'Paste the message below into Claude Code (opened in your course folder). It will check each item against the original materials and fix it. Press Clear all once they are fixed.') }));
      var lines = list.map(function (f, i) {
        var kind = f.kind === 'quiz' ? 'quiz question' : f.kind === 'card' ? 'flashcard' : 'page section';
        return (i + 1) + '. [' + (f.module ? displayName(f.module) + ', ' : '') + kind + ', key ' + f.key + '] "' + f.text + '"' + (f.note ? ' Learner says: ' + f.note : '');
      });
      var msg = 'Please check these items in my study site against the course materials and fix any that are wrong or unclear (data files in data/, pages in modules/). Tell me what you changed.\n\n' + lines.join('\n');
      var ta = UI.el('textarea', { class: 'report-text', rows: String(Math.min(12, list.length + 4)), readonly: '', 'aria-label': T('給 Claude 的訊息', 'Message for Claude') });
      ta.value = msg;
      var copy = UI.el('button', { class: 'btn small primary', type: 'button' }, T('複製訊息', 'Copy message'));
      copy.onclick = function () {
        ta.focus(); ta.select();
        var ok = false;
        try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
        if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(msg).then(function () { copy.textContent = T('已複製', 'Copied'); });
        else copy.textContent = ok ? T('已複製', 'Copied') : T('請按 Ctrl+C 複製', 'Press Ctrl+C to copy');
      };
      var ul = UI.el('ul', { class: 'report-list' });
      list.forEach(function (f) {
        var rm = UI.el('button', { class: 'btn small', type: 'button', 'aria-label': T('刪除這筆回報', 'Remove this report') }, '✕');
        rm.onclick = function () { lsSet('flags', flags().filter(function (x) { return x.key !== f.key; })); paint(); };
        ul.appendChild(UI.el('li', null, UI.el('b', { text: f.module ? displayName(f.module) : '' }), ' ', f.text, f.note ? UI.el('div', { class: 'muted', text: f.note }) : null, rm));
      });
      var clearAll = UI.el('button', { class: 'btn small', type: 'button' }, T('全部清除', 'Clear all'));
      clearAll.onclick = function () { if (window.confirm(T('要清除全部 {n} 筆回報嗎？', 'Clear all {n} reports?', { n: list.length }))) { lsSet('flags', []); paint(); } };
      box.appendChild(ta); box.appendChild(UI.el('div', { class: 'scope-row' }, copy, clearAll)); box.appendChild(ul);
    }
    paint();
  }

  /* Progress lives in this browser only. Export it to a file to move to another browser or computer. */
  function shortDate(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return String(iso).slice(0, 10);
    try { return new Intl.DateTimeFormat(pageLang, { year: 'numeric', month: 'short', day: 'numeric' }).format(d); } catch (e) { return d.toISOString().slice(0, 10); }
  }
  function buildBackup(box) {
    box.appendChild(UI.el('p', { text: T('進度只存在這個瀏覽器。換瀏覽器、換電腦、清除瀏覽資料或執行清理軟體之前，先匯出成檔案；之後在新的地方匯入。聊天記錄不會匯出。', 'Progress is stored in this browser only. Before switching browsers or computers, clearing browsing data or running a cleanup tool, export it to a file, then import it in the new place. Chat history is not exported.') }));
    var exp = UI.el('button', { class: 'btn small primary', type: 'button' }, T('匯出進度', 'Export progress'));
    var file = UI.el('input', { type: 'file', accept: '.json,application/json', class: 'sr-only', id: 'importFile' });
    var imp = UI.el('label', { class: 'btn small', for: 'importFile', tabindex: '0', role: 'button' }, T('匯入進度', 'Import progress'));
    var last = lsGet('exported', '');
    var msg = UI.el('span', { class: 'muted', role: 'status', text: last ? T('上次匯出：{date}', 'Last exported: {date}', { date: shortDate(last) }) : T('還沒匯出過。', 'Not exported yet.') });
    imp.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); file.click(); } });
    exp.onclick = function () {
      var items = {};
      for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (k.indexOf(LS) === 0) items[k.slice(LS.length)] = localStorage.getItem(k); }
      var blob = new Blob([JSON.stringify({ site: CFG.id || 'study-site', exported: new Date().toISOString(), version: 1, items: items }, null, 1)], { type: 'application/json' });
      var a = UI.el('a', { href: URL.createObjectURL(blob), download: (CFG.id || 'study-site') + '-progress-' + new Date().toISOString().slice(0, 10) + '.json' });
      document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      lsSet('exported', new Date().toISOString());
      msg.textContent = T('已下載備份檔。', 'Backup file downloaded.');
    };
    file.onchange = function () {
      var f = file.files && file.files[0]; if (!f) return;
      var r = new FileReader();
      r.onload = function () {
        var d; try { d = JSON.parse(r.result); } catch (e) { d = null; }
        if (!d || typeof d.items !== 'object' || !d.items) { msg.textContent = T('這不是學習進度備份檔。', 'This is not a progress backup file.'); return; }
        var allowed = { done: {}, total: {}, quiz: {}, quizlog: {}, cards: {}, flags: [], days: {}, exam: '', mycards: [], theme: '' };
        var good = {};
        Object.keys(d.items).forEach(function (k) {
          if (!allowed.hasOwnProperty(k) || typeof d.items[k] !== 'string') return;
          try { var v = JSON.parse(d.items[k]); if (sameKind(v, allowed[k])) good[k] = d.items[k]; } catch (e) { /* skip broken entries */ }
        });
        if (Array.isArray(JSON.parse(good.flags || '[]'))) good.flags = JSON.stringify(JSON.parse(good.flags || '[]').filter(function (f) { return f && typeof f === 'object' && typeof f.key === 'string'; }).map(function (f) { return { key: f.key, module: String(f.module || ''), kind: String(f.kind || ''), text: String(f.text || '').slice(0, 300), note: String(f.note || '').slice(0, 500), time: String(f.time || '') }; }));
        var other = d.site && d.site !== (CFG.id || 'study-site');
        var ask = (other ? T('這個檔案來自另一個網站（{site}）。', 'This file is from another site ({site}). ', { site: d.site }) : '') + T('匯入會取代目前這個瀏覽器裡的進度，確定嗎？', 'Importing replaces the progress in this browser. Continue?');
        if (!window.confirm(ask)) return;
        Object.keys(allowed).forEach(function (k) { if (k !== 'theme') localStorage.removeItem(LS + k); });
        Object.keys(good).forEach(function (k) { localStorage.setItem(LS + k, good[k]); });
        location.reload();
      };
      r.readAsText(f);
    };
    box.appendChild(UI.el('div', { class: 'scope-row' }, exp, imp, file, msg));
  }
  function buildBuiltins() {
    var page = document.getElementById('page'); if (!page) return;
    var kind = page.getAttribute('data-builtin');
    if (kind === 'glossary') buildGlossaryPage(page);
    else if (kind === 'review') buildReviewPage(page);
    buildModuleGrid();
  }

  function loadChat() {
    if (CFG.chat === false) return;
    var css = document.createElement('link'); css.rel = 'stylesheet'; css.href = aroot + 'assets/chat.css';
    var js = document.createElement('script'); js.src = aroot + 'assets/chat.js';
    document.head.appendChild(css); document.body.appendChild(js);
  }

  /* Box headings ("Intuition", "Example", ...) in the page's language; an author's data-title wins. */
  function labelBoxes() {
    var labels = {
      intuition: T('💡 直覺理解', '💡 Intuition'), example: T('🧪 例子', '🧪 Example'), warning: T('⚠️ 常見誤解', '⚠️ Common misconception'),
      prof: T('🎙️ 老師在課堂上說', '🎙️ In class'), exam: T('🎯 重點／可能會被問', '🎯 Likely to be asked'), lab: T('🛠️ 對應作業', '🛠️ Assignment link'),
      recap: T('📌 一句話總結', '📌 In one sentence'), definition: T('📘 定義', '📘 Definition'), source: T('📜 原文', '📜 Primary source'),
      case: T('🏢 案例', '🏢 Case'), practice: T('✍️ 動手試試', '✍️ Try it')
    };
    UI.$$('.box').forEach(function (b) {
      if (b.hasAttribute('data-title')) return;
      for (var k in labels) if (b.classList.contains(k)) { b.setAttribute('data-title', labels[k]); return; }
    });
    /* Certainty badges: <span class="cert news"></span> before a claim that is not an established fact. */
    var certs = { news: T('消息', 'Reported'), guess: T('推測', 'Own guess'), unsure: T('待確認', 'Unconfirmed') };
    UI.$$('.cert').forEach(function (b) {
      if (b.hasAttribute('data-title')) return;
      for (var k in certs) if (b.classList.contains(k)) { b.setAttribute('data-title', certs[k]); return; }
    });
  }

  function init() {
    addMyCards();
    buildBuiltins();
    labelBoxes();
    buildLayout();
    loadChat();
    buildPrereq();
    buildQuizzes();
    buildObjectives();
    buildFlashcards();
    buildSteppers();
    buildCodewalks();
    buildDoneButtons();
    buildTerms();
    typeset(document.getElementById('page'));
    buildMermaid();
    buildObjectiveMap();
    isReady = true;
    readyQ.forEach(function (fn) { try { fn(); } catch (e) { console.error('widget error:', e); } });
    readyQ = [];
    if (location.hash) { var t = document.getElementById(location.hash.slice(1)); if (t) setTimeout(function () { t.scrollIntoView(); }, 50); }
  }
  document.addEventListener('DOMContentLoaded', init);
})();
