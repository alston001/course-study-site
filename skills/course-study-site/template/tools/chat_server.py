"""Local server for the study site: serves the static pages and a /api/chat
endpoint that forwards questions to the Claude Code CLI on this computer.

Usage (from the site folder):
    python tools/chat_server.py            # start site + chat on http://localhost:8765
    python tools/chat_server.py --login    # sign the CLI in to your Claude account once
    python tools/chat_server.py --status   # show which CLI is used and whether it is signed in
    python tools/chat_server.py --phone    # also listen on this computer's Tailscale address

Settings come from course.js (the "chat" block):
    "chat": {"sourcesDir": "..", "port": 8765, "model": "sonnet", "phone": false}
sourcesDir is the folder Claude may read (relative to the site folder).
"phone": true does the same as --phone.

Cost: answers run on the Claude account the CLI is signed in to (a Claude
subscription's usage limits, or API billing if the CLI is set up that way).
ANTHROPIC_API_KEY is removed from the environment so a stray key is not billed.

Safety:
- Listens on 127.0.0.1 only. With --phone it also listens on this computer's
  Tailscale address (opt-in: every device on that tailnet could then use the chat).
  Connections from any other address are refused; Host, Origin and Sec-Fetch-*
  headers are checked so other websites cannot use it or read the site's files.
- Claude runs in the CLI's restricted mode with only Read, Grep and Glob, confined
  to sourcesDir, with user settings and MCP servers ignored and every permission
  prompt denied. It cannot edit, run commands, browse, or read files outside
  sourcesDir. This needs a Claude Code version that has --restricted.
- Only site files with known extensions are served; tools/, "_" and "." folders
  are never served, whatever the URL spelling. HTML pages get a Content Security
  Policy that allows only the site's own scripts.
"""
import argparse
import base64
import hashlib
import glob
import ipaddress
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

sys.stdout.reconfigure(encoding="utf-8")
sys.stderr.reconfigure(encoding="utf-8")

SITE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def load_config():
    """course.js is `window.COURSE_CONFIG = {...JSON...};`"""
    path = os.path.join(SITE_DIR, "course.js")
    try:
        with open(path, encoding="utf-8") as fh:
            text = fh.read()
        body = text.split("COURSE_CONFIG", 1)[1].split("=", 1)[1].strip().rstrip(";")
        return json.loads(body)
    except (OSError, IndexError, ValueError) as exc:
        print("Could not read course.js:", exc)
        return {}


CFG = load_config()
CHAT = CFG.get("chat") or {}
_LANG = str(CFG.get("lang", "en")).lower()
ZH = _LANG.startswith("zh") and not re.match(r"zh-(hans|cn|sg|my)\b", _LANG)  # console messages
LANG_TAG_RE = re.compile(r"^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8}){0,3}$")
LANG_NAMES = {"en": "English", "zh-hant": "Traditional Chinese", "zh-tw": "Traditional Chinese",
              "zh-hk": "Traditional Chinese", "zh": "Traditional Chinese", "zh-hans": "Simplified Chinese",
              "zh-cn": "Simplified Chinese", "ja": "Japanese", "ko": "Korean", "es": "Spanish",
              "fr": "French", "de": "German", "pt": "Portuguese", "it": "Italian", "vi": "Vietnamese",
              "th": "Thai", "id": "Indonesian", "hi": "Hindi", "ar": "Arabic", "he": "Hebrew",
              "ru": "Russian", "tr": "Turkish", "pl": "Polish", "nl": "Dutch"}


def reply_language(tag: str) -> str:
    """Name of the language the tutor should answer in: chat.replyLang, else the page's language."""
    tag = str(CHAT.get("replyLang") or tag or CFG.get("lang") or "en")
    if not LANG_TAG_RE.match(tag):
        tag = "en"
    low = tag.lower()
    if low.startswith("zh") and re.search(r"-(hans|cn|sg|my)\b", low):
        return f"Simplified Chinese ({tag})"
    name = LANG_NAMES.get(low) or LANG_NAMES.get(low.split("-")[0])
    return f"{name} ({tag})" if name else f"the language with BCP 47 tag {tag}"
