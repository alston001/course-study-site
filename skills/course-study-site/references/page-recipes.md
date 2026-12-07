# Page recipes by field

Every module page has the same frame (hero, objectives, "why it matters", 4 to 8 core sections,
quiz, flashcards, recap). What goes *inside* a core section depends on how knowledge works in the
field. Pick the recipe that fits; mix them for interdisciplinary courses. Component markup is in
`components.md`.

## The frame (all fields)
1. **Hero**: kicker (`WEEK 3`), title, one-line lead (the problem this module solves), chips (time,
   prerequisites, related assignment).
2. **Objectives**: the course's official objectives, rewritten plainly ("After this page you can…").
3. **Why it matters**: open with the course's own scenario, case or running example. A small
   diagram showing where this module sits between the previous and next one helps.
4. **Core sections** (h2 each, 4 to 8): use the field recipe below. Each section ends with a
   `.box.warning` for the most common misconception, where one exists.
5. **Assignment link** (`.box.lab` or its own h2): what the assignment asks, which concepts it tests,
   how to think about it, typical pitfalls. Never the finished answer.
6. **Check yourself**: `<div class="quiz" data-set="1">`, 8 to 12 items (see quiz-and-cards.md).
   Optional quick checks mid-page with other set names.
7. **Flashcards**: `<div class="flashcards">`, 12 to 25 cards.
8. **Recap**: `.box.recap`, one paragraph. Optionally "questions an examiner might ask".

Target 45 to 90 minutes of study per module; typical pages are 40 to 90 KB of HTML.

---

## Quantitative STEM (math, physics, engineering, statistics, economics models)
Section shape: **intuition → worked example with small real numbers → formula → check**.
- Every symbol in a formula explained in words; KaTeX `\( \)` inline, `$$ $$` display.
- Worked examples show every arithmetic step; long ones go in a `.stepper`.
- Fade the help: one fully worked example, then a second where the learner does the last step
  (`.step.try`), then a practice problem with only the answer in a `<details>`.
- Derivations: one step per line, each with a short reason ("divide both sides by n").
- Widgets: sliders that change parameters and redraw a plot (`UI.line`, `UI.scatter`; for data
  summaries `UI.histogram`, `UI.boxplot`, `UI.dotplot`), calculators
  that recompute a result, sampling/simulation buttons (draw 100 samples, show the histogram).
- Quiz: compute-a-value items (numeric options built from typical mistakes), "which formula applies",
  interpret-a-graph items, plus open "explain why" questions.
- Pitfalls: units, sign errors, confusing similar formulas (say which conditions pick which).
- Methods: use the course's own method where several exist (quartiles, percentiles, rounding,
  sample vs population formulas) and say on the page which one it is, plus what calculators or
  software give instead when it differs, so the learner is not thrown by a different number. Mark
  anything that does not come from the course materials as an outside note, and keep it outside
  the `.src` citation.

## Computing and data (programming, data science, ML, software engineering)
Section shape: **concept → minimal code → its real output → what to change**.
- Code mirrors the course's notebooks/labs (same libraries, variable names, data).
- Always show the printed output in a second `<pre>` labelled Output; compute it, never guess.
- First time a programming idea appears (variable, function, loop, index, type), give an analogy.
- Use `.codewalk` for walking through a longer file line by line.
- Widgets: re-implement the algorithm in JS on tiny data (tokenizer, gradient step, sort, query).
- Quiz: "what does this print", "which line has the bug", "which approach fits this data size",
  complexity and trade-off questions.

## Natural and life sciences (biology, chemistry, earth science, lab courses)
Section shape: **phenomenon → mechanism (step by step) → evidence/experiment → application**.
- Processes as numbered `.stepper` stages or a mermaid flowchart; structures as labelled inline SVG.
- Experiments: question, setup, variables (independent, dependent, controlled), result, conclusion.
- Widgets: process steppers, simple models (enzyme rate vs temperature, population growth),
  classification exercises (click to sort organisms/compounds into groups), unit conversions.
