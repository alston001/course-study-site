# Demo: OpenStax Introduction to Intellectual Property, chapters 1, 3 and 4

A study site for a non-STEM course, built with the `course-study-site` skill from a free textbook:
patents (chapter 1), copyright (chapter 3) and trademarks (chapter 4). It shows the "Professional
fields" page recipe (rule, elements, case, apply to new facts), scenario quizzes tagged with
thinking levels (`bloom`), and learning objectives linked across chapters (`needs`), which the
course map draws as an objective map.

- `site/`: the study site. Open `site/index.html` in a browser, or run `site/start-site` for the
  "ask Claude" panel (needs Python and a signed-in Claude Code).
- `sources/`: the course materials the site was built from (plain-text copies of the three
  chapters). The chat panel reads these.
- `spec.json`: the spec given to `scaffold.py init`.
- `site/_notes/`: the learner brief, the source map and the fact-check reports.

Math and diagrams need KaTeX and Mermaid, which are not stored in this repository. Install them
once with:

    python skills/course-study-site/scripts/scaffold.py vendor demo/intellectual-property/site

The learner is fictional (an undergraduate preparing for a scenario exam), and the site was written
by AI. It was fact-checked against the textbook by a separate agent, but it may still contain
mistakes; every quiz item and card cites the textbook section it comes from. It explains U.S. law
as the textbook presents it and is not legal advice.

## Attribution

The materials in `sources/` and the content of the site are adapted from *Introduction to
Intellectual Property* by David Kline, David Kappos et al., OpenStax (Rice University),
https://openstax.org/books/introduction-intellectual-property , licensed under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changes: chapters 1, 3 and 4 converted
to plain text with figures and assessment questions removed (`sources/`); rewritten as
explanations, interactive widgets, quizzes and flashcards (`site/`). OpenStax does not endorse this
demo.

---

## 中文說明

用 `course-study-site` 技能、以 OpenStax 免費教科書 *Introduction to Intellectual Property*（智慧財產權導論）第 1、3、4 章做成的示範站，涵蓋專利、著作權與商標，示範非理工科課程的做法：「規則、要件、案例、套用到新情境」的頁面結構，標上思考層次（Bloom）的情境題，以及跨章節連結的學習目標地圖。

學習者是虛構的，內容由 AI 撰寫並由另一個 agent 對照課本查核，但仍可能有錯，每題都附課本章節出處。內容依課本說明美國法律，不是法律意見。教材依 CC BY 4.0 授權改作，OpenStax 未背書本示範站。
