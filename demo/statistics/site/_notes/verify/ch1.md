# Verification: ch1 Sampling and Data

A separate agent checked `modules/ch1.html` and `data/ch1.js` against `sources/ch01.md`, recomputed
the numbers in Python and hand-checked the three widgets.

Verdicts: about 170 confirmed (all 17 quiz items, all 23 cards, 39 of 40 glossary entries, all
widgets), 1 wrong, 4 not in the sources, 3 unclear. No dashes, and no instructions aimed at an AI.

| Where | Finding | Fix applied |
|---|---|---|
| Frequency tables, commute check | The explanation of why the total is 18 named only two of the four wrong rows; those two cancel each other out | All four rows are now named (2, 3, 10, 18), with a citation of Ex 1.18 |
| Glossary: descriptive statistics | "median and standard deviation" is not in §1.1 | Now reads "with graphs and with numbers, for example an average" |
| Levels: dollars are ratio level | The book does not classify money by level | Marked as the page's own example |
| Intuition boxes (soup, class party, ladder) | Analogies not taken from the book | Kept: `.box.intuition` is the skill's analogy box by design, and none of them sits in a citation |
| Later chapters named by number | Course navigation; "Chapter 3 builds probability on this" was unsupported | That sentence was removed; the rest kept as navigation |
| §1.4 power of suggestion | "ran" is not in the quoted study | Now reads "posted times almost as fast" |
| Sample 3, "one from each discipline" | A reasonable reading, but the book does not say so | Kept |
| Sampling lab systematic step k = 5 | Follows the formula in Key Terms; Try It 1.12 uses a step of 10 | Kept |

Textbook issues the writer noticed:
- Table 1.2 says "full-time", but the text calls the same students part-time.
- Try It 1.12 calls a simple random sample "systematic".
- Stratified sampling is described both as equal-size and as proportionate.
- randInt(0, 30) is used for a roster numbered 00 to 31.
- Example 1.18 prints "1052" where it means .1053.
- Example 1.19 prints 823,356 where it means 823,856.
