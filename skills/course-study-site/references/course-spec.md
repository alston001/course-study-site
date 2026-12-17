# Course spec (input to `scaffold.py init`)

A JSON file you write after the interview and source mapping. Most of it is copied into the site's
`course.js` (`window.COURSE_CONFIG`), which the runtime and tools read. Keep it valid JSON.

```json
{
  "id": "hist101",
  "title": "HIST 101",
  "title_long": "Modern World History",
  "tagline": "From the age of revolutions to the Cold War, one module per week.",
  "kicker": "HIST 101 · Modern World History",
  "lang": "en",
  "moduleWord": "Week",
  "moduleLabel": "W",
  "modules": [
    { "id": "w01", "title": "The Age of Revolutions", "desc": "One line for the home page card." },
    { "id": "w02", "title": "Industrialization", "desc": "…", "prereq": ["w01"], "subtitle": "optional second line" }
  ],
  "extras": [
    { "id": "exam", "href": "extras/exam.html", "icon": "🎯", "title": "Final exam: one-page review" }
  ],
  "extrasHeading": "Exam prep",
  "extraData": ["exam"],
  "afterLast": { "href": "extras/exam.html", "title": "Final exam review" },
  "chat": { "sourcesDir": "..", "port": 8765, "model": "sonnet" },
  "sources": {
    "dir": "..",
    "skip": ["old_drafts"],
    "rules": [ { "match": "week0?1|lecture_01|chapter_1\\b", "pages": ["w01"] } ]
  },
  "style": { "noDash": false },
  "chatPrompt": {
    "learner": "- First-year undergraduate, no history background.\n- Forgets quickly; wants worked examples.",
    "sources": "lecture slides (PDF) in slides/, weekly readings in readings/.",
    "styleRules": ["Quote primary sources sparingly and name them."]
  }
}
```

