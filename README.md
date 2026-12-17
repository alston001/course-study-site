# course-study-site

A Claude Code skill that turns your own course materials (slides, PDFs, readings, notebooks,
lecture transcripts, notes) into an **offline interactive study website**, for courses in any
field: STEM, computing, sciences, social sciences, humanities, languages, business, law,
medicine, arts.

[![A tour of the demo study site: home page, module objectives, an interactive sampling widget, a quiz that explains every option, flashcards and the course map](docs/demo.gif)](https://alston001.github.io/course-study-site/)

*Try the demo built from the free OpenStax Statistics textbook: https://alston001.github.io/course-study-site/*

Each module page goes from intuition to detail and includes:

- worked examples with every step shown, then practice where the help fades step by step
- interactive widgets that compute real results (sliders, simulations, sorters, timelines)
- quizzes that explain why each option is right or wrong, scored on your first try, with the
  source of every answer; missed questions come back for review on a spaced schedule
- typed-answer questions for recall (terms, names, dates, numbers) that forgive small typos and
  equivalent numbers
- learning objectives that show what you have mastered and what to review again, drawn on the
  course map as an objective map with arrows for "learn this first"
- an error log on the review page: your mistakes grouped by learning objective, with one click to
  practise that objective, and your first-try results by thinking level (Bloom's levels, from
  remember to create)
- spaced-repetition flashcards (Leitner boxes) and a merged glossary with hover definitions;
  write your own cards next to the course's, and export them all to Anki in one click to keep
  reviewing after the course
- a "Today" panel on the home page: your study streak, the cards and questions due, where to
  continue, and a countdown to the exam, with reviews scheduled to finish before it
- a review page, a course map, and optional exam or oral-defense packs
- a ⚑ button on every question, card and page to report mistakes, collected into one message
  for Claude Code to check against your materials and fix
- an optional **"Ask AI" panel** that answers questions about the page you are reading,
  using your own signed-in Claude Code with read-only access to your course folder, or, if you
  do not use Claude, your own signed-in Codex or Antigravity, any OpenAI-compatible API (OpenAI, Google Gemini, OpenRouter, Groq) or a free
  local model (Ollama, LM Studio); tick "Guide me with questions" and the tutor leads you with
  questions and hints instead of giving the answer

The site is plain HTML. Double-click `index.html`; no build step, no internet needed after setup,
and nothing to install for the learner: only the optional chat panel needs Python. Works the same
on Windows, macOS and Linux (`.bat` launchers for Windows, `.command` for macOS and Linux).

**Lite mode.** Ask for "lite mode" to get the pages, quizzes, flashcards, glossary, review page,
course map, math and diagrams without interactive widgets or the chat panel: faster and cheaper to
build, and the site needs nothing but a browser.

**Any language.** The interface, the explanations and the tutor use the learner's language.
English and Traditional Chinese are built in; for other languages Claude translates the interface
text once while building the site. Right-to-left scripts (Arabic, Hebrew, Persian, Urdu) get a
mirrored layout. The course itself can be in a different language from the learner's.

**Facts, news and guesses kept apart.** Claims that come from news or rumour, or that are the
learner's own view, carry a "Reported" or "Own guess" badge; anything the AI cannot place is
marked "Unconfirmed" for you to sort. Quizzes and flashcards test only established facts and
methods.

**What it fits.** A course, textbook or exam syllabus with a beginning and an end. The AI writes
every page in advance, so studying costs nothing afterwards, but building uses your AI plan's
usage up front. For a large course on a subscription plan, ask it to build on demand (a few
modules per session). It is not meant for years of personal notes or a news archive: pages come
out thin, because most of that is information to look up rather than ideas to learn. The AI will
offer to build only the methods inside such notes, or point you to a retrieval-based tutor app
(for example DeepTutor) that answers questions over your notes as you ask.

**Accessible.** Keyboard navigation, screen-reader labels and live feedback, visible focus, and
reduced motion when the system asks for it.

## Install

The easiest way, in any AI coding tool (Claude Code, Codex, Cursor, Gemini CLI, GitHub Copilot):
paste this request.

> Install the skill at https://github.com/alston001/course-study-site and follow its INSTALL.md.

The AI first asks you six short questions in your language (which language to use, who will
study and how old they are, how comfortable you are with computers, whether you want an AI chat
panel, and which other AI tools you use), then installs the skill for each tool. It saves the
answers in `~/.course-study-site/preferences.json`, so later builds, and other AI tools, do not ask
again. A learner under 18 gets no chat panel by default. Steps for the AI are in
[`INSTALL.md`](INSTALL.md).

By hand:

```sh
npx skills add alston001/course-study-site -g -a claude-code --copy
```

(`-a codex`, `-a cursor` and so on for other tools), or copy `skills/course-study-site/` into the
tool's skill folder (`~/.claude/skills/` for Claude Code). The skill then asks the same questions
the first time you use it. It adds **no hooks**.

As a Claude Code plugin (updates with `/plugin marketplace update`):

```
/plugin marketplace add alston001/course-study-site
/plugin install course-study-site@alston001-study
```

## Use

In Claude Code, open your course folder and ask, for example:

> Make a study site from this course. I have the final exam in three weeks.

Claude interviews you briefly (background, goal, language, style), maps the sources, builds one
pilot module for your feedback, then writes the rest and checks every page.

## Demo

![Home page of the demo site with the chat panel open, answering with a free local model](docs/home-and-chat.jpg)

![Histogram builder widget on the Chapter 2 page](docs/widget-histogram.jpg)

[`demo/statistics/`](demo/statistics/) is a complete site built with this skill from chapters 1 to 3
of the free OpenStax textbook *Statistics* (CC BY 4.0): 3 chapters with 11 interactive widgets,
44 quiz questions, 71 flashcards and a glossary, each fact-checked against the book by a
separate agent (reports in `site/_notes/verify/`).

[`demo/statistics-lite/`](demo/statistics-lite/) is chapter 1 of the same book in **lite mode**
(no widgets, no chat panel), built without Python or Node.js and checked the same way. Online:
https://alston001.github.io/course-study-site/lite/

[`demo/intellectual-property/`](demo/intellectual-property/) shows a non-STEM course: chapters 1,
3 and 4 of OpenStax *Introduction to Intellectual Property* (CC BY 4.0), on patents, copyright and
trademarks: 6 decision widgets (patentability checker, fair use weigher, distinctiveness sorter and
more), 48 scenario quiz questions tagged by thinking level, 72 flashcards and an objective map that
links the chapters, each chapter fact-checked against the book.
Online: https://alston001.github.io/course-study-site/ip/

**Try it online: https://alston001.github.io/course-study-site/** (the chat panel needs the
local server, so it is off there). To run it locally, clone the repository and open
`demo/statistics/site/index.html`; for math and diagrams, run once (on macOS and Linux, type
`python3` instead of `python` in the commands below):

