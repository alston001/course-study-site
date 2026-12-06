# Brief (demo learner)

This is a public demo of the course-study-site skill. The learner is fictional, so the interview
answers below are the defaults a typical student would give.

- **Learner**: first-year undergraduate in an introductory statistics course. Comfortable with
  arithmetic, rusty on algebra, has never used summation notation. Finds formulas easy to memorise
  and hard to apply.
- **Goal**: midterm on chapters 1 to 3, closed book, calculator allowed. Wants to know which
  formula to use when, and to stop mixing up similar ideas.
- **How they learn**: worked examples with small numbers, then try one alone. Likes multiple
  choice with full explanations.
- **Language**: English for the site and the tutor; the course is taught in English.
- **Materials**: OpenStax *Statistics* chapters 1 to 3, converted to text in `../sources/`
  (CC BY 4.0). No assignments; homework and solutions sections were not copied.
- **Chat panel**: yes.

## Style rules
- Conclusion first, then intuition, a worked example, the formal version, and a check.
- Analogy the first time a new idea appears, from everyday student life.
- Never skip steps in a calculation; show every intermediate line with real numbers.
- One running example per module, reused across sections (pick it from the textbook's own
  examples where possible).
- Separate easily confused pairs explicitly (for example population vs sample, independent vs
  mutually exclusive, mean vs median).
- Small samples as counts ("7 of 20"), percentages only when the source uses them.
- Mark terms with `.term` the first time and add them to the glossary.
- Quizzes mostly multiple choice; explain the right answer and why each other option is wrong.
  Never refer to option letters.
- No em dashes or en dashes in visible text (`style.noDash` is on). Use commas, colons or "to".
- Cite textbook sections like `<span class="src">Statistics §2.7</span>`; on quiz items and cards
  use `src: "§2.7"`.
- Explain in your own words. Short quotations from the textbook with citation are fine; never copy
  whole paragraphs, and never copy end-of-chapter homework or solutions.

## Decisions after the pilot
- Pilot ch2 approved after the fact check (`_notes/verify/ch2.md`). Keep its structure: hero chips,
  objectives, 2-item pretest, Why It Matters, a running textbook example, steppers with `try` steps,
  a mid-page check, a Check Yourself quiz, and flashcards.
- Anything that does not come from the textbook (software behaviour, invented illustrations) is
  marked as an outside note or a hypothetical, and kept out of `.src` citations.
- When an example's numbers are changed, `src` says "adapted from".
