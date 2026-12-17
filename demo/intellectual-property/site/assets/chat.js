/* Chat panel: ask an AI (Claude Code by default, or an OpenAI-compatible API) about the current page.
 * Talks to tools/chat_server.py on this computer. */
(function () {
  'use strict';
  var CFG = window.COURSE_CONFIG || {};
  var KEY = (CFG.id || 'study-site') + '.chat';
  var LANG_TAG = document.documentElement.getAttribute('lang') || CFG.lang || 'en';
  var CHAT = CFG.chat || {};
  var PROVIDER = ['openai', 'codex', 'antigravity'].indexOf(CHAT.provider) >= 0 ? CHAT.provider : 'claude';
  var AI = String(CHAT.label || (PROVIDER !== 'claude' && CHAT[PROVIDER] && CHAT[PROVIDER].label) || ({ openai: 'AI', codex: 'Codex', antigravity: 'Antigravity' }[PROVIDER] || 'Claude')).slice(0, 40);
  // app.js loads first and knows the UI language and any translated strings.
  var T = (window.COURSE && COURSE.T) || function (zh, en, v) {
    return String(en).replace(/\{(\w+)\}/g, function (m, k) { return v && v[k] != null ? v[k] : m; });
  };
  // the API lives at the site root (mirror pages sit one folder deeper)
  var root = (window.COURSE && COURSE.assetRoot != null) ? COURSE.assetRoot : (document.documentElement.getAttribute('data-root') || '');
  var state = load();
  var controller = null;
  var health = null;

  function load() {
    try { var s = JSON.parse(localStorage.getItem(KEY)); if (s && Array.isArray(s.msgs)) return s; } catch (e) { /* ignore */ }
    return { msgs: [], session: null, model: 'sonnet', withPage: true, open: false };
  }
  function save() {
    try { state.msgs = state.msgs.slice(-60); localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
  }
  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') n.textContent = attrs[k];
      else if (k === 'html') n.innerHTML = attrs[k];
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), attrs[k]);
      else n.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return n;
  }
  function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  /* Small, safe markdown: escapes everything first, then adds a few formats. */
  function md(src) {
    var blocks = [];
    src = src.replace(/```[a-zA-Z0-9_+-]*\n?([\s\S]*?)(```|$)/g, function (_, code) {
      blocks.push('<pre><code>' + esc(code.replace(/\n$/, '')) + '</code></pre>');
      return '\u0000' + (blocks.length - 1) + '\u0000';
    });
    var out = [], list = null;
    esc(src).split('\n').forEach(function (line) {
      var m;
      var inline = function (t) {
        return t.replace(/`([^`]+)`/g, '<code>$1</code>')
          .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
          .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (_, txt, href) {
            // Only links to pages of this site become clickable. Anything else (other websites,
            // "//host", "/abs") is shown as plain text with its address, so a reply cannot hide
            // a link that sends data somewhere when clicked.
            if (/^#[\w-]*$/.test(href) || /^(?:\.\.?\/)*[\w-]+(?:\/[\w-]+)*\.html(?:#[\w-]*)?$/.test(href)) {
              return '<a href="' + href + '" target="_blank" rel="noopener">' + txt + '</a>';
            }
            return txt + ' (' + href + ')';
          });
      };
      if ((m = line.match(/^\s*(?:[-*]|\d+[.)])\s+(.*)/))) {
        var tag = /^\s*\d/.test(line) ? 'ol' : 'ul';
        if (!list || list.tag !== tag) { if (list) out.push('</' + list.tag + '>'); list = { tag: tag }; out.push('<' + tag + '>'); }
        out.push('<li>' + inline(m[1]) + '</li>');
        return;
      }
      if (list) { out.push('</' + list.tag + '>'); list = null; }
      if ((m = line.match(/^#{1,4}\s+(.*)/))) out.push('<h5>' + inline(m[1]) + '</h5>');
      else if (/^\u0000\d+\u0000$/.test(line.trim())) out.push(line.trim());
      else if (line.trim() === '') out.push('');
      else if (/^\|/.test(line.trim())) out.push('<div class="chat-tr">' + inline(line) + '</div>');
      else out.push('<p>' + inline(line) + '</p>');
    });
    if (list) out.push('</' + list.tag + '>');
    return out.join('\n').replace(/\u0000(\d+)\u0000/g, function (_, i) { return blocks[+i]; });
  }

  /* ---------- page context ---------- */
  function currentSection() {
    var heads = Array.prototype.slice.call(document.querySelectorAll('#page h2, .content-inner h2'));
    var best = null;
    heads.forEach(function (h) { if (h.getBoundingClientRect().top < 160) best = h; });
    return best || heads[0] || null;
  }
  function sectionText(h) {
    if (!h) return '';
    var parts = [h.textContent], n = h.nextElementSibling;
    while (n && n.tagName !== 'H2' && parts.join('\n').length < 3500) {
      if (!n.classList.contains('quiz') && !n.classList.contains('done-btn')) parts.push(n.innerText);
      n = n.nextElementSibling;
    }
    return parts.join('\n').replace(/\n{3,}/g, '\n\n').slice(0, 3500);
  }
  function pageContext() {
    var h = currentSection();
    var file = location.pathname.replace(/^\//, '');
    return 'Page: ' + document.title + ' (site file: ' + file + ')\n' +
      (h ? 'Section the learner is reading: ' + h.textContent.trim() + '\n---\n' + sectionText(h) : '');
  }

  /* ---------- UI ---------- */
  var panel, list, input, sendBtn, statusEl, modelSel, pageChk, guideChk, quoteBox, quote = '';

  function build() {
    var fab = el('button', { class: 'chat-fab', title: T('問 {ai}（Ctrl+/）', 'Ask {ai} (Ctrl+/)', { ai: AI }), onclick: toggle }, [T('💬 問 {ai}', '💬 Ask {ai}', { ai: AI })]);
    modelSel = el('select', { class: 'chat-model', title: T('模型', 'Model'), onchange: function () { state.model = modelSel.value; save(); } }, [
      el('option', { value: 'sonnet', text: T('Sonnet（快）', 'Sonnet (fast)') }),
      el('option', { value: 'opus', text: T('Opus（深入）', 'Opus (deep)') })
    ]);
    modelSel.value = state.model || 'sonnet';
    if (PROVIDER !== 'claude') { modelSel.hidden = true; modelSel.value = 'sonnet'; }  // the server's config picks the model
    pageChk = el('input', { type: 'checkbox', id: 'chatPage' });
    pageChk.checked = state.withPage !== false;
    pageChk.addEventListener('change', function () { state.withPage = pageChk.checked; save(); });
    // Socratic mode: the tutor leads with questions and hints instead of handing over the answer.
    guideChk = el('input', { type: 'checkbox', id: 'chatGuide' });
    guideChk.checked = !!state.guide;
    guideChk.addEventListener('change', function () { state.guide = guideChk.checked; save(); });
    list = el('div', { class: 'chat-list', 'aria-live': 'polite' });
    statusEl = el('div', { class: 'chat-status' });
    quoteBox = el('div', { class: 'chat-quote', hidden: '' });
    input = el('textarea', { rows: '3', placeholder: T('輸入問題，Enter 送出，Shift+Enter 換行', 'Type a question. Enter to send, Shift+Enter for a new line') });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); }
    });
    sendBtn = el('button', { class: 'chat-send', onclick: function () { controller ? controller.abort() : send(); } }, [T('送出', 'Send')]);
    panel = el('aside', { class: 'chat-panel', 'aria-label': T('問 {ai}', 'Ask {ai}', { ai: AI }) }, [
      el('div', { class: 'chat-head' }, [
        el('b', { text: T('問 {ai}', 'Ask {ai}', { ai: AI }) }), modelSel,
        el('button', { class: 'chat-mini', title: T('清除對話，重新開始', 'Clear and start over'), onclick: reset }, [T('新對話', 'New chat')]),
        el('button', { class: 'chat-mini', title: T('關閉', 'Close'), onclick: toggle }, ['✕'])
      ]),
      list, statusEl,
      el('div', { class: 'chat-foot' }, [
        quoteBox,
        input,
        el('div', { class: 'chat-row' }, [
          el('div', { class: 'chat-opts' }, [
            el('label', { for: 'chatPage' }, [pageChk, T(' 附上目前這一節的內容', ' Include the section I am reading')]),
            el('label', { for: 'chatGuide', title: T('用提問和提示一步步引導你自己想出來，不直接給答案', 'Leads you with questions and hints so you work it out yourself, instead of giving the answer') }, [guideChk, T(' 引導我想（不直接給答案）', ' Guide me with questions (no direct answers)')])
          ]),
          sendBtn
        ])
      ])
    ]);
    var ask = el('button', { class: 'chat-ask', hidden: '' }, [T('💬 問這段', '💬 Ask about this')]);
    document.body.appendChild(fab);
    document.body.appendChild(panel);
    document.body.appendChild(ask);

    document.addEventListener('mouseup', function (e) {
      if (panel.contains(e.target) || e.target === ask) return;
      setTimeout(function () {
        var sel = window.getSelection(), t = sel ? String(sel).trim() : '';
        if (t.length < 4 || !sel.rangeCount) { ask.hidden = true; return; }
        var r = sel.getRangeAt(0).getBoundingClientRect();
        ask.style.top = (window.scrollY + r.bottom + 6) + 'px';
        ask.style.left = Math.min(window.scrollX + r.left, window.scrollX + document.documentElement.clientWidth - 120) + 'px';
        ask.hidden = false;
        ask.onclick = function () { setQuote(t); ask.hidden = true; if (!state.open) toggle(); input.focus(); };
      }, 10);
    });
    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key === '/') { e.preventDefault(); toggle(); }
    });
    state.msgs.forEach(function (m) { addMsg(m.role, m.text, m.error); });
    if (state.open) { document.body.classList.add('chat-open'); check(); }
  }
  function setQuote(t) {
    quote = t.slice(0, 2000);
    quoteBox.innerHTML = '';
    quoteBox.appendChild(el('span', { text: T('選取的文字：', 'Selected text: ') + (quote.length > 90 ? quote.slice(0, 90) + '…' : quote) }));
    quoteBox.appendChild(el('button', { class: 'chat-mini', onclick: function () { quote = ''; quoteBox.hidden = true; } }, ['✕']));
    quoteBox.hidden = false;
  }
  function toggle() {
    state.open = !state.open; save();
    document.body.classList.toggle('chat-open', state.open);
    if (state.open) { check(); setTimeout(function () { input.focus(); list.scrollTop = list.scrollHeight; }, 50); }
  }
  function reset() {
    if (controller) controller.abort();
    state.msgs = []; state.session = null; save();
    list.innerHTML = ''; status('');
    intro();
  }
  function status(t, cls) { statusEl.textContent = t; statusEl.className = 'chat-status' + (cls ? ' ' + cls : ''); }
  function addMsg(role, text, error) {
    var b = el('div', { class: 'chat-msg ' + role + (error ? ' error' : '') });
    if (role === 'user') b.textContent = text; else b.innerHTML = md(text);
    list.appendChild(b);
    list.scrollTop = list.scrollHeight;
    return b;
  }
  function intro() {
    if (list.children.length) return;
    var b = addMsg('bot', '');
    b.classList.add('note');
    b.innerHTML = T('<p>有看不懂的地方直接問。我會參考你正在讀的這一節，必要時去查課程資料夾裡的原始教材。</p><p>試試看：</p><ul><li>用生活例子解釋這一節</li><li>扮演嚴格的老師，一次問我一題這一節的內容</li><li>選取頁面上一段文字，按「💬 問這段」</li></ul>', '<p>Ask about anything that is unclear. I read the section you are on and, when needed, look things up in the original course materials.</p><p>Try:</p><ul><li>Explain this section with an everyday example</li><li>Play a strict instructor and quiz me on this section, one question at a time</li><li>Select text on the page and press 💬 Ask about this</li></ul>');
  }

  function check() {
    intro();
    if (location.protocol === 'file:') {
      lock(T('現在是直接開啟檔案，聊天框連不到 {ai}。請改用網站資料夾裡的「start-site」啟動檔開啟（進度和直接開檔是分開記錄的）。', 'This page was opened as a file, so the chat cannot reach {ai}. Open the site with the start-site launcher in the site folder instead (progress is stored separately for files opened directly).', { ai: AI }));
      return;
    }
    if (health && (health.ready || (health.ready == null && health.logged_in))) return;
    status(T('檢查連線中…', 'Checking connection…'));
    fetch(root + 'api/health', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (h) {
      health = h;
      if (h.provider === 'openai') {
        if (h.problem === 'no_key') lock(T('沒有 API key。請設定環境變數 {env}（存放你的 API key），再重新啟動網站。', 'No API key. Set the environment variable {env} to your API key, then restart the site.', { env: h.key_env || 'OPENAI_API_KEY' }));
        else if (h.problem === 'no_model') lock(T('還沒選模型。請在 course.js 的 chat.openai.model 填入模型名稱。', 'No model chosen. Put the model name in chat.openai.model in course.js.'));
        else if (h.problem) lock(T('course.js 的 chat.openai.baseUrl 設定有誤（必須是 https，連到這台電腦時才可用 http）。', 'chat.openai.baseUrl in course.js is not usable (it must be https, or http only for this computer).'));
        else if (h.sources_ok === false) lock(T('聊天可讀取的資料夾範圍太大（整個使用者資料夾、桌面或磁碟）。請把 course.js 的 chat.sourcesDir 改成課程資料夾。', 'The folder the chat may read is too broad (a whole home folder, Desktop or drive). Set chat.sourcesDir in course.js to the course folder.'));
        else unlock();
        return;
      }
      if (h.provider === 'antigravity') {
        if (!h.cli) lock(T('找不到 Antigravity。請安裝 Antigravity CLI（agy），或設定 AGY_BIN 環境變數。', 'Antigravity was not found. Install the Antigravity CLI (agy), or set the AGY_BIN environment variable.'));
        else if (!h.logged_in) lock(T('Antigravity 還沒登入。請執行網站資料夾裡的「sign-in」登入檔，登入後重新整理這一頁。', 'Antigravity is not signed in. Run the sign-in launcher in the site folder, then reload this page.'));
        else if (h.cli_current === false) lock(T('這個 Antigravity CLI 版本太舊，不支援聊天框。請更新後重新啟動網站。', 'This Antigravity CLI version is too old for the chat panel. Update it, then restart the site.'));
        else if (h.sources_ok === false) lock(T('聊天可讀取的資料夾範圍太大（整個使用者資料夾、桌面或磁碟）。請把 course.js 的 chat.sourcesDir 改成課程資料夾。', 'The folder the chat may read is too broad (a whole home folder, Desktop or drive). Set chat.sourcesDir in course.js to the course folder.'));
        else unlock();
        return;
      }
      if (h.provider === 'codex') {
        if (!h.cli) lock(T('找不到 Codex。請安裝 Codex CLI，或設定 CODEX_BIN 環境變數。', 'Codex was not found. Install the Codex CLI, or set the CODEX_BIN environment variable.'));
        else if (!h.logged_in) lock(T('Codex 還沒登入。請執行網站資料夾裡的「sign-in」登入檔，登入後重新整理這一頁。', 'Codex is not signed in. Run the sign-in launcher in the site folder, then reload this page.'));
        else if (h.cli_current === false) lock(T('這個 Codex 版本太舊，不支援唯讀聊天模式。請更新 Codex 後重新啟動網站。', 'This Codex version is too old for the read-only chat mode. Update Codex, then restart the site.'));
        else if (h.sources_ok === false) lock(T('聊天可讀取的資料夾範圍太大（整個使用者資料夾、桌面或磁碟）。請把 course.js 的 chat.sourcesDir 改成課程資料夾。', 'The folder the chat may read is too broad (a whole home folder, Desktop or drive). Set chat.sourcesDir in course.js to the course folder.'));
        else unlock();
        return;
      }
      if (!h.cli) lock(T('找不到 Claude Code。請安裝 Claude Code 或 Claude 桌面版，或設定 CLAUDE_BIN 環境變數。', 'Claude Code was not found. Install Claude Code or the Claude desktop app, or set the CLAUDE_BIN environment variable.'));
      else if (!h.logged_in) lock(T('Claude 還沒登入。請執行網站資料夾裡的「sign-in」登入檔，登入後重新整理這一頁。', 'Claude is not signed in. Run the sign-in launcher in the site folder, then reload this page.'));
      else if (h.cli_current === false) lock(T('這個 Claude Code 版本太舊，不支援安全的唯讀模式。請更新 Claude Code 後重新啟動網站。', 'This Claude Code version is too old for the safe read-only mode. Update Claude Code, then restart the site.'));
      else if (h.sources_ok === false) lock(T('聊天可讀取的資料夾範圍太大（整個使用者資料夾、桌面或磁碟）。請把 course.js 的 chat.sourcesDir 改成課程資料夾。', 'The folder the chat may read is too broad (a whole home folder, Desktop or drive). Set chat.sourcesDir in course.js to the course folder.'));
      else { unlock(); }
    }).catch(function () {
      lock(T('連不到聊天伺服器。請用「start-site」啟動檔開啟網站，並保持那個視窗開著。', 'Cannot reach the chat server. Start the site with the start-site launcher and keep its window open.'));
    });
  }
  function lock(msg) { input.disabled = true; sendBtn.disabled = true; status(msg, 'warn'); }
  function unlock() { input.disabled = false; sendBtn.disabled = false; status(''); }

  function send() {
    var q = input.value.trim();
    if (!q || controller) return;
    var shown = quote ? '「' + (quote.length > 120 ? quote.slice(0, 120) + '…' : quote) + '」\n' + q : q;
    var ctx = '';
    if (quote) ctx += 'Text the learner selected on the page:\n"""' + quote + '"""\n';
    if (pageChk.checked) ctx += pageContext();
    input.value = ''; quote = ''; quoteBox.hidden = true;
    addMsg('user', shown);
    state.msgs.push({ role: 'user', text: shown }); save();
    var bot = addMsg('bot', ''); bot.classList.add('pending');
    var text = '', t0 = Date.now(), tools = [];
    var tick = setInterval(function () {
      var secs = Math.round((Date.now() - t0) / 1000);
      status(tools.length
        ? T('{ai} 回答中… {s} 秒（查過：{files}）', '{ai} is answering… {s} s (looked at: {files})', { ai: AI, s: secs, files: tools.slice(-3).join(T('、', ', ')) })
        : T('{ai} 回答中… {s} 秒', '{ai} is answering… {s} s', { ai: AI, s: secs }));
    }, 500);
    controller = new AbortController();
    sendBtn.textContent = T('停止', 'Stop');
    fetch(root + 'api/chat', {
      method: 'POST', signal: controller.signal,
      headers: { 'Content-Type': 'application/json', 'X-Study-Chat': '1' },
      body: JSON.stringify({ question: q, context: ctx, session: state.session, model: modelSel.value, lang: LANG_TAG, mode: guideChk.checked ? 'socratic' : 'answer' })
    }).then(function (res) {
      if (!res.ok) return res.json().then(function (j) { throw new Error(j.error || ('HTTP ' + res.status)); });
      var reader = res.body.getReader(), dec = new TextDecoder(), buf = '', errMsg = null;
      function handle(line) {
        if (!line.trim()) return;
        var ev; try { ev = JSON.parse(line); } catch (e) { return; }
        if (ev.t === 'session') state.session = ev.id;
        else if (ev.t === 'text') { text += ev.v; bot.innerHTML = md(text); list.scrollTop = list.scrollHeight; }
        else if (ev.t === 'tool_detail' && ev.v && tools.indexOf(ev.v) < 0) tools.push(ev.v);
        else if (ev.t === 'done') { if (ev.session) state.session = ev.session; if (ev.error) errMsg = ev.error; }
      }
      function pump() {
        return reader.read().then(function (r) {
          if (r.done) { handle(buf); return errMsg; }
          buf += dec.decode(r.value, { stream: true });
          var lines = buf.split('\n'); buf = lines.pop();
          lines.forEach(handle);
          return pump();
        });
      }
      return pump();
    }).then(function (errMsg) {
      if (errMsg && !text) throw new Error(errMsg);
      if (errMsg) text += '\n\n' + T('（回答中斷：', '(The answer stopped early: ') + errMsg + T('）', ')');
      finish(bot, text || T('（沒有收到回答）', '(no answer received)'), false);
    }).catch(function (e) {
      if (e.name === 'AbortError') finish(bot, (text ? text + '\n\n' : '') + T('（已停止）', '(stopped)'), !text);
      else finish(bot, (text ? text + '\n\n' : '') + T('出錯了：', 'Error: ') + e.message, true);
    }).then(function () {
      clearInterval(tick); controller = null; sendBtn.textContent = T('送出', 'Send');
      status(tools.length ? T('這次查過：', 'Looked at: ') + tools.slice(-6).join(T('、', ', ')) : '');
    });
  }
  function finish(bot, text, isErr) {
    bot.classList.remove('pending');
    if (isErr) bot.classList.add('error');
    bot.innerHTML = md(text);
    if (window.COURSE && COURSE.typeset) COURSE.typeset(bot);
    state.msgs.push({ role: 'bot', text: text, error: isErr }); save();
    list.scrollTop = list.scrollHeight;
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
})();
