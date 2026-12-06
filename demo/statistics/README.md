# Demo: OpenStax Statistics, chapters 1 to 3

A study site built with the `course-study-site` skill from a free textbook, so you can see what the
skill produces before using it on your own course.

- `site/`: the study site. Open `site/index.html` in a browser, or run `site/start-site` for the
  "ask Claude" panel (needs Python and a signed-in Claude Code).
- `sources/`: the course materials the site was built from (plain-text copies of the textbook
  chapters). The chat panel reads these.
- `spec.json`: the spec given to `scaffold.py init`.
- `site/_notes/`: the learner brief, the source map and the fact-check reports, as the skill's
  workflow produces them.

Math and diagrams need KaTeX and Mermaid, which are not stored in this repository. Install them
once with:

    python skills/course-study-site/scripts/scaffold.py vendor demo/statistics/site

The learner is fictional (a first-year student preparing for a midterm), and the site was written
by AI. It was fact-checked against the textbook by a separate agent, but it may still contain
mistakes; every quiz item and card cites the textbook section it comes from.

## Attribution

The materials in `sources/` and the content of the site are adapted from *Statistics* by Barbara
Illowsky, Susan Dean et al., OpenStax (Rice University), https://openstax.org/books/statistics ,
licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changes: converted to
plain text with figures removed (`sources/`); rewritten as explanations, worked examples,
interactive widgets, quizzes and flashcards (`site/`). OpenStax does not endorse this demo.

---

## 中文說明

用 `course-study-site` skill 從 OpenStax 免費教科書 *Statistics* 前三章做出來的示範網站，讓你在用自己的課之前先看到成品。直接開 `site/index.html` 就能用；數學式和圖表要先跑上面那行 `scaffold.py vendor` 安裝 KaTeX 與 Mermaid。學習者是虛構的，內容由 AI 撰寫並經另一個 agent 對照課本查核，每題都標出課本章節。教材依 CC BY 4.0 授權改作，出處見上方 Attribution。
