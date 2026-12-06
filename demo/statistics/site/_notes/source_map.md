# Source map

All sources are plain-text conversions of OpenStax *Statistics* (Rice University, CC BY 4.0,
https://openstax.org/books/statistics), one file per chapter, in `../sources/`. Each file contains
the chapter introduction, every numbered section, Key Terms, Chapter Review and (ch2, ch3) Formula
Review. Sections are separated by lines like `========== SECTION: 2.7 ... ==========`. Figures are
omitted (only their alt text remains), and math is flattened MathML between `$` signs, so check
formulas by recomputing them. Homework, practice and solutions were not copied.

| Module | Source | Sections | Official objectives (from the chapter introduction) |
|---|---|---|---|
| ch1 Sampling and Data | `sources/ch01.md` | 1.1 to 1.6, Key Terms, Chapter Review | Recognize and differentiate between key terms; apply various types of sampling methods to data collection; create and interpret frequency tables. |
| ch2 Descriptive Statistics | `sources/ch02.md` | 2.1 to 2.8, Key Terms, Chapter Review, Formula Review | Display data graphically and interpret stem-and-leaf plots, line graphs, bar graphs, frequency polygons, time series graphs, histograms, box plots and dot plots; recognize, describe and calculate measures of location (quartiles, percentiles), center (mean, median, mode) and spread (variance, standard deviation, range). |
| ch3 Probability Topics | `sources/ch03.md` | 3.1 to 3.6, Key Terms, Chapter Review, Formula Review | Understand and use the terminology of probability; determine whether two events are mutually exclusive and whether two events are independent; calculate probabilities using the addition rules and multiplication rules; construct and interpret contingency tables, Venn diagrams and tree diagrams. |

Check the objectives against the "Chapter Objectives" list at the top of each file before using them.

## Notes and gaps
- 1.5, 1.6, 2.8 and 3.6 are class experiments / labs: use their setups as ideas for widgets, not as
  teaching text.
- Figures (graphs, Venn diagrams) are missing; redraw them as widgets or Mermaid where needed,
  using the numbers in the surrounding text.
