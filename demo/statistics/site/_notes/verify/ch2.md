# Verification: ch2 Descriptive Statistics

A separate agent checked `modules/ch2.html` and `data/ch2.js` against `sources/ch02.md`. It recomputed
every number in Python and hand-checked each widget.

Verdicts: about 190 confirmed, 2 wrong, 7 not in the sources, 2 unclear. No dashes, and no
instructions aimed at an AI in the source.

| Where | Finding | Fix applied |
|---|---|---|
| §2.2 histogram stepper | The reasons for the 0.05 offset and for rounding the width up were swapped; "never down" was invented | Reasons corrected, and the page notes that 1.76 would also work (Ex 2.9) |
| Outlier widget | Column labelled "With 300 (textbook)", but the textbook does not give the mean or s | Relabelled "With 300 (computed)" |
| Quartile method box | The TI-83/84 and Excel comparison is not in the textbook | TI claim removed; the Excel note is marked as coming from outside the textbook |
| "Two textbook methods" box | "Usually agree" was unsupported, and the box missed the counting method of Ex 2.17 | Rewritten to name all three location methods |
| Pretest 1 | Cited Example 2.28 but changed its numbers | src now reads "adapted from §2.5, Example 2.28" |
| Measures of center | Said the mode is "the only one" of the three that works for categories | Now says the mode "also works for categories" |
| Bar graph box | Said bars "can be reordered", which the source does not say | Removed |
| Percentile warning | "55 percent can be the 90th percentile" | Reworded as a hypothetical ("could") |
| Supermarket box | Made-up waits sat inside the §2.7 citation | Moved out of the citation and marked as imagined |
| Data lab percentile | The rule for positions outside the data is not in the textbook | The message now says the lab adds this rule |
| Chapter flowchart | Mentions the contents of chapters 1 and 3 | Kept: course context from the book's table of contents |

Textbook issues the writer noticed (left as is; the page follows the worked examples):
- The §2.6 review swaps the figure numbers for left and right skew.
- The §2.2 review puts frequency on the x-axis.
- The frequency polygon text says "upper endpoint", but its example uses midpoints.
- The grouped standard deviation formula in the Formula Review gives σ, not s.
- Example 2.36 has a typo, "x + μ".
