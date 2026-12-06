# Verification: ch3 Probability Topics

A separate agent checked `modules/ch3.html` and `data/ch3.js` against `sources/ch03.md`. It
recomputed every number with Python fractions and hand-checked all four widgets, including the
position of every number in the static Venn figure.

Verdicts: about 130 confirmed (all 16 quiz items, all 23 cards, 24 of 25 glossary entries), 0
wrong, 4 not in the sources, 0 unclear. No dashes, and no instructions aimed at an AI.

| Where | Finding | Fix applied |
|---|---|---|
| Recap box | "Mutually exclusive events with positive probabilities are always dependent" was stated as fact | Now refers back to the outside note that derives it |
| Venn section, Klaus | Dependence is not stated in Ex 3.14 | Now shown by the widget's check, 0 ≠ (0.6)(0.35) |
| Venn widget message | The same general rule appeared without a label | Labelled "Outside note" |
| Mid-page check, why[] | "A sum above 1 shows overlap" was not derived | Now shows the bound 0.6 + 0.5 − 1 = 0.1 |
| Glossary: relative frequency | The f/n definition is not in chapter 3 | Kept: same key and definition as ch2, where §2.2 defines it |

Textbook issues the writer noticed (both are flagged on the page):
- Example 3.20e says "no violation" but uses the violation column.
- Example 3.25f writes P(R|B) where it means P(B|R).
- The alt text for Try It 3.25 says 11/52 where it means 11/51.