## Fields
| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Short, unique, lowercase. Prefix for everything stored in the browser, so two sites never mix progress. |
| `title` | yes | Shown in the top bar. Keep it short (course code). |
| `title_long`, `tagline`, `kicker` | no | Home page heading, one-line lead, small caps line above it. Not copied to `course.js`. |
| `lang` | yes | The learner's language, as a language tag: `"en"`, `"zh-Hant"`, `"ja"`, `"es"`, `"ar"`, `"zh-Hans"`… It sets the UI language, `<html lang>` (screen readers, fonts) and the chat's reply language. English and Traditional Chinese UI text is built in; for any other language run `scaffold.py strings <site> --write` and translate the listed strings (see "Other languages" below). Right-to-left languages (Arabic, Hebrew, Persian, Urdu…) get `dir="rtl"` and a mirrored layout. |
| `contentLang` | no | The language the course itself is taught in, when it differs from `lang` (for example an English course for a learner who wants a Spanish UI and explanations). Module pages and the roadmap get it on `<article id="page">`. Leave it out when they are the same. |
| `langLabel` | no | Text of the language button when a mirror exists (default: `EN`, `中文`, or the tag in capitals). |
| `moduleWord`, `moduleLabel` | no | What a unit is called ("Module", "Week", "Chapter", "單元") and its short prefix in lists ("M", "W", "Ch"). Put `{n}` where the number goes when it is not at the end, for example "第 {n} 週". |
| `modules[]` | yes | In course order. `id` = file name (`modules/<id>.html`, `data/<id>.js`): letters, digits, `-`, `_`. `title`, optional `desc`, `subtitle`, `n` (number shown; default position. Set it when the site covers only some chapters of a book, so the numbers match the book), `prereq` (module ids the learner should know first; the page shows them with the learner's quiz result there). |
| `extras[]` | no | Extra pages in the sidebar's highlight section (cram sheet, defense prep). `href` is relative to the site root. Pages listed here get "got it" tracking if their `<html>` has `data-track`. |
| `extraData[]` | no | Data files besides the modules (e.g. a question bank) to include in the glossary, review and mixed quiz. |
| `dataNames` | no | Display names for data ids that are neither modules nor extras. |
| `afterLast` | no | Where the "next" button on the last module points. Default: the review page. |
| `roadmap` | no | `false` to drop the roadmap page. |
| `chat` | no | `sourcesDir`: folder Claude may read, relative to the site folder. `port`: default 8765 (use different ports for different sites). `model`: `sonnet` (default), `opus` or `haiku`. `phone`: `true` to also listen on Tailscale (default off). `replyLang`: a language tag when the tutor should answer in a language other than `lang`. `provider`: `"claude"` (default), `"codex"` for the learner's signed-in Codex CLI (optional `codex: { model, label }`; see `references/chat.md`, "Using Codex"), `"antigravity"` for the learner's signed-in Antigravity CLI (optional `antigravity: { model, label }`; see `references/chat.md`, "Using Antigravity"), or `"openai"` for any OpenAI-compatible API, with `openai: { baseUrl, model, keyEnv, label, maxPassageChars }` (see `references/chat.md`, "Using another AI"; the key itself never goes in the spec). Keep `sourcesDir` to the course folder: the scaffold refuses a home folder, Desktop, Documents, Downloads or a drive root. Set `"chat": false` to remove the panel entirely: the chat files and the `start-site`/`sign-in` launchers are then not copied, and the site needs only a browser. |
| `moduleWordPlural` | no | Plural of `moduleWord` for the home page ("3 chapters", "All Chapters"). Default: `moduleWord` + "s" in English, `moduleWord` unchanged in other languages, "Modules" when `moduleWord` contains `{n}`. Not copied to `course.js`. |
| `sources` | no | For `tools/check_sources.py`: `dir` to watch, folder names to `skip`, and regex `rules` mapping file paths to page ids (first match wins, case-insensitive). |
| `style.noDash` | no | Validator warns about em/en dashes in visible text (for learners who asked for none). |
| `shuffleQuiz` | no | `false` turns off runtime option shuffling (not recommended). |
| `theme` | no | `"dark"` (default) or `"light"` before the learner picks one. |
| `chatPrompt` | no | Filled into `tools/chat_system_prompt.md`: a learner summary, where sources are, extra style rules. Not copied to `course.js`. You can also edit that file directly afterwards. |
| `mirror` | no | Reserved for a second-language copy of the site under a subfolder (`{"lang": "en", "dir": "en", "label": "EN"}`); pages there use `title_alt` / `desc_alt`, and UI strings from `mirror.strings` if the language is not built in. Only set it once the mirror exists. |
| `strings` | no | UI translations for a `lang` other than English or Traditional Chinese: `{ "English text": "translation" }`. Written by `scaffold.py strings --write`; empty or missing entries show in English. |
| `mode` | no | `"full"` (default) or `"lite"`. Lite keeps module pages, quizzes, flashcards, glossary, review page, course map, math and diagrams, but has no interactive widgets and no chat panel (`chat` is forced to `false`), so the finished site needs only a browser: no Python, no launchers. |
| `examDate` | no | The exam date from the interview, `"YYYY-MM-DD"`. The home page counts down to it, and flashcard and quiz reviews are scheduled to finish by the day before. The learner can change or clear it on the home page. Leave it out when there is no single exam. |
| `today` | no | `false` hides the home page's "Today" panel (study streak, what is due, where to continue, exam countdown). |
| `aiNotice` | no | Replaces the footer notice on every page ("This site was written by AI… check against the cited sources"). Keep the meaning; do not remove the notice. |

## Other languages
English and Traditional Chinese are built in. For any other UI language:
1. Set `lang` to its tag and run `scaffold.py init` as usual. Pages start from the English templates;
   translate their fixed text (headings, the home page's study tips) while you fill in the AUTHOR parts.
2. Run `python <skill>/scripts/scaffold.py strings <site> --write`. `course.js` now has a `strings`
   object listing every UI string (about 140) with an empty value.
3. Translate each value. Keep `{placeholders}` exactly, keep emoji, keep it short (buttons are small).
   Use the words the learner's school uses. Run `node tools/validate.js`: it warns while any are empty.
4. After `scaffold.py upgrade`, run `strings --write` again: new strings are added empty, existing
   translations are kept.
Set `moduleWord` in the same language (for example `"第{n}週"`, `"Semana"`, `"الأسبوع {n}"`).
