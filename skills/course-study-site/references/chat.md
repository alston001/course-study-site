# The "ask AI" chat panel (optional)

Every page can show a chat panel that answers questions about the page and the course materials.
By default it runs the learner's own Claude Code CLI on their computer through a small local server;
learners who use another AI can switch to any OpenAI-compatible API, including free local models
(see "Using another AI" below). The site works fully without it: opened from `file://`, the panel
shows how to start the server.

## Requirements and cost
- **Python 3** (free) and **Claude Code** (the desktop app or the CLI), signed in, recent enough to
  have the `--restricted` option. With an older version the chat stays off and says to update.
- **Cost**: each question uses the learner's Claude plan (Pro/Max usage limits), or API billing if
  their CLI is set up with an API key. There is no other charge. The server removes
  `ANTHROPIC_API_KEY` from the environment it passes on, so a stray key is not billed by accident;
  sign in with `sign-in` instead.
- Default model `sonnet`; `opus` is stronger but uses limits faster; `haiku` is cheapest. The learner
  can switch in the panel; set the default with `chat.model` in the spec.

## Setup (tell the learner)
1. Run `sign-in` once (`sign-in.bat` on Windows, `sign-in.command` on macOS). It signs in to
   Claude and prints the status.
2. Double-click `start-site` each time. It starts the server and opens
   `http://localhost:<port>/index.html`. Close the window to stop it.
3. If the CLI is not found, set the `CLAUDE_BIN` environment variable to its full path.
4. On macOS, the first time:
   - If a double-click says the file cannot be run or you lack permission, open Terminal in the
     site folder and run `chmod +x *.command` once (the skill sets this, but copying through a zip
     or some sync tools can drop it).
   - If macOS says the file is from an unidentified developer, right-click it, choose Open, then
     Open again. Or skip the launcher and run `sh start-site.command` in Terminal.
   - If `python3` asks to install the command line developer tools, accept, or install Python 3
     from https://www.python.org/downloads/ .
Different sites need different ports (`chat.port`, or the `STUDY_PORT` environment variable).

## Using Codex (`chat.provider: "codex"`)
For learners who use OpenAI's Codex instead of Claude. The server runs `codex exec` once per
question, in the course folder, with the learner's own Codex sign-in (their ChatGPT or Codex plan's
limits; an API key in `CODEX_API_KEY` is ignored so the plan is used, not API billing).

```json
"chat": { "sourcesDir": "..", "provider": "codex", "codex": { "model": "" } }
```

