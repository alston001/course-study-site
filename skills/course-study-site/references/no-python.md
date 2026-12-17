# Building without Python (and without Node.js)

Python and Node.js are optional. Learners often have neither, and many people who run Claude Code
do not either. Check once, at the start (skip the check if you already know):

```sh
python3 --version || python --version     # scaffold.py, check_sources.py, chat server
node --version                            # tools/validate.js
```

- **Python missing:** do every `scaffold.py` step by hand as described below, with your own file
  tools plus `cp`, `curl` and `tar`. These come with macOS, Linux, and the Git Bash that Claude Code
  uses on Windows. Aim for exactly what the script would write: same files, same placeholders
  filled, UTF-8, LF line endings. (Tested: a build that followed this guide matched the script's
  output byte for byte.)
- **Node missing:** skip `node tools/validate.js`. The verifier agent (SKILL.md, step 4 and step 7) must
  then also do the validator's checks on every page and data file: valid JavaScript in data files
  and inline scripts, at least two scored questions per objective, every glossary term defined in
  the module's own data file, no answer explanations that refer to option letters, no
  `AUTHOR` placeholders left, and (with `style.noDash`) no em or en dashes. Tell the learner that the
  automatic check was skipped.
- **The chat panel needs Python** on the learner's computer (it runs a small local server). Without
  Python, set `"chat": false` or use `"mode": "lite"`; the site then needs only a browser.

Paths below: `TPL` is this skill's `template/` folder, `SITE` is the site folder.

## init by hand

1. **Runtime files.** Copy `TPL/assets/app.js`, `TPL/assets/style.css`, `TPL/tools/validate.js` and
   `TPL/tools/check_sources.py` into the same places under `SITE` (copy `check_sources.py` even
   without Python, so the site matches a scripted build and works if Python is installed later). With the chat panel on, also copy
   `assets/chat.js`, `assets/chat.css`, `tools/chat_server.py`, `tools/course_search.py`,
   `tools/chat_system_prompt.md`, `tools/agy_readonly.json` and every file in `TPL/launchers/` (into `SITE` itself). Never copy
   `__pycache__`.
2. **course.js.** Write exactly:

   ```js
   // Course settings, read by assets/app.js, assets/chat.js and tools/*.
   // Keep the object valid JSON (double quotes, no trailing commas): the Python tools parse it.
   window.COURSE_CONFIG = { ...the spec's settings as JSON, indented 2 spaces... };
   ```

   Format: like Python's `json.dumps(cfg, ensure_ascii=False, indent=2)`, so every array and object
   item is on its own line, indented 2 spaces per level, and non-ASCII text is written as is (not
   `\u` escapes). The file ends with a newline after the `;`.

   Keep only these spec keys, in exactly this order (whatever order the spec uses): `id title title_alt lang contentLang langLabel theme
   moduleWord moduleLabel modules extras extrasHeading extrasHeading_alt extraData dataNames
   afterLast roadmap mirror shuffleQuiz chat sources style strings aiNotice mode examDate today`. Then add the
   defaults when missing: `moduleWord` = `"Module"` (or `"單元"` for Traditional Chinese), `chat` =
   `{"sourcesDir": "..", "port": 8765}`, `sources` = `{"dir": "..", "rules": []}` (defaults go at
   the end, in that order). With `"mode": "lite"`, `chat` is always `false`, kept where the spec put
   it. Refuse a `chat.sourcesDir` that is a home folder,
   Desktop, Documents, Downloads, OneDrive or a drive root.