```sh
python skills/course-study-site/scripts/scaffold.py vendor demo/statistics/site
```

## Requirements and cost

| Need | Cost |
|---|---|
| Claude Code | Uses your Claude plan's usage (or API billing if you use an API key). Building a full course is a large job: expect a lot of usage. |
| Chat panel with another AI (optional) | Local models (Ollama, LM Studio): free. Hosted APIs: billed per use to your own API key, some with a free tier; check the provider's pricing. Setup in `skills/course-study-site/references/chat.md`. |
| Python 3.9 or newer (optional) | Free. Needed for the chat panel. macOS already has 3.9 as `python3`; on macOS and Linux the command is `python3`, on Windows `python`. When building, Claude uses it for the scaffold script if it is there, and does those steps itself if not. |
| Node.js (optional) | Free. Runs the automatic page check while building; without it, the checking agent does those checks. |
| KaTeX 0.16.11, Mermaid 10.9.1 | Free (MIT). Downloaded once at setup and checked against pinned SHA-256 hashes. |
| Tailscale (optional, phone access to the chat panel) | Free for personal use. |

Video-only courses are not supported yet; use transcripts or subtitle files if you have them.

## Keeping a site up to date

Progress stays in your browser; export it to a file from the review page before switching browsers
or computers. When the skill gets a new version, update an existing site's runtime without touching
your pages:

