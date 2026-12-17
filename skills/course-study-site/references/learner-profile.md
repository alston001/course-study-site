# Learner profile and style rules

The site is for one learner. Everything (depth, pace, analogies, quiz style) follows from who they
are. Write the answers to `<site>/_notes/brief.md` and keep it updated after the pilot module.

## Interview: ask only what the files cannot tell you
Ask in the learner's language, a few questions at a time, and offer sensible defaults.
1. **Background**: field of study, prior knowledge of this subject and its prerequisites (math,
   programming, the language, the period…). What did they find hardest so far?
2. **Goal and deadline**: final exam (format? open book? oral?), project defense, certification,
   or long-term notes? By when? This decides whether to add an exam or defense pack and where the
   home page's "start here" route points. A known exam date goes in the spec as `examDate`
   (`YYYY-MM-DD`): reviews are then scheduled to finish before it.
3. **How they learn**: do they forget quickly? Prefer analogies, worked examples, diagrams? Like
   multiple choice or open questions? Want to practise answering out loud?
4. **Language**: which language should the site and the tutor use (any language; English and
   Traditional Chinese need no translation step)? Is the course taught in another language? How
   should technical terms appear (for example "English（中文）", or the course language only)?
5. **Materials**: where are they, and are any off limits (answer keys, other students' work)?
   Which of their own work (assignments, notes) may be referenced?
6. **Chat panel**: do they have Claude Code (desktop app or CLI) and want the "ask Claude" panel?
   Phone access (needs Tailscale, free for personal use)?

## Default style rules (adjust per learner; record the final set in brief.md)
These came from a learner with no background who said "I organised everything but never learned
it". They work well as defaults; drop the ones the learner does not need.
- **Conclusion first**, then details. Direct tone. Address the learner as "you" (你).
- **Analogy the first time** a new idea appears, from everyday life.
- **Never skip steps** in a calculation, derivation or argument. Show the intermediate lines.
- **Examples with their result**: code with its printed output, a calculation with its numbers, a
  rule with a sentence that follows it, a framework with a filled-in case.
- **One running example** per module, reused across concepts, so the learner is not re-learning
  the setup every section.
- **Separate independent axes** explicitly when two ideas are easy to confuse (for example "task
  type" vs "method": look at the output, not the process).
- **Small samples as counts**: under 100, write "17/173", not "9.8%".
- **Terms**: mark a term the first time (core terms every time) with `.term` and add it to the
  glossary. For bilingual learners use "English（中文）" visible text. End each h2 section with a
  short list of its terms if the learner wants it.
- **Quizzes**: mostly multiple choice. Explain why the right answer is right (the learner may have
  guessed) and why each wrong option is wrong; model elimination ("rule out the first option
  because…"). Never refer to option letters.
- **No em dashes** ("—") if the learner finds them hard to read; set `style.noDash` so the
  validator checks.
- **Code** (if any): comments in English, no other language inside code; explanations go outside.

## Sensitive subjects
If the course touches self-harm, abuse, violence or medical crises, keep examples at the level the
course itself uses, reuse its existing examples, and do not write new graphic content.