3. **Pages.** Every page is this wrapper, with `ROOT` = `""` for top-level pages and `"../"` for
   module pages:

   ```html
   <!doctype html>
   <html lang="LANG" data-root="ROOT" ATTRS>
   HEAD<body>
   BODY</body>
   </html>
   ```

   HEAD and BODY are the template files' text including their final newline, so `</head>` and
   `<body>` end up on separate lines, as do `</article>` and `</body>`. The file ends with a newline
   after `</html>`. Values are inserted as they are, without HTML escaping (`Flashcards & Mixed
   Quiz` stays as written).

   - `LANG`: the spec's `lang` (`zh` becomes `zh-Hant`). Add ` dir="rtl"` after it for Arabic,
     Hebrew, Persian, Urdu, Pashto, Yiddish, Dhivehi, Sorani, Sindhi and Uyghur.
   - `HEAD`: `TPL/pages/head.html` with `{{PAGE_TITLE}}` = the page title, `{{ROOT}}` = ROOT and
     `{{DATA_SCRIPT}}` = `<script src="ROOTdata/DATA_ID.js"></script>` followed by a newline on module
     pages (so it sits on its own line just before `</head>`), empty elsewhere.
   - If `contentLang` differs from `lang`, change `<article id="page"` in BODY to
     `<article id="page" lang="CONTENT_LANG"` (and `dir="rtl"` or `dir="ltr"` as needed).
   - Template folder: `TPL/pages/zh/` for Traditional Chinese, `TPL/pages/en/` for every other
     language.
   - **Mode markers** in `index.html` and `module.html`: a part between a line `<!--full-->` and a
     line `<!--/full-->` is for full mode only, and a part between a line `<!--lite` and a line
     `-->` is its lite-mode replacement. Full mode: drop the `<!--lite ... -->` parts and the marker
     lines, keep what is inside `<!--full-->`. Lite mode: drop the `<!--full--> ... <!--/full-->`
     parts, keep what is inside `<!--lite ... -->` without its two marker lines.
   - **Write each page with your file-writing tool**, not with shell substitution. In bash,
     `$(cat file)` drops the final newline, and `${text//pattern/value}` treats `&` in the value
     specially (bash 5.2), which silently breaks `Flashcards & Mixed Quiz`.

   | File | BODY | ATTRS | Title |
   |---|---|---|---|
   | `index.html` | `index.html` with `{{TITLE}}` (`title_long`, else `title`), `{{TAGLINE}}` (`tagline` or empty), `{{KICKER}}` (`kicker`, else `title`, in upper case), `{{MODULE_COUNT}}` (number of modules), `{{UNITS}}` / `{{UNITS_TITLE}}` (see below) | `data-page="home"` | `title` |
   | `glossary.html` | `TPL/pages/builtin.html` with `{{BUILTIN}}` = `glossary` | `data-page="glossary"` | Glossary / 術語表 |
   | `review.html` | `builtin.html` with `{{BUILTIN}}` = `review` | `data-page="review"` | Flashcards & Mixed Quiz / 記憶卡與綜合測驗 |
   | `roadmap.html` (unless `"roadmap": false`) | `roadmap.html` | `data-page="roadmap"` | Course Map / 整門課的地圖 |
   | `modules/<id>.html` per module | `module.html` with `{{MODULE_WORD}} {{N}}` = the label (moduleWord in upper case for English, `{n}` replaced by the number, else "WORD n") and `{{MODULE_TITLE}}` | `data-module="<id>"` | module title |

   - **Units** (`{{UNITS}}` / `{{UNITS_TITLE}}`): the plural of `moduleWord`. Use `moduleWordPlural`
     from the spec if given; else for English add "s" (`Week` gives `weeks` / `Weeks`); for other
     languages use the word as is; if `moduleWord` contains `{n}`, use `Modules`. `{{UNITS}}` is the
     lower-case form when the word is a capitalised ordinary word, `{{UNITS_TITLE}}` starts with a
     capital. With exactly one module, `{{UNITS}}` uses the singular `moduleWord` instead (`1 chapter`).
     Traditional Chinese: both are `moduleWord` (default `單元`).
   - **Module label** (`{{MODULE_WORD}} {{N}}`): take `moduleWord` (upper case for English and
     other non-Chinese languages: `WEEK`). If it contains `{N}` or `{n}`, replace that with the
     module number (`n` in the module, else its position from 1, no zero padding); otherwise write
     the word, a space and the number: `WEEK 1`. `moduleLabel` is not used here.
   - Other languages translate the built-in page titles through `strings` in course.js.