SOURCES_DIR = os.path.realpath(os.path.join(SITE_DIR, CHAT.get("sourcesDir", "..")))
PROMPT_FILE = os.path.join(SITE_DIR, "tools", "chat_system_prompt.md")
PORT = int(os.environ.get("STUDY_PORT", CHAT.get("port", 8765)))
ALLOWED_HOSTS = {f"localhost:{PORT}", f"127.0.0.1:{PORT}"}
ALLOWED_ORIGINS = {f"http://{h}" for h in ALLOWED_HOSTS}
# Tailscale gives each device an address in 100.64.0.0/10; only those and loopback may connect.
ALLOWED_NETS = [ipaddress.ip_network("127.0.0.0/8"), ipaddress.ip_network("100.64.0.0/10")]
MODELS = {"sonnet", "opus", "haiku"}  # CLI aliases, so model ids never go stale here
SESSION_RE = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")
MAX_QUESTION = 8000
MAX_CONTEXT = 6000
TIMEOUT_S = 300

SERVE_EXT = {".html", ".js", ".css", ".json", ".svg", ".png", ".jpg", ".jpeg", ".gif", ".webp",
             ".ico", ".woff", ".woff2", ".ttf", ".pdf", ".mp3", ".ogg", ".wav", ".m4a"}
BLOCK_TOP = {"tools"}
INLINE_SCRIPT_RE = re.compile(rb"<script(?![^>]*\bsrc\s*=)[^>]*>(.*?)</script>", re.S | re.I)
CLI_FLAGS = ["--restricted", "--strict-mcp-config", "--tools", "Read,Grep,Glob",
             "--permission-mode", "dontAsk", "--permission-prompts", "none"]

busy = threading.Lock()
_health = {"t": 0.0, "v": None}
_cli_ok = {}


def sources_problem():
    """Refuse to let Claude read a whole home folder or drive (sourcesDir set too wide)."""
    home = os.path.realpath(os.path.expanduser("~"))
    d = SOURCES_DIR
    if d == home or os.path.dirname(d) == d:
        return say(f"sourcesDir is {d}, which is your whole home folder or drive. Set chat.sourcesDir in course.js to the course folder.",
                   f"sourcesDir 是 {d}，等於整個使用者資料夾或磁碟。請把 course.js 的 chat.sourcesDir 改成課程資料夾。")
    if d in {os.path.join(home, n) for n in ("Desktop", "Documents", "Downloads", "OneDrive")}:
        return say(f"sourcesDir is {d}, which is too broad. Put the course in its own folder and point chat.sourcesDir there.",
                   f"sourcesDir 是 {d}，範圍太大。請把課程放在自己的資料夾，並把 chat.sourcesDir 指向那裡。")
    return None


def cli_supports_restricted(cli):
    if cli not in _cli_ok:
        try:
            out = subprocess.run([cli, "--help"], capture_output=True, text=True, encoding="utf-8",
                                 errors="replace", timeout=30, env=cli_env())
            _cli_ok[cli] = "--restricted" in out.stdout and "--permission-prompts" in out.stdout
        except (OSError, subprocess.SubprocessError):
            _cli_ok[cli] = False
    return _cli_ok[cli]


def say(en, zh):
    return zh if ZH else en


def find_cli():
    """Return the path of a Claude Code CLI: CLAUDE_BIN, PATH, or the copy bundled with the desktop app."""
    env = os.environ.get("CLAUDE_BIN")
    if env and os.path.isfile(env):
        return env
    # Pass PATH explicitly: on Windows the default also searches the current folder first,
    # so a claude.exe dropped into a shared site folder would run.
    dirs = [d for d in os.environ.get("PATH", "").split(os.pathsep)
            if d and d != "." and os.path.realpath(d) != SITE_DIR]
    on_path = shutil.which("claude", path=os.pathsep.join(dirs))
    if on_path:
        return on_path
    patterns = []
    local = os.environ.get("LOCALAPPDATA")
    if local:  # Windows desktop app
        patterns.append(os.path.join(local, "Claude-Data", "*", "claude-code", "*", "*", "claude.exe"))
        patterns.append(os.path.join(local, "AnthropicClaude", "*", "claude-code", "*", "claude.exe"))
    home = os.path.expanduser("~")
    patterns.append(os.path.join(home, ".claude", "local", "claude"))
    patterns.append(os.path.join(home, ".local", "bin", "claude"))
    patterns.append(os.path.join(home, "Library", "Application Support", "Claude*", "claude-code", "*", "*", "claude"))
    found = []
    for pat in patterns:
        found += [p for p in glob.glob(pat) if os.path.isfile(p)]
    return sorted(found, key=os.path.getmtime)[-1] if found else None