```sh
python ~/.claude/skills/course-study-site/scripts/scaffold.py upgrade path/to/site
```

## Privacy and academic integrity

- The site and your progress stay on your computer. The chat server only accepts your own
  browser (phone access through Tailscale is opt-in), and Claude runs in Claude Code's restricted
  mode: it can only read files inside your course folder. Questions you ask, and the files Claude
  reads to answer them, are sent to Anthropic like any Claude conversation. With another AI, the
  question and the matching course passages go to that provider instead; with a local model,
  nothing leaves your computer. API keys are read from an environment variable, never stored in
  the site.
- Generated sites contain your course content. Keep them private; do not publish them.
- A site folder from someone else is code. Only run sites you built or trust.
- The skill explains and quizzes; it does not write answers to graded work.
- The content is written by AI and every page says so. Claude cites where each answer comes from
  and a separate checking pass compares facts with your materials, but mistakes can remain: check
  what matters against the sources, and report problems with ⚑.

## Layout

```
skills/course-study-site/
  SKILL.md        workflow Claude follows
  references/     detailed guides (spec, sources, page recipes by field, components, quizzes, chat)
  scripts/        scaffold.py (create / sync a site, fetch vendor libraries)
  template/       the finished runtime: assets, tools (validator, chat server), page templates
  examples/       a short sample module and the spec that built it
demo/statistics/  a full example site (OpenStax Statistics, chapters 1 to 3) with its spec, sources and notes
tests/            end-to-end checks (python -m unittest discover -s tests), run by GitHub Actions
```

## License

MIT. See [LICENSE](LICENSE). The demo's course content is adapted from OpenStax *Statistics*
(CC BY 4.0); see [demo/statistics/README.md](demo/statistics/README.md) for attribution.

---

## 中文說明

這是一個 Claude Code 技能（skill），能把你自己的課程資料（投影片、PDF、閱讀材料、notebook、上課逐字稿、筆記）做成**可離線使用的互動學習網站**，適用各種領域的課程。

