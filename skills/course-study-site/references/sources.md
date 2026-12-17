# Reading and mapping course sources

The site must reflect *this* course: its order, its examples, its emphasis, its assignments. Generic
textbook content is the failure mode. Map before you write.

## Step 1: inventory
List every file under the course folder (skip the site folder, `.git`, caches). For each, note type,
size and a guess at what it is. Then open each one far enough to confirm: cover page, table of
contents, first and last pages, slide titles. **Filenames lie** ("final_v2.pdf", "lecture.pdf").

### Is this a course?
This skill teaches a body of material with a beginning and an end: a course, a textbook, a training
programme, an exam syllabus. Some folders are something else: years of personal notes, an
investment or research journal, a news clipping archive, a company or project wiki. Signs: no
syllabus or ordered units, many short dated notes, the same topics revisited over time, lots of
news and opinion. Pages built from such a folder come out thin, because most of it is information
to look up, not ideas to learn, and building all of it uses a lot of AI usage.

If the folder looks like that, say so before mapping, and offer:
- **Methods only**: build modules for the reusable skills inside it (for investment notes: reading
  the three financial statements, valuation steps, how to break down an industry), using the notes
  as worked examples. Leave the item-by-item updates out.
- **A question-answering tool instead**: for "ask anything about my notes", a retrieval-based tutor
  app (for example DeepTutor, open source) fits better: it looks things up per question instead of
  writing everything in advance.

### Estimate the size before writing
After the inventory, tell the user in two lines: how many modules you plan, and roughly how much
material that is (files, pages or slides). Each full module means reading its sources and writing a
long page plus its quiz, so usage grows with the module count. Above about 8 modules, or when the
user's plan has tight limits (for example a Plus or Pro subscription rather than an API budget),
suggest narrowing the scope, lite mode, or building on demand (SKILL.md step 5).

## Step 2: source map (`<site>/_notes/source_map.md`)
For each module: the files and page/slide/time ranges that cover it, the official learning
objectives (from the syllabus or LMS page), the related assignment, and anything the instructor
stressed. Also note gaps: topics with thin coverage, where you will say less rather than invent.
When a source says "there are three kinds of X", every kind gets its own treatment on the page.

## How to read each type
| Type | How | Notes |
|---|---|---|
| PDF (slides, readings, papers) | Read with page ranges; for scanned PDFs, OCR first or read as images. | Cite pages: `<span class="src">Lecture 3, p. 12</span>`. |
| PowerPoint / Word / Excel | Convert to Markdown (e.g. a document-conversion skill, or `python-pptx` / `python-docx`), or export slides to PNG to show them. | Speaker notes often hold the real explanation. |
| Jupyter notebooks | Extract only the cells, not the huge outputs: `python -I -c "import json,sys;nb=json.load(open(sys.argv[1],encoding='utf-8'));[print('#### ['+c['cell_type']+']\n'+''.join(c['source'])) for c in nb['cells']]" FILE` | Reuse the course's variable names and data in examples. |
| LMS exports (Canvas, Moodle, Blackboard pages saved as HTML/Markdown) | Read as text. | Usually holds the official objectives and assignment specs. |
| Lecture transcripts (ASR) | Grep across all of them for the module's keywords, read only matching stretches. | Noisy: misheard terms, cross-talk, off-topic chatter. Paraphrase the instructor's emphasis and analogies in a `.box.prof`, cite the date. Never invent quotes. |
| Subtitle files (.srt/.vtt) | Strip timestamps, then treat as transcripts. Keep timestamps for citations. | |
| Textbook chapters | Use for definitions and depth; follow the course's order, not the book's. | Do not copy long passages; explain in your own words. Short quotations with citation are fine. |
| The learner's own work (assignments, notes) | Reference it to explain how to think; it is what they may be asked about. | Never complete unfinished graded work for them. |
| Answer keys / solutions | Use only to judge depth. Never reproduce them. | |
| Video-only courses | Not handled by this skill's tooling yet. If the learner has transcripts or subtitles, use those. | |

## Facts, news and guesses
Not everything in a folder is equally true. Course slides and textbooks are mostly established,
but readings, news clippings and the learner's own notes mix facts with reports and opinions. Sort
every claim you use into one of four kinds:

| Kind | Typical sources and wording | On the page |
|---|---|---|
| Established | Official documents: textbooks, slides, filings and financial reports, official announcements, published data | Write it normally with a `.src` citation and a date where it can change ("as of March 2026"). |
| Reported | News, analyst notes, "sources say", supply chain talk, social media; "reportedly", "rumoured", "according to" | `<span class="cert news"></span>` before it; say who reported it and when. |
| The learner's own view | Their notes: "I think", "my estimate", "should", "target price", "probably" | `<span class="cert guess"></span>` before it; keep it apart from the facts, for example in its own paragraph. |
| Cannot tell | No source, unclear author or date | `<span class="cert unsure"></span>`. Do not guess: list these for the user to sort (the validator counts them). |

When unsure between two kinds, pick the less certain one. Numbers that change over time (prices,
forecasts, market share) always carry the date they refer to. Quizzes and flashcards test only
established facts and methods (`references/quiz-and-cards.md`).

## Copyright and privacy
- The site is for the learner's private study, but still: explain in your own words, quote briefly,
  and cite. Do not embed whole slide decks or chapters.
- Slide images (exported PNGs) may be shown for the learner's own course when it helps explain them.
- Keep other people's names (classmates, team members) only where the learner needs them (for
  example, who did which part of a group project), and never in anything public.

## Keeping the site in sync
`tools/check_sources.py` hashes every source file. After the build, run it once with `--accept` to
record the baseline. Add `sources.rules` in `course.js` so new files map to the right module.