def find_tailscale():
    """Return (ipv4, dns_name) of this computer on Tailscale, or (None, None)."""
    exe = shutil.which("tailscale") or os.path.join(os.environ.get("ProgramFiles", r"C:\Program Files"), "Tailscale", "tailscale.exe")
    if not os.path.isfile(exe):
        return None, None
    try:
        out = subprocess.run([exe, "status", "--json"], capture_output=True, text=True,
                             encoding="utf-8", errors="replace", timeout=10)
        me = json.loads(out.stdout).get("Self") or {}
        ips = [ip for ip in me.get("TailscaleIPs") or [] if "." in ip]
        if not ips or not me.get("Online", True):
            return None, None
        return ips[0], (me.get("DNSName") or "").rstrip(".") or None
    except (OSError, ValueError, subprocess.SubprocessError):
        return None, None


def allow_tailscale(ip, dns):
    for host in filter(None, [ip, dns, dns.split(".")[0] if dns else None]):
        ALLOWED_HOSTS.add(f"{host}:{PORT}")
        ALLOWED_ORIGINS.add(f"http://{host}:{PORT}")


def cli_env():
    env = dict(os.environ)
    # Make sure an API key in the environment is not silently billed instead of the signed-in account.
    env.pop("ANTHROPIC_API_KEY", None)
    return env


def auth_status(cli):
    try:
        out = subprocess.run([cli, "auth", "status"], capture_output=True, text=True,
                             encoding="utf-8", errors="replace", timeout=30, env=cli_env())
        text = (out.stdout + out.stderr).strip()
        try:
            logged_in = bool(json.loads(out.stdout).get("loggedIn"))
        except ValueError:
            logged_in = out.returncode == 0 and "not logged in" not in text.lower()
        return logged_in, text
    except (OSError, subprocess.SubprocessError) as exc:
        return False, str(exc)