- 每個單元：先講直覺再講細節，有完整步驟的例題（之後逐步放手讓你自己做）、會真的計算的互動元件、解釋每個選項的測驗、間隔重複記憶卡（spaced repetition）和術語表。
- 測驗只算第一次作答，每題標示答案出自哪份教材；答錯的題目會按間隔排回複習。學習目標會顯示哪些已經掌握、哪些要再複習，課程地圖會畫出學習目標地圖（箭頭表示先學哪個）。複習頁有錯題紀錄：依學習目標整理答錯的題目，一鍵練習該目標，並依思考層次（Bloom 認知層次）顯示第一次作答的答對率。聊天側欄可接你自己登入的 Claude Code、Codex 或 Antigravity，也可接其他 AI；可勾選「引導我想」，tutor 會用提問和提示引導，不直接給答案。
- 填空題：自己打出答案（術語、人名、年代、數字），比選擇題更能記住；小錯字和同值的數字寫法都算對。
- 首頁的「今天」面板：連續讀書天數、今天到期的卡片和題目、接著讀哪一課、考試倒數；填考試日期後，複習會排在考前完成。也可以自己寫記憶卡，和課程的卡片一起排程；全部可一鍵匯出到 Anki，課程結束後繼續複習。
- 每題、每張卡和每一頁都有 ⚑ 回報按鈕，回報會整理成一段訊息，貼給 Claude Code 對照教材修正。
- 支援任何語言：介面、解說和聊天都用學習者的語言（英文和繁體中文內建，其他語言建站時翻譯一次），阿拉伯文等從右到左的文字會自動鏡像排版。也支援鍵盤操作和螢幕閱讀器。
- 可選的「問 AI」側欄：預設用你自己登入的 Claude Code，唯讀地查你的課程資料回答問題；不用 Claude 的人可改接任何 OpenAI 相容 API（OpenAI、Google Gemini、OpenRouter、Groq）或免費的本機模型（Ollama、LM Studio）。
- 學習者什麼都不用裝：雙擊 `index.html` 就能用，只有聊天側欄需要 Python。Windows、macOS、Linux 都能用（Windows 用 `.bat` 啟動檔，macOS 和 Linux 用 `.command`）。可要求「精簡模式」（lite mode）：保留章節頁、測驗、閃卡、詞彙表、複習頁、課程地圖、數學公式與流程圖，拿掉互動元件和聊天側欄，建站更快、更省額度。
- Python 需要 3.9 以上；macOS 內建 3.9，指令是 `python3`（Linux 也是），Windows 是 `python`。
- 建站時 Python 和 Node.js 都不是必要：沒有 Python，Claude 會自己完成建站腳本的步驟；沒有 Node，改由查核 agent 檢查頁面。
- 安裝：最簡單的方式是對你用的 AI 工具（Claude Code、Codex、Cursor 等）說「幫我安裝 https://github.com/alston001/course-study-site 這個 skill，照它的 INSTALL.md 做」。AI 會先用你的語言問六個簡單問題（使用語言、誰要讀、年齡、熟不熟電腦、要不要 AI 聊天、還有沒有用其他 AI 工具），再幫你裝好；答案存在 `~/.course-study-site/preferences.json`，之後建站或換別的 AI 工具都不會重問。學習者未滿 18 歲時，預設不放 AI 聊天功能。
- 手動安裝：`npx skills add alston001/course-study-site -g -a claude-code --copy`（其他工具把 `claude-code` 換成 `codex`、`cursor` 等），或把 `skills/course-study-site/` 複製到該工具的 skill 資料夾。也可當 Claude Code plugin 安裝：`/plugin marketplace add alston001/course-study-site`，再 `/plugin install course-study-site@alston001-study`。第一次使用時一樣會問這六個問題。不會加入任何 hook。
- 費用：Claude Code 會用掉你方案的額度（做整門課用量不小）；聊天側欄改用其他 AI 時，本機模型免費，雲端 API 按用量算在你自己的 API key（部分有免費額度，以各家價目為準）；Python、Node.js（兩者都可不裝）、KaTeX、Mermaid、Tailscale 個人版都免費。
- 示範網站：`demo/statistics/` 是用這個技能從 OpenStax 免費教科書 *Statistics*（CC BY 4.0）前三章做出的完整網站，每章都經另一個 agent 對照課本查核。線上試用：https://alston001.github.io/course-study-site/ （線上版沒有聊天側欄）。`demo/statistics-lite/` 是同一本書第 1 章的精簡模式版本，完全不用 Python 和 Node.js 做成：https://alston001.github.io/course-study-site/lite/ 。`demo/intellectual-property/` 是非理工科的示範：OpenStax *Introduction to Intellectual Property*（智慧財產權導論，CC BY 4.0）第 1、3、4 章（專利、著作權、商標）：https://alston001.github.io/course-study-site/ip/
- 事實、消息和推測分開標示：來自新聞或傳聞的內容標「消息」，自己的看法標「推測」，AI 判斷不出來的標「待確認」讓你決定。測驗和記憶卡只考已證實的事實和方法。
- 適合有範圍的課程、教科書或考試範圍。內容是事先寫好的，之後讀書不花錢，但建站會先用掉不少 AI 額度；課程大、又是訂閱方案時，可以要求「用到再做」，每次只做幾個單元。不適合多年的個人筆記或新聞剪報：那些多半是要查的資訊，不是要學的觀念，做出來的頁面會很少。遇到這種資料，AI 會建議只把裡面的方法做成單元，或改用 DeepTutor 這類可以隨問隨答的工具。
- 目前不支援純影片課程（有逐字稿或字幕檔就可以）。
- 不會替你寫要交的作業答案。
- 內容是 AI 寫的，每頁都會註明；重要的內容請對照出處。學習進度可以在複習頁匯出成檔案備份；技能更新後用 `scaffold.py upgrade` 更新舊網站，不會動到你的內容。
- 隱私與安全：網站和學習進度只存在你的電腦。聊天只接受你自己的瀏覽器（手機連線要自己開啟），Claude 只能讀課程資料夾裡的檔案；你的問題和它讀到的檔案會傳給 Anthropic；改用其他 AI 時則傳給該服務，本機模型則完全不離開電腦。API key 從環境變數讀取，不會存在網站裡。生成的網站含課程內容，請勿公開；別人給的網站資料夾等於程式，只執行你信任的。
