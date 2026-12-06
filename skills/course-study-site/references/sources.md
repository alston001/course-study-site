# Reading and mapping course sources

The site must reflect *this* course: its order, its examples, its emphasis, its assignments. Generic
textbook content is the failure mode. Map before you write.

## Step 1: inventory
List every file under the course folder (skip the site folder, `.git`, caches). For each, note type,
size and a guess at what it is. Then open each one far enough to confirm: cover page, table of
contents, first and last pages, slide titles. **Filenames lie** ("final_v2.pdf", "lecture.pdf").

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

## Copyright and privacy
- The site is for the learner's private study, but still: explain in your own words, quote briefly,
  and cite. Do not embed whole slide decks or chapters.
- Slide images (exported PNGs) may be shown for the learner's own course when it helps explain them.
- Keep other people's names (classmates, team members) only where the learner needs them (for
  example, who did which part of a group project), and never in anything public.

## Keeping the site in sync
`tools/check_sources.py` hashes every source file. After the build, run it once with `--accept` to
record the baseline. Add `sources.rules` in `course.js` so new files map to the right module.
