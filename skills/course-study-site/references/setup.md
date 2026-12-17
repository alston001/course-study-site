# Setup questions and saved preferences

Ask these once, when the skill is installed (see `INSTALL.md` at the repository root) or, if it was
installed without them, the first time the skill is used. Save the answers so no later session asks
again. Every AI tool reads the same file, so a user who installs the skill in Claude Code and in
Codex answers only once.

## Where the answers live
`~/.course-study-site/preferences.json` (on Windows `%USERPROFILE%\.course-study-site\preferences.json`).
It sits outside the skill folder on purpose: updating or reinstalling the skill replaces that
folder, and the answers must survive.

- Read it at the start of every build. Use its values as the defaults in the interview and do not
  ask those questions again; the user can still change an answer for one site.
- Write it only with the user's agreement, and change it only when they ask ("from now on ...").
- It holds preferences, never personal details: no names, email addresses, school names or
  course files. An age range, not a birthday.

## The questions
Ask in one short message, in the language the user is writing in, in plain words with no jargon.
Number them, give the default in brackets, and say that "I don't know" is a fine answer (use the
default). Do not ask what you can find out yourself (operating system, Python, Node.js).

1. **Language.** Which language should I use with you and on the study sites? [the language you
   are writing in]
2. **Who will study.** Who will use the sites: you, your child, your students, or someone else?
   [you]
3. **Age.** How old is that person? Under 13, 13 to 17, or 18 or older? [18 or older]
4. **Computer comfort.** Are you new to computers, or comfortable with them? [new]
5. **AI chat on the site.** Should the sites have a chat panel where the learner asks an AI about
   the page? No, yes with Claude, yes with Codex, yes with Antigravity, yes with another AI, or
   decide later. [decide later; if you are Codex or Antigravity, offer that one first]
6. **Other AI tools.** Besides this one, do you use another AI tool that should get the skill too
   (for example Claude Code, Codex, Cursor, Gemini CLI, GitHub Copilot)? [only this one]

## What the answers change
- **language**: the UI, the explanations, the tutor, and how you talk to the user.
- **learner and age**:
  - Under 18: no chat panel by default. Consumer AI accounts generally require users to be 18 or
    older (check the provider's current terms), and a child alone with a chat window can ask it to
    do their homework. Explain this in one sentence; build the chat panel only if the parent asks
    for it and will supervise, and then tick "Guide me with questions" by default.
  - Under 18: also write for that age: short sentences, everyday words, no English terms unless the
    course teaches them, shorter quizzes, and no "Bloom level" wording on screen.
  - A parent or teacher building for someone else: the person you talk to is not the learner. Ask
    them about the learner, and explain how to hand the site over (which file to double-click, and
    to export progress from the review page before clearing the browser).
- **computer comfort "new"**: do every step yourself, explain each one in one plain sentence, never
  ask the user to type a command, and prefer lite mode (nothing to install for the learner). Before
  a long build, ask them to keep the computer plugged in and awake.
- **chat**: `"no"` sets `chat: false` in every spec; `"claude"`, `"codex"`, `"antigravity"` or `"openai"` sets the provider;
  `"later"` asks during the interview as usual.
- **agents**: install the skill for each of those tools too (see `INSTALL.md`).

## File format
```json
{
  "version": 1,
  "language": "zh-Hant",
  "learner": "child",
  "learnerAge": "13-17",
  "experience": "new",
  "chat": "no",
  "agents": ["codex", "claude-code"]
}
```
- `language`: a BCP 47 tag (`en`, `zh-Hant`, `ja`, `es`, ...).
- `learner`: `self`, `child`, `student` or `other`.
- `learnerAge`: `under-13`, `13-17` or `18+`.
- `experience`: `new` or `comfortable`.
- `chat`: `no`, `claude`, `codex`, `antigravity`, `openai` or `later`.
- `agents`: ids as the `skills` installer names them (`claude-code`, `codex`, `cursor`,
  `gemini-cli`, `github-copilot`, ...).

Missing or unknown values mean "use the default and ask during the interview if it matters".
