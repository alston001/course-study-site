# The "ask Claude" chat panel (optional)

Every page can show a chat panel that answers questions about the page and the course materials.
It runs the learner's own Claude Code CLI on their computer through a small local server. The site
works fully without it: opened from `file://`, the panel shows how to start the server.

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
Different sites need different ports (`chat.port`, or the `STUDY_PORT` environment variable).

## Phone access (optional, off by default)
Install **Tailscale** (free for personal use) on the computer and the phone, signed in to the same
account, then set `"phone": true` in the `chat` block of `course.js` (or run
`python tools/chat_server.py --phone`). The server then also listens on the computer's Tailscale
address and prints the phone URL. Nothing is exposed to the internet or the local Wi-Fi, but every
device on that Tailscale network (shared devices, a school or company tailnet) can use the chat and
the learner's Claude usage while the site runs, so leave it off unless the tailnet is the learner's
own.

## Privacy (tell the learner)
- The question, the page text sent as context, and the content of any course file Claude opens are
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

## Turning it off
Set `"chat": false` in the spec (then `scaffold.py sync`). The panel disappears; the site stays fully
usable offline.