4. **Data files.** For each module (and each `extraData` id), `SITE/data/<data id>.js` is
   `TPL/pages/data.js` with `{{ID}}` replaced. The data id is the module's `data`, else its `id`.
5. **Chat prompt** (chat on only): in `SITE/tools/chat_system_prompt.md` replace `{{COURSE_NAME}}`,
   `{{LEARNER_SUMMARY}}`, `{{SOURCES_SUMMARY}}`, `{{STYLE_RULES}}` (one `- rule` per line) and
   `{{SITE_REL}}` (the site folder relative to `chat.sourcesDir`, with forward slashes).
6. Never overwrite a page or data file that already exists.
7. **Sources baseline** (what `check_sources.py --accept` would record): write
   `SITE/tools/sources_manifest.json` mapping each source file under `sources.dir` (relative path,
   forward slashes; extensions `.md .txt .pdf .docx .doc .pptx .ppt .xlsx .csv .ipynb .py .r .m
   .tex .html .json .epub .srt .vtt`; leave out the site folder itself) to the SHA-1 of its bytes
   (`sha1sum`, or `shasum` on macOS), as JSON indented 1 space, ending with a newline. Order does
   not matter.

## vendor by hand (KaTeX and Mermaid, for math and diagrams)

Download, check the SHA-256 against the pinned value, and stop if it differs. Use `sha256sum` (or
`shasum -a 256` on macOS):

Work in a new empty folder next to the site (not inside it) and delete it afterwards. Run this from
inside `SITE`, and replace `SITE` below with the site's full path:

```sh
mkdir -p ../_vendor_dl && cd ../_vendor_dl
curl -fsSL -o katex.tgz https://registry.npmjs.org/katex/-/katex-0.16.11.tgz
curl -fsSL -o mermaid.min.js https://cdn.jsdelivr.net/npm/mermaid@10.9.1/dist/mermaid.min.js
sha256sum katex.tgz mermaid.min.js
#  8c5494c5f7d8e8bf73ff3fe64d4bd09a340e4878b7eec9bbd9ef8d8f3e24193f  katex.tgz
#  61b335a46df05a7ce1c98378f60e5f3e77a7fb608a1056997e8a649304a936d6  mermaid.min.js
tar -xzf katex.tgz package/dist
V="SITE/assets/vendor"; mkdir -p "$V/katex/contrib" "$V/katex/fonts"
cp package/dist/katex.min.js package/dist/katex.min.css "$V/katex/"
cp package/dist/contrib/auto-render.min.js "$V/katex/contrib/"
cp package/dist/fonts/*.woff2 "$V/katex/fonts/"
cp mermaid.min.js "$V/"
cd .. && rm -r _vendor_dl
```

Or copy `assets/vendor/` from another site built with this skill.

## sync, upgrade, strings, sources by hand

- **sync** (modules added later): add the module to `course.js`, then do steps 3 and 4 for the new
  module only.
- **upgrade:** copy each runtime file from step 1 over the site's copy, after saving the old one in
  `SITE/_backup/<yyyymmdd-hhmmss>/` with the same relative path. Never touch course.js, pages, data
  or `tools/chat_system_prompt.md`.
- **strings** (other languages): add a `strings` object to course.js whose keys are the English
  text of every `T('中文', 'English')` call in `assets/app.js` (and `chat.js` if present), with the
  translations as values. Keep `{placeholders}` and HTML tags unchanged.
- **Source changes:** `tools/sources_manifest.json` maps each source file (relative to
  `sources.dir`) to the SHA-1 of its bytes. Compare it with `sha1sum` (or `shasum` on macOS) to
  see what changed, then update the manifest the same way.
