# Verification: ch1 (lite demo)

Checked by a separate agent against sources/ch01.md, with no Node available (validator rules
checked by hand, then confirmed with `node tools/validate.js`: 0 errors, 0 warnings).

About 120 claims checked: 115 confirmed, 1 wrong, 3 minor, 2 unclear (the book is inconsistent).

Fixed after the check:
- Frequency table warning (Example 1.18): the book says the entries for 2, 3, 10 and 18 are wrong,
  not only that 2 was left out.
- Double-blind quiz explanation: removed "single blinding", a term the book does not use.
- Why It Matters: "most numbers in the news are sample information" (the book's wording) instead
  of "almost every number".
- Sample size box: replaced an unsourced comparison with the book's statement that a few hundred
  observations are enough for many purposes.
- Frequency stepper: rows labelled by hours, not row number.

Left as is (the book is inconsistent, the page follows the sensible reading):
- Confounding example in 1.4 (the student's study time).
- De Anza 9,200 students: full time, as in Table 1.2 (the prose says part time).

Errors in the book that the page avoids: Example 1.18 (.1052 should be .1053), Example 1.19
(823,356 should be 823,856), Try It 1.12 (a simple random sample called systematic).
