# Installing course-study-site (instructions for the AI agent)

You are an AI coding agent (Claude Code, Codex, Cursor, Gemini CLI, GitHub Copilot or another)
and the user asked you to install this skill. Follow these steps in order. Talk to the user in the
language they write in, in plain words: many users are new to computers.

## 1. Ask the setup questions first
Before installing anything, ask the six questions in
[`skills/course-study-site/references/setup.md`](skills/course-study-site/references/setup.md)
(raw: https://raw.githubusercontent.com/alston001/course-study-site/master/skills/course-study-site/references/setup.md),
in one short message, with the defaults shown. Wait for the answers. If
`~/.course-study-site/preferences.json` already exists, show what it says and ask only whether to
keep it.

## 2. Check the computer yourself
Do not ask the user about these; find out:
- the operating system;
- whether `npx` (Node.js) works;
- whether Python 3.9 or newer is there (`python3 --version` on macOS and Linux, `python --version`
  on Windows). It is optional: only the chat panel needs it.
Tell the user only what affects them, in one or two sentences. Do not ask them to install anything
now.

## 3. Install
Install for the user (all projects), not into one project, for this tool and every tool they named
in question 6.

With Node.js:

```sh
npx skills add alston001/course-study-site -g -a <agent> --copy
```

`<agent>` is the installer's id: `claude-code`, `codex`, `cursor`, `gemini-cli`,
`github-copilot` (several: repeat `-a`). If `npx skills add --help` shows a different id for this
tool, use that.

Without Node.js, copy the folder `skills/course-study-site/` from the repository (download it, or
`git clone`) into the tool's skill folder:

| Tool | Skill folder |
|---|---|
| Claude Code | `~/.claude/skills/course-study-site/` |
| Codex | `~/.agents/skills/course-study-site/` |
| Cursor | `~/.cursor/skills/course-study-site/` |
| Gemini CLI | `~/.gemini/skills/course-study-site/` |
| GitHub Copilot | `~/.copilot/skills/course-study-site/` |

For any other tool, use its own folder for user-level skills. The skill adds no hooks and runs
nothing when it is installed.

## 4. Save the answers
With the user's agreement, write their answers to `~/.course-study-site/preferences.json`
(format in `setup.md`). No names, email addresses or school names. This one file serves every AI
tool, so the user answers only once.

## 5. Tell the user how to start
In two or three plain sentences: what was installed and for which tools, that nothing on the
computer changed apart from that, and one example request in their language, for example
"Make a study site from the files in this folder. The test is in three weeks." If they are new to
computers, add: "Put the course files in one folder, open that folder in me, and say that
sentence."

---

## 中文說明
這份是給 AI 看的安裝步驟。你只要對自己用的 AI 工具（Claude Code、Codex 或其他）說：

> 幫我安裝 https://github.com/alston001/course-study-site 這個 skill，照它的 INSTALL.md 做。

AI 會先用你的語言問你六個簡單問題（使用語言、誰要讀、年齡、熟不熟電腦、要不要 AI 聊天、還有沒有用其他 AI 工具），再幫你裝好。答案會存起來，之後建站就不會重問；換另一個 AI 工具也會讀同一份設定。學習者未滿 18 歲時，預設不放 AI 聊天功能。