- `codex.model` is optional (empty: Codex's own default). The panel has no model picker.
- `sign-in` runs `codex login`. If the CLI is not on `PATH`, set `CODEX_BIN` to its full path.
- Flags: `--json --skip-git-repo-check --sandbox read-only`, plus `--ephemeral` when this Codex
  has it (no session file is saved). The server keeps the last few turns and sends them back.
- Answers arrive whole, not word by word: `codex exec` reports finished messages only.
- **Weaker confinement than Claude:** Codex's read-only sandbox stops the commands it runs from
  writing files (network use follows Codex's own sandbox settings), but it does not limit reading to `sourcesDir` the way Claude's `--restricted`
  mode does. The prompt tells it to stay in the course folder; tell the learner this, and keep
  private files out of reach on a shared computer. Project MCP servers load only in folders the
  learner has marked as trusted in Codex; do not trust the course folder.
- Not tested against a real Codex here: the tests use a fake CLI that prints the documented JSON
  events. Try one question after setting it up.

## Using Antigravity (`chat.provider: "antigravity"`)
For learners who use Google Antigravity. The server runs the Antigravity CLI (`agy`) headless once
per question, in the course folder, with the learner's own Antigravity sign-in (their plan's
limits).

```json
"chat": { "sourcesDir": "..", "provider": "antigravity", "antigravity": { "model": "" } }
```

- Install the CLI once (it is separate from the Antigravity desktop app): Windows PowerShell
  `irm https://antigravity.google/cli/install.ps1 | iex`; macOS and Linux
  `curl -fsSL https://antigravity.google/cli/install.sh | bash`. Free to install; answers use the
  learner's Antigravity plan.
- `antigravity.model` is optional (empty: the CLI's default; `agy models` lists the names).
- `sign-in` runs `agy login`. If `agy` is not on `PATH` (or in the installer's default folder), set
  `AGY_BIN` to its full path.
- Flags: `--input-format stream-json --output-format stream-json --settings tools/agy_readonly.json`
  (plus `--disable-slash-commands` when available). The prompt goes in on stdin, the answer
  streams back word by word. The server keeps the last few turns and sends them back.
- **Read-only by settings, not by a sandbox.** Antigravity has no read-only mode. The settings file
  uses the default (non-auto) mode, keeps reading inside the course folder, and denies
  `write_file`, `command`, web (`read_url`, `execute_url`, `download_url`) and `mcp` for every
  target; in headless runs anything else that needs approval is refused too. This is weaker than
  Claude's `--restricted` mode: tell the learner, and keep private files out of the course folder.
- If the learner set `"modelProvider": "gemini"` in their own Antigravity settings, the CLI uses
  their `GEMINI_API_KEY` (API billing) instead of the plan.
- Not tested against a real Antigravity CLI here: the tests use a fake CLI that prints the
  documented stream-json events. Try one question after setting it up.

## Using another AI (`chat.provider: "openai"`)
Not everyone uses Claude. Any service that speaks the OpenAI chat-completions API works:

```json
"chat": {
  "sourcesDir": "..",
  "provider": "openai",
  "openai": { "baseUrl": "https://api.openai.com/v1", "model": "<model name>",
              "keyEnv": "OPENAI_API_KEY", "label": "GPT" }
}
```

| Service | `baseUrl` | Key | Cost |
|---|---|---|---|
| Ollama (local) | `http://localhost:11434/v1` | none | Free; runs on the learner's computer, nothing leaves it. Needs a decent computer. |
| LM Studio (local) | `http://localhost:1234/v1` | none | Free; same as above. |
| OpenAI | `https://api.openai.com/v1` | yes | Pay per use (API billing, separate from a ChatGPT subscription). |
| Google Gemini | `https://generativelanguage.googleapis.com/v1beta/openai` | yes | Google AI Studio key; check its current free tier and prices. |
| OpenRouter | `https://openrouter.ai/api/v1` | yes | Pay per use; some models are free with rate limits. |
| Groq | `https://api.groq.com/openai/v1` | yes | Free tier with rate limits, then pay per use. |

Check each provider's own pricing page before relying on it; prices and free tiers change.

**Local models: quality and size.** Tested with Ollama and `qwen2.5:3b` (a 1.9 GB download) on the
demo site: it found the right passages and answered in about a minute, but it also made a clear
mistake (it called two mutually exclusive outcomes "independent"). Small models are fine for
"where is this in my notes" questions, not for checking understanding. Prefer a 7B or larger model
if the computer can run it (roughly 8 GB of free memory), or a hosted API. Ollama runs with a
4096-token context by default and silently cuts a longer prompt, so for local addresses the server
sends fewer passages (about 4500 characters) and only the last 2 turns. If you raise Ollama's
context (`OLLAMA_CONTEXT_LENGTH=8192`), set `chat.openai.maxPassageChars` (for example `9000`) to
send more. Some models answer Chinese questions in Simplified Chinese even when the site is in
Traditional Chinese; say so in `chatPrompt` style rules if it matters.

- **The key never goes in `course.js`.** The server reads it from the environment variable named by
  `keyEnv` (default `OPENAI_API_KEY`) and sends it only to `baseUrl`. `/api/health` and the browser
  never see it. On Windows: `setx OPENAI_API_KEY "<key>"`, then open a new window before
  `start-site`. On macOS: add `export OPENAI_API_KEY=<key>` to `~/.zshrc`.
- **`baseUrl` must be https**, except for this computer (`localhost`, `127.0.0.1`, `::1`). The panel
  says what is wrong if the key, model or address is missing; `sign-in` prints the same status.
- **The AI cannot open files.** The server searches `sourcesDir` (`tools/course_search.py`, a
  keyword index of text, Markdown, HTML, notebooks, Word, PowerPoint and, if `pypdf` is installed,
  PDF files) and sends the best-matching passages with each question, marked as data rather than
  instructions. Answers cite those file names. The study site's own `assets/`, `tools/` and
  `_notes/` are never searched, nor are links (shortcuts) or files whose names look like secrets
  (`token`, `secret`, `password`, `credential`, `.env`…). The server never follows a redirect from
  the API, so the key cannot be passed on to another address. Answers are only as good as the passages found: Claude Code, which
  searches the folder itself, usually does better on broad questions.
- The last few turns of each conversation are kept in the server's memory (not on disk) so
  follow-up questions work; restarting the server clears them.
- `label` is the name shown in the panel ("Ask GPT"); the model picker is hidden because the model
  comes from `chat.openai.model`.
- **Privacy:** with a hosted service, the question, the page text and the matching passages go to
  that company under its terms. With Ollama or LM Studio nothing leaves the computer.

## Phone access (optional, off by default)
Install **Tailscale** (free for personal use) on the computer and the phone, signed in to the same
account, then set `"phone": true` in the `chat` block of `course.js` (or run
`python tools/chat_server.py --phone`). The server then also listens on the computer's Tailscale
address and prints the phone URL. Nothing is exposed to the internet or the local Wi-Fi, but every
device on that Tailscale network (shared devices, a school or company tailnet) can use the chat and
the learner's Claude usage while the site runs, so leave it off unless the tailnet is the learner's
own.

## Privacy (tell the learner)
- With Claude (the default): the question, the page text sent as context, and the content of any course file Claude opens are
  sent to Anthropic to produce the answer, under the learner's Claude account terms.
- Course materials may have licence or privacy limits (for example other students' names or work).
  Keep those files out of `sourcesDir` if they should not be sent.
- Chat history stays in the browser's local storage. Progress, quiz results and cards too.

## Safety design (do not weaken)
- **Claude is confined.** The CLI runs with `--restricted --strict-mcp-config --tools Read,Grep,Glob
  --permission-mode dontAsk --permission-prompts none`, with its working folder set to
  `sourcesDir`. It can only read, search and list files inside that folder; user settings, MCP
  servers and every permission prompt are skipped or denied. Tested: a request (or a course file)
  asking it to read a file outside the folder is refused by the CLI itself.
- **`sourcesDir` must be narrow.** The scaffold and the server refuse a home folder, Desktop,
  Documents, Downloads, OneDrive or a drive root.
- **Only the learner's own browser can use it.** The server listens on 127.0.0.1 (plus Tailscale if
  turned on), checks `Host` (blocks DNS rebinding), `Origin`, a custom header and `Sec-Fetch-Site`
  (other websites can link to a page but cannot call the API or load the site's files).
- **Only site files are served**: known extensions only, no folder listings, and never `tools/`,
  `_…` or `.…` folders, checked on the resolved path so URL tricks (`%74ools`, `x/../tools`,
  `Tools`, `tools.`) do not get through.
- **Pages cannot run injected code.** HTML pages are served with a Content Security Policy that
  allows only the site's own script files and the exact inline scripts written in each page (by
  hash). An `onerror=` attribute or a `<script>` slipped into a data file does not run. Chat replies
  are escaped, and only links to the site's own pages are clickable; other addresses are shown as
  text.
- **Requests are bounded**: one question at a time, size limits, a 20 s idle limit per connection,
  a 300 s limit per answer, and the health check is cached.
- **Launchers do not run programs from the site folder** (Windows `NoDefaultCurrentDirectoryInExePath`,
  and the CLI search skips the current folder). Still: a site folder received from someone else is
  code. Only run sites you built or trust.

## Reply language
The tutor answers in the page's language (`lang` in `course.js`), unless the learner writes in
another language. Set `chat.replyLang` to a language tag to choose a different default.

## Tutor behaviour
`tools/chat_system_prompt.md` holds the tutor rules, filled by the scaffold from `chatPrompt`: who
the learner is, where the sources are, style rules, one question at a time, academic integrity (it
explains and hints but does not write graded work), and pointing to local help services if the
learner is in distress. Edit that file to change the tutor; restart the server afterwards.

**Guide me mode (Socratic).** The panel has a "Guide me with questions (no direct answers)" box.
When it is ticked, the server adds a short tutor-mode note to the question: find out what the
learner already thinks, then lead with one question or hint at a time, say plainly when something
is wrong, and only give a brief answer after two honest attempts or when the question is just a fact
lookup. The setting is remembered in the browser. Tell learners about it: it suits practice and
exam preparation, while the normal mode suits quick look-ups. The note lives in `SOCRATIC` in
`tools/chat_server.py`.

## Turning it off (or on later)
Set `"chat": false` in `course.js` (or `"mode": "lite"` in the spec). The panel disappears and the
site stays fully usable offline with nothing but a browser; new sites then get no chat files and no
launchers. To add the panel to such a site later: set a `chat` block in `course.js`, run
`scaffold.py upgrade <site>` (it copies the chat files and launchers), then fill the placeholders in
`tools/chat_system_prompt.md` (see "init by hand", step 5, in `references/no-python.md`).
