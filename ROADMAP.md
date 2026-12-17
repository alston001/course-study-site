# Roadmap

What is planned, what is waiting on a decision, and what was decided against. Suggestions are
welcome as issues.

## Later, if there is demand
- **Video-only courses.** The free route would be ffmpeg, yt-dlp and faster-whisper (captions
  first, transcription when there are none). It is deferred because CPU transcription takes about
  three times the video's length.

## Decided against
- **A separate Gemini CLI (now Antigravity CLI) connector.** Google replaced Gemini CLI with
  Antigravity CLI in June 2026; free sign-in no longer works and it needs a paid key, and its
  read-only limits are unverified. Gemini works through the OpenAI-compatible mode instead
  (`https://generativelanguage.googleapis.com/v1beta/openai` with a Google AI Studio key).
- **Porting the validator from Node.js to Python.** The validator also syntax-checks every page's
  inline JavaScript, which needs a JavaScript engine, so learners would still need Node.js.
- **Dependencies that upload course material or install global hooks.** The skill adds no hooks
  and keeps the site on the learner's computer.

## Done recently
- **Keep learners coming back.** A "Today" panel on the home page (study streak, what is due, where
  to continue, exam countdown; an exam date pulls every review in before it), typed-answer
  questions for recall, one-click flashcard export to Anki, and installation as a Claude Code
  plugin (`/plugin marketplace add alston001/course-study-site`).
- **Tutoring features.** A "Guide me with questions" mode in the chat panel (Socratic: questions
  and hints, no direct answers); an error log on the review page that groups mistakes by learning
  objective, with practice per objective; `bloom` levels on quiz items with first-try results per
  level; and `needs` links between objectives, drawn on the course map as an objective map.
- **Non-STEM demo.** OpenStax *Introduction to Intellectual Property*, chapters 1, 3 and 4, online
  at https://alston001.github.io/course-study-site/ip/
- **v0.1.0 released** (2026-12-07), with README screenshots.
- **Lite mode trial.** A one-chapter lite site was built end to end by an agent with no Python or
  Node, then checked by a separate verifier: 0 validator errors, one factual slip caught and the
  guide gaps it found fixed.
- **Lite mode and no required installs.** `"mode": "lite"` keeps pages, quizzes, flashcards,
  glossary, review page, course map, math and diagrams, and drops widgets and the chat panel, so
  the site needs only a browser. Building no longer requires Python or Node.js: Claude does the
  scaffold steps by hand (`references/no-python.md`) and the checking agent covers the validator.
- **Local model tested.** The chat panel works with Ollama and a small local model; small models
  make mistakes, so the docs recommend 7B or larger or a hosted API, and local prompts are kept
  within Ollama's default context.
- **Other AI providers for the chat panel.** `chat.provider: "openai"` works with any
  OpenAI-compatible API (OpenAI, Google Gemini, OpenRouter, Groq) and free local models (Ollama,
  LM Studio). These cannot read files, so the server searches the course folder and sends the
  best-matching passages with each question. The key stays in an environment variable.
- Demo site from OpenStax *Statistics*, chapters 1 to 3, online at
  https://alston001.github.io/course-study-site/
- Chart helpers for statistics courses (histogram, box plot, dot plot).
- Validator checks found while building the demo: dashes in data files, leftover placeholders,
  terms defined only in another module, and objectives with too few questions.

---

## 中文摘要
- **已完成**：首頁「今天」面板（連續讀書天數、到期的卡片和題目、接著讀哪一課、考試倒數，複習排在考前完成）、填空題、記憶卡一鍵匯出 Anki、可當 Claude Code plugin 安裝。
- **已完成**：聊天框支援其他 AI。任何 OpenAI 相容 API（OpenAI、Gemini、OpenRouter、Groq）和免費的本機模型（Ollama、LM Studio），由伺服器搜尋教材、挑出相關段落一起送出；API key 放在環境變數。
- **已完成**：v0.1.0 已發布；精簡模式實測（不用 Python 和 Node 從頭建好一章，查核通過）；精簡模式（保留章節頁、測驗、閃卡、詞彙表、複習頁、課程地圖、數學與流程圖，拿掉互動元件和聊天側欄，只需瀏覽器）；建站不再必須裝 Python 或 Node.js。
- **已完成**：三個教學功能：聊天側欄的「引導我想」模式（用提問引導、不直接給答案）、複習頁依學習目標整理的錯題紀錄、題目的認知層次（Bloom）標記與學習目標地圖；非理工科示範站（OpenStax 智慧財產權導論第 1、3、4 章）。
- **之後再說**：純影片課程。
- **決定不做**：另做 Gemini CLI（已改名 Antigravity CLI，免費登入失效、需付費金鑰）的連接，改用 OpenAI 相容模式接 Gemini；把驗證工具改寫成 Python（檢查頁面裡的 JavaScript 還是需要 Node）；會上傳教材或安裝全域 hook 的套件。