class Handler(SimpleHTTPRequestHandler):
    timeout = 20  # seconds a client may stay silent while sending a request
    csp = None

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=SITE_DIR, **kwargs)

    def list_directory(self, path):  # never show folder listings
        self.send_error(404)
        return None

    def blocked(self):
        """Resolve the URL the same way the file server will, then decide on the real path."""
        real = os.path.realpath(self.translate_path(self.path))
        root = os.path.realpath(SITE_DIR)
        if real != root and not real.startswith(root + os.sep):
            return True
        rel = os.path.relpath(real, root)
        parts = [] if rel == "." else [x.rstrip(". ").casefold() for x in rel.split(os.sep)]
        if parts and parts[0] in BLOCK_TOP:
            return True
        if any(x.startswith(("_", ".")) for x in parts):
            return True
        if os.path.isdir(real):
            return False
        return os.path.splitext(real)[1].lower() not in SERVE_EXT

    def cross_site(self):
        """Browsers say where a request comes from. Other sites may link to a page, nothing more."""
        site = self.headers.get("Sec-Fetch-Site")
        if site in (None, "same-origin", "none"):
            return False
        return not (self.headers.get("Sec-Fetch-Mode") == "navigate"
                    and self.headers.get("Sec-Fetch-Dest") == "document")

    def page_csp(self):
        """Allow only the site's own script files plus the exact inline scripts in this page."""
        real = os.path.realpath(self.translate_path(self.path))
        if os.path.isdir(real):
            real = os.path.join(real, "index.html")
        if not real.lower().endswith(".html") or not os.path.isfile(real):
            return None
        try:
            with open(real, "rb") as fh:
                data = fh.read()
        except OSError:
            return None
        # Browsers hash the script text after the HTML parser turns CRLF and CR into LF, so do the same
        # (pages saved on Windows have CRLF line ends).
        data = data.replace(b"\r\n", b"\n").replace(b"\r", b"\n")
        hashes = "".join(" 'sha256-%s'" % base64.b64encode(hashlib.sha256(m).digest()).decode()
                         for m in INLINE_SCRIPT_RE.findall(data))
        return ("default-src 'self'; script-src 'self'" + hashes + "; style-src 'self' 'unsafe-inline'; "
                "img-src 'self' data:; font-src 'self' data:; connect-src 'self'; object-src 'none'; "
                "base-uri 'none'; form-action 'none'; frame-ancestors 'none'")

    def log_message(self, fmt, *args):  # keep the console quiet except for chat calls
        if "/api/" in (self.path or ""):
            sys.stderr.write("%s %s\n" % (time.strftime("%H:%M:%S"), fmt % args))

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        if self.csp:
            self.send_header("Content-Security-Policy", self.csp)
        super().end_headers()

    def host_ok(self):
        try:
            peer = ipaddress.ip_address(self.client_address[0])
        except ValueError:
            return False
        if not any(peer in net for net in ALLOWED_NETS):
            return False
        return self.headers.get("Host", "") in ALLOWED_HOSTS

    def do_GET(self):
        if not self.host_ok() or self.cross_site():
            self.send_error(403)
            return
        if self.path.split("?", 1)[0] == "/api/health":
            if _health["v"] is None or time.time() - _health["t"] > 30:
                cli = find_cli()
                logged_in, _ = auth_status(cli) if cli else (False, "")
                _health["v"] = {"ok": True, "cli": bool(cli), "logged_in": logged_in,
                                "cli_current": bool(cli) and cli_supports_restricted(cli),
                                "sources_ok": sources_problem() is None}
                _health["t"] = time.time()
            self.send_json(200, _health["v"])
            return
        # tools/, "_" and "." folders (server code, private notes, git data) are never served
        if self.path.startswith("/api/") or self.blocked():
            self.send_error(404)
            return
        self.csp = self.page_csp()
        super().do_GET()

    def do_HEAD(self):
        if not self.host_ok() or self.cross_site() or self.path.startswith("/api/") or self.blocked():
            self.send_error(404)
            return
        super().do_HEAD()

    def send_json(self, code, obj):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        origin = self.headers.get("Origin")
        if (not self.host_ok() or self.path != "/api/chat"
                or self.headers.get("X-Study-Chat") != "1"
                or (origin is not None and origin not in ALLOWED_ORIGINS)
                or self.headers.get("Sec-Fetch-Site") not in (None, "same-origin")
                or not self.headers.get("Content-Type", "").startswith("application/json")):
            self.send_error(403)
            return
        try:
            length = int(self.headers.get("Content-Length", ""))
            if not 0 < length <= 64000:
                raise ValueError("bad length")
            req = json.loads(self.rfile.read(length).decode("utf-8"))
            if not isinstance(req, dict):
                raise ValueError("not an object")
        except (ValueError, UnicodeDecodeError):
            self.send_json(400, {"error": "bad request"})
            return
        question = str(req.get("question", "")).strip()[:MAX_QUESTION]
        context = str(req.get("context", ""))[:MAX_CONTEXT]
        session = str(req.get("session") or "")
        model = str(req.get("model") or CHAT.get("model", "sonnet"))
        if model not in MODELS:
            model = "sonnet"
        reply_in = reply_language(str(req.get("lang", ""))[:40])
        context = (f"[The learner's language is {reply_in}. Reply in it unless the learner writes to you "
                   f"in another language; keep technical terms in the course's own language when that helps.]\n") + context
        if not question:
            self.send_json(400, {"error": "empty question"})
            return
        if session and not SESSION_RE.match(session):
            session = ""
        cli = find_cli()
        if not cli:
            self.send_json(500, {"error": say("Claude Code was not found.", "找不到 Claude Code。")})
            return
        if not cli_supports_restricted(cli):
            self.send_json(500, {"error": say("This Claude Code version is too old for the safe read-only mode. Update Claude Code (desktop app or CLI) and restart the site.",
                                              "這個 Claude Code 版本太舊，不支援安全的唯讀模式。請更新 Claude Code（桌面版或 CLI）後重新啟動網站。")})
            return
        problem = sources_problem()
        if problem:
            self.send_json(500, {"error": problem})
            return
        if not busy.acquire(blocking=False):
            self.send_json(429, {"error": say("The previous question is still being answered.", "上一個問題還在回答中，請等它完成。")})
            return
        try:
            self.stream_answer(cli, question, context, session, model)
        finally:
            busy.release()

    def stream_answer(self, cli, question, context, session, model):
        prompt = ("[Page context from the study site, for reference]\n" + context
                  + "\n\n[Student question]\n" + question)
        cmd = [cli, "-p", "--output-format", "stream-json", "--verbose",
               "--include-partial-messages", "--model", model] + CLI_FLAGS
        if os.path.isfile(PROMPT_FILE):
            cmd += ["--append-system-prompt-file", PROMPT_FILE]
        if session:
            cmd += ["--resume", session]
        self.send_response(200)
        self.send_header("Content-Type", "application/x-ndjson; charset=utf-8")
        self.end_headers()

        def emit(obj):
            self.wfile.write((json.dumps(obj, ensure_ascii=False) + "\n").encode("utf-8"))
            self.wfile.flush()

        flags = subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0
        cwd = SOURCES_DIR if os.path.isdir(SOURCES_DIR) else SITE_DIR
        proc = subprocess.Popen(cmd, cwd=cwd, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                stderr=subprocess.PIPE, env=cli_env(), creationflags=flags)
        errbuf = []  # read stderr in the background so a full pipe cannot stall the CLI
        err_thread = threading.Thread(target=lambda: errbuf.append(proc.stderr.read()), daemon=True)
        err_thread.start()
        timer = threading.Timer(TIMEOUT_S, proc.kill)
        timer.start()
        got_result = False
        try:
            proc.stdin.write(prompt.encode("utf-8"))
            proc.stdin.close()
            for raw in proc.stdout:
                try:
                    msg = json.loads(raw.decode("utf-8", errors="replace"))
                except ValueError:
                    continue
                kind = msg.get("type")
                if kind == "system" and msg.get("session_id"):
                    emit({"t": "session", "id": msg["session_id"]})
                elif kind == "stream_event":
                    ev = msg.get("event", {})
                    delta = ev.get("delta", {})
                    if ev.get("type") == "content_block_delta" and delta.get("type") == "text_delta":
                        emit({"t": "text", "v": delta.get("text", "")})
                elif kind == "assistant":
                    for block in msg.get("message", {}).get("content", []):
                        if block.get("type") == "tool_use":
                            inp = block.get("input", {})
                            target = inp.get("file_path") or inp.get("pattern") or inp.get("path") or ""
                            emit({"t": "tool_detail", "v": os.path.basename(str(target))[:80]})
                elif kind == "result":
                    got_result = True
                    emit({"t": "done", "session": msg.get("session_id"),
                          "error": msg.get("result") if msg.get("is_error") else None})
            proc.wait(timeout=10)
            if not got_result:
                err_thread.join(timeout=5)
                err = b"".join(errbuf).decode("utf-8", errors="replace").strip()[-400:]
                emit({"t": "done", "error": err or say("Claude did not answer (it may have timed out).", "Claude 沒有回應（可能逾時）。")})
        except (BrokenPipeError, ConnectionResetError):
            proc.kill()  # the page was closed or the question was cancelled
        finally:
            timer.cancel()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--login", action="store_true", help="sign the CLI in once")
    ap.add_argument("--status", action="store_true", help="show CLI path and sign-in status")
    ap.add_argument("--no-browser", action="store_true")
    ap.add_argument("--phone", action="store_true", help="also listen on this computer's Tailscale address")
    ap.add_argument("--local-only", action="store_true", help=argparse.SUPPRESS)  # old flag; local is now the default
    args = ap.parse_args()
    cli = find_cli()
    if args.login:
        if not cli:
            print(say("Claude Code was not found. Install it, or set CLAUDE_BIN to its path.",
                      "找不到 Claude Code。請先安裝，或把 CLAUDE_BIN 環境變數設成它的路徑。"))
            return 1
        print(say("A browser window will open so you can sign in to Claude. Come back here when done.",
                  "會開啟瀏覽器讓你登入 Claude 帳號，完成後回到這裡。"))
        return subprocess.call([cli, "auth", "login"], env=cli_env())
    if args.status:
        print("CLI:", cli or say("not found", "找不到"))
        if cli:
            ok, text = auth_status(cli)
            print(say("signed in" if ok else "not signed in", "已登入" if ok else "尚未登入"), "\n" + text)
        return 0
    servers = [ThreadingHTTPServer(("127.0.0.1", PORT), Handler)]
    # Answer requests at once: the checks below can take seconds (Tailscale, the Claude Code version),
    # and the browser may already be asking for the page.
    main_thread = threading.Thread(target=servers[0].serve_forever, daemon=True)
    main_thread.start()
    url = f"http://localhost:{PORT}/index.html"
    print(say("Study site running at:", "學習網站已啟動："), url)
    phone = (args.phone or CHAT.get("phone") is True) and not args.local_only
    ts_ip, ts_dns = find_tailscale() if phone else (None, None)
    if phone and not ts_ip:
        print(say("Phone access was asked for, but Tailscale is not running on this computer.",
                  "要求手機連線，但這台電腦沒有執行 Tailscale。"))
    if ts_ip:
        try:
            servers.append(ThreadingHTTPServer((ts_ip, PORT), Handler))
            allow_tailscale(ts_ip, ts_dns)
            name = ts_dns.split(".")[0] if ts_dns else ts_ip
            print(say("Phone (signed in to the same Tailscale account):", "手機（登入同一個 Tailscale 帳號）請開："), f"http://{name}:{PORT}/index.html")
            print(say("  If that does not open, try:", "  如果打不開，改用："), f"http://{ts_ip}:{PORT}/index.html")
            print(say("  While this runs, every device on this Tailscale network can use the chat (and your Claude usage).",
                      "  網站開著時，這個 Tailscale 網路裡的每台裝置都能使用聊天（會用到你的 Claude 額度）。"))
        except OSError as exc:
            print(say("The Tailscale address could not be used:", "Tailscale 位址無法使用："), exc)
    print(say("Claude Code used by the chat panel:", "聊天框使用的 Claude Code："),
          cli or say("not found (chat is off, the rest of the site works)", "找不到（聊天框無法使用，網站其他部分正常）"))
    print(say("Claude may read files in:", "Claude 可以讀取的資料夾："), SOURCES_DIR)
    problem = sources_problem()
    if problem:
        print("  !", problem)
    elif cli and not cli_supports_restricted(cli):
        print("  !", say("This Claude Code is too old for the safe read-only mode; the chat stays off until you update it.",
                         "這個 Claude Code 版本太舊，不支援安全唯讀模式；更新前聊天功能不會啟用。"))
    print(say("  Your questions, the page text and the files Claude reads are sent to Anthropic to answer them.",
              "  你的問題、頁面文字和 Claude 讀到的檔案內容，會傳送給 Anthropic 以產生回答。"))
    print(say("Close this window to stop the site.", "關閉這個視窗就會停止網站。"))
    if not args.no_browser:
        threading.Timer(0.8, lambda: webbrowser.open(url)).start()
    for extra in servers[1:]:
        threading.Thread(target=extra.serve_forever, daemon=True).start()
    try:
        while main_thread.is_alive():
            main_thread.join(0.5)  # a timed join keeps Ctrl+C working on Windows
    except KeyboardInterrupt:
        pass
    return 0


if __name__ == "__main__":
    sys.exit(main())