- Quiz: predict-the-outcome ("if X is blocked, what happens to Y"), identify the control, read a
  graph or table from the course.

## Social sciences (psychology, sociology, political science, economics concepts, education)
Section shape: **concept → classic study or dataset → how it was measured → critique**.
- For each key study: research question, method, sample (with counts), finding, limitation.
- Distinguish theories that compete: a `.compare` block with the same criteria for each.
- Widgets: interpret a small dataset (bar chart with toggles), a survey-design checker, a "which
  theory explains this case" sorter, a correlation-vs-causation spotter.
- Quiz: apply a theory to a new case, spot the flaw in a study design, match concept to example.

## Humanities (history, philosophy, literature, religion, art history, area studies)
Section shape: **context → primary source → interpretation → debate**.
- Chronology with `<ol class="timeline">`; who, where, why, and what changed.
- Primary sources in `.box.source` with exact short quotations and citations; then a plain-words
  reading, then what scholars argue about it.
- Arguments (philosophy, essays): lay out premises and conclusion as a numbered list, then the
  strongest objection and reply.
- Literature: passage, then close reading (diction, imagery, structure), then theme.
- Widgets (non-numeric): put-events-in-order, match quote to author or period, argument mapper
  (click premises that support a conclusion), map or timeline explorers, cause-and-effect sorters.
  If a module truly has nothing to compute, one well-designed exercise beats two decorations.
- Quiz: identify the source/period, which interpretation a passage supports, which premise an
  objection attacks, short open questions in the style of the course's essay prompts.

## Languages (foreign language courses, linguistics)
Section shape: **situation/dialogue → vocabulary → grammar pattern → practice**.
- Vocabulary in `<table class="vocab">` (word, pronunciation `td.say`, meaning, example sentence).
- Grammar: the pattern, three example sentences, the exceptions, then a contrast with the learner's
  native language when it causes errors.
- Widgets: conjugation/declension drill with instant feedback, fill-in-the-blank, sentence builder
  (click words in order), listening is out of scope unless the course provides audio files.
- Flashcards carry most of the vocabulary load (both directions for core words).
- Quiz: choose the correct form, translate, spot the error, choose the natural reply in a dialogue.

## Professional fields (business, law, medicine, nursing, public health, policy)
Section shape: **framework or rule → worked case → decision → consequences**.
- Frameworks (SWOT, IRAC, SOAP notes, diagnostic criteria) as a template, then filled in with a
  `.box.case` from the course.
- Law: rule, elements, case holding, how the elements apply to new facts.
- Medicine/health: presentation, mechanism, diagnosis criteria, management, red flags; never
  personal medical advice.
- Widgets: decision trees the learner walks through, calculators the field uses (break-even, NPV,
  dosage per kg, risk scores) with the course's numbers, case sorters.
- Quiz: case vignettes ("which next step"), apply the framework, identify the missing element.

## Arts, design and music
Section shape: **work or technique → what to notice → why it works → try it**.
- Show works only from the course materials or with clear citation; describe what to look or
  listen for.
- Widgets: color/typography/composition playgrounds (sliders), rhythm or interval drills,
  "identify the style" sorters.
- Quiz: identify technique or period, explain an effect, compare two works.

---

## Exam and defense packs (optional extras)
When the learner has a deadline, add pages under `extras` in `course.js`:
- **Cram sheet**: the 20 things to know, numbers and definitions to memorise, the most likely
  questions with short answers, and a "night before" study order with time estimates.
- **Question bank**: all module quizzes plus extra exam-style items in one page, with filters
  (all / multiple choice / open / wrong last time), a random 10-question mock, and a "clear my
  answers" button (`COURSE.clearQuizScores(keys)`).
- **Project defense prep** (group projects): each design decision as "what we chose, the
  alternatives, why", slide-by-slide notes and a speaking outline for the learner's own oral
  practice, and likely examiner questions. Speaking notes are practice material, not text to
  submit.
Give these pages `data-track` on `<html>` for "got it" buttons, and their own data file in
`extraData` when they have quizzes or cards.
