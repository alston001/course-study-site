# Quizzes, flashcards and glossary (`data/<id>.js`)

```js
COURSE.register({
  id: 'w03',
  objectives: [ { id: 'o1', text: 'Explain opportunity cost and compute it for a simple choice.' } ],
  glossary: [ { term: 'opportunity cost', en: 'Opportunity cost', def: 'The value of the best option you gave up.' } ],
  cards:    [ { front: 'Opportunity cost', back: 'What you give up by choosing one option over the next best one.', hint: 'optional', src: 'Ch. 1, p. 6' } ],
  quiz: [
    { set: '1', obj: 'o1', src: 'Lecture 3 slides, slide 14', q: 'Question?', options: ['…', '…', '…', '…'], answer: 2,
      why: ['why option 1 is wrong', 'why option 2 is wrong', 'why option 3 is RIGHT', 'why option 4 is wrong'],
      explain: 'The reasoning, ideally by elimination.', hint: 'optional nudge' },
    { set: '1', obj: 'o1', src: 'Ch. 1, pp. 6 to 8', q: 'Open question?', answer: 'Model answer.',
      rubric: ['point a strong answer must make', 'second point', 'third point'] },
    { set: 'pre', obj: 'o1', q: 'A pretest question, asked before the lesson', options: ['…', '…', '…'], answer: 0, why: ['…', '…', '…'] }
  ]
});
```
Strings may contain HTML and KaTeX (`\\( … \\)` with doubled backslashes). `id` must equal the file
name. Check syntax with `node tools/validate.js` (no Node: read the file carefully for unbalanced
quotes, brackets and missing commas; the verifier checks it again).

## Sources, objectives and scoring
- **`src` on every question and card**: where in the learner's materials the answer comes from, as
  the learner would look it up ("Lecture 3 slides, slide 14", "Reading 2, p. 41", "Lab 1 handout").
  The site shows it under the explanation, so the learner can check anything that looks wrong. If
  you cannot point to a place in the materials, the question is probably not grounded: rewrite it
  or drop it. The validator counts questions without `src`. When you change an example's numbers,
  write "adapted from …" so the learner does not look for numbers that are not there.
- **`objectives`** lists the module's learning objectives (the course's own wording, made plain).
  Tag each question with `obj` (one id or a list). Every objective needs at least two scored
  questions (multiple choice, or open with a rubric; pretest items do not count). The validator warns
  below two. The
  module page then shows each objective as solid, review again or not tested yet, and the review
  page lists the weak ones across the course.
- **Scoring**: the first answer each time a question is shown counts; "Try again" is practice only.
  The first answer ever is kept as the first-try result (shown on the module card and in the quiz
  summary). Missed questions come back in the review page's mixed quiz right away, right answers
  after 1, 3, 7, 21 and 60 days.
- **Open questions get a `rubric`**: two to four short points a strong answer must make. After
  revealing the model answer the learner ticks the points they made; that self-check is the score.
  Write points that can be checked by reading ("names the Declaration of the Rights of Man"), not
  vague ones ("good understanding").
- **Pretest** (optional, good for courses where learners have misconceptions): two or three
  questions with `set: 'pre'`, placed before the first section with `<div class="quiz" data-set="pre"></div>`.
  The site tells the learner that wrong answers are expected. Ask about the idea the module will
  correct, not about vocabulary the learner has not met yet.
- **Never reorder, insert into or delete from `quiz` and `cards` in a site that is in use.** Each item
  is known by its position (unless it has its own `key`), and the learner's scores, schedule and
  reports are stored under that. Fix an item in place; add new items at the end; to remove one, leave
  it where it is and add `retired: true`.
- Learners can press ⚑ on any question or card to report a problem; see "Reported problems" in
  `SKILL.md`, step 8.

## Quiz rules
- **8 to 12 items in the module's main quiz** (open questions count toward the 12), mostly multiple choice, including 2 or 3 open questions in
  the style a strict examiner would ask (oral or written, matching the course's assessment). Pretest
  items and short in-page checks (a `.quiz` with its own `data-set` between sections) come on top of
  these.
- **Explain every option**: `why[i]` for each option, including the correct one, because the learner
  may have guessed right. When they pick wrong, the site shows why their choice is wrong *and* why
  the right one is right. `explain` gives the overall reasoning; elimination works well.
- **Never refer to option letters** ("A is wrong", "rule out B"). Options are shuffled at runtime;
  the validator flags letter references, and such questions are left unshuffled.
- **Balance the answer positions in the data anyway** (no position over half of a module's items).
  Shuffling hides bias on screen, but question banks and exports read the data.
- **Distractors are real mistakes**: the misconception from the page, a near-miss formula, the
  answer to a different question, an overgeneralisation. No joke options, no "all of the above".
- **Mix the thinking levels**: roughly half recall/understand ("which definition"), the rest apply
  and analyse (new case, predict, compute, critique). Introductory modules lean on recall; later
  ones on application.
- **Numbers**: compute them; build numeric distractors from typical slips (forgot to square, used
  the wrong base).
- Mid-page quick checks: a `<div class="quiz" data-set="mid1">` right after a hard section, with one
  or two items whose `set` is "mid1".

## Flashcards
- **12 to 25 per module**. Front: a term, a question, a date, a formula name. Back: the crisp answer
  in one or two lines (HTML/KaTeX allowed).
- One fact per card. Split cards that need "and".
- Languages: core vocabulary both directions (word → meaning, meaning → word) as separate cards.
- The review page schedules cards with Leitner boxes (10 min, 1 day, 3, 7, 21 days).

## Glossary
- Every `.term` used on a page needs an entry whose `en` matches its `data-en` (the validator lists
  missing ones). 10 to 40 entries per module; a dense chapter may need the upper end. A module page
  loads only its own data file, so every `.term` on it needs an entry in that module's glossary,
  even when another module defines it too. Reuse the same `en` key and a consistent definition: the
  glossary page merges entries with the same key. The validator warns when a page relies on another
  module's entry.
- `term`: the name as displayed in the site language. `en`: the English (or canonical) key; for an
  English-only site it equals the term. `def`: one plain sentence in the site language, precise and
  not circular (do not define a word with itself).
- The glossary page merges entries with the same `en` across modules and links back to each module.
