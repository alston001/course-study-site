# Demo: OpenStax Statistics, chapter 1, lite mode

The same textbook as [`../statistics/`](../statistics/), built in **lite mode** (`"mode": "lite"`):
module page, quizzes, flashcards, glossary, review page, course map, math and diagrams, but no
interactive widgets and no chat panel. Compare the two to see what lite mode leaves out.

It was also built **without Python or Node.js**: an agent followed the skill's instructions and
`references/no-python.md` with only its file tools, `cp`, `curl` and `tar`. A separate agent then
checked it against the textbook (report in `site/_notes/verify/ch1.md`).

- `site/`: the study site. Open `site/index.html` in a browser. Nothing else is needed.
- `sources/`: the course material it was built from (plain-text copy of chapter 1).
- `spec.json`: the spec the site was built from.
- `site/_notes/`: the learner brief, the source map and the fact-check report.

Online: https://alston001.github.io/course-study-site/lite/

Math and diagrams need KaTeX and Mermaid, which are not stored in this repository. Install them
once with (or copy `assets/vendor/` from the other demo):

    python skills/course-study-site/scripts/scaffold.py vendor demo/statistics-lite/site

The learner is fictional (a first-year student preparing for a midterm), and the site was written
by AI. It was fact-checked against the textbook, but it may still contain mistakes; every quiz item
and card cites the textbook section it comes from.

## Attribution

The material in `sources/` and the content of the site are adapted from *Statistics* by Barbara
Illowsky, Susan Dean et al., OpenStax (Rice University), https://openstax.org/books/statistics ,
licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changes: converted to
plain text with figures removed (`sources/`); rewritten as explanations, worked examples, quizzes
and flashcards (`site/`). OpenStax does not endorse this demo.

---

## 中文說明

同一本 OpenStax *Statistics*，第 1 章用**精簡模式**（lite mode）做成：有章節頁、測驗、閃卡、詞彙表、複習頁、課程地圖、數學式和流程圖，但沒有互動元件和聊天側欄，可以和完整版對照。這個網站也是在**完全不用 Python 和 Node.js** 的情況下做出來的，並經另一個 agent 對照課本查核。直接開 `site/index.html` 就能用。線上版：https://alston001.github.io/course-study-site/lite/ 。教材依 CC BY 4.0 授權改作，出處見上方 Attribution。
