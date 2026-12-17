"""End-to-end checks for the skill's scaffold, validator and local chat server.

    python -m unittest discover -s tests -v

Needs Python 3.9+ and Node.js. Builds sites in a temporary folder (no network: vendor libraries are
skipped) and starts the chat server on a free port. The Claude CLI is not needed.
"""
from __future__ import annotations

import http.client
import http.server
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
SKILL = REPO / "skills" / "course-study-site"
TEMPLATE = SKILL / "template"
SCAFFOLD = SKILL / "scripts" / "scaffold.py"
EXAMPLES = SKILL / "examples"
NODE = shutil.which("node")


def run(*args, cwd=None, check=True):
    r = subprocess.run(list(args), cwd=cwd, capture_output=True, text=True, encoding="utf-8")
    if check and r.returncode != 0:
        raise AssertionError(f"{args} failed ({r.returncode}):\n{r.stdout}\n{r.stderr}")
    return r


def build(tmp: Path, spec: dict, name: str) -> Path:
    course = tmp / name
    course.mkdir()
    spec_file = tmp / f"{name}.json"
    spec_file.write_text(json.dumps(spec, ensure_ascii=False), encoding="utf-8")
    run(sys.executable, str(SCAFFOLD), "init", str(course / "site"), "--spec", str(spec_file), "--no-vendor")
    return course / "site"


def example_spec() -> dict:
    return json.loads((EXAMPLES / "spec_hist.json").read_text(encoding="utf-8"))


class ScaffoldAndValidator(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp(prefix="css-test-"))

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    @unittest.skipUnless(NODE, "node not installed")
    def test_example_site_validates(self):
        site = build(self.tmp, example_spec(), "hist")
        shutil.copy(EXAMPLES / "history-w01" / "w01.html", site / "modules" / "w01.html")
        shutil.copy(EXAMPLES / "history-w01" / "w01.js", site / "data" / "w01.js")
        r = run(NODE, str(site / "tools" / "validate.js"), check=False)
        self.assertEqual(r.returncode, 0, r.stdout)
        self.assertIn("0 error(s)", r.stdout)
        w02 = (site / "modules" / "w02.html").read_text(encoding="utf-8")
        self.assertIn('lang="en"', w02)
        self.assertNotIn(b"\r", (site / "modules" / "w02.html").read_bytes())  # LF on every OS
        self.assertNotIn(b"\r", (site / "course.js").read_bytes())
        run(sys.executable, str(site / "tools" / "check_sources.py"), "--accept")
        self.assertNotIn(b"\r", (site / "tools" / "sources_manifest.json").read_bytes())

    @unittest.skipUnless(NODE, "node not installed")
    def test_validator_rejects_unsafe_data(self):
        site = build(self.tmp, example_spec(), "unsafe")
        bad = "COURSE.register({ id: 'w01', quiz: [ { q: '<img src=x onerror=alert(1)>', options: ['a', 'b'], answer: 0, src: 's' } ] });"
        (site / "data" / "w01.js").write_text(bad, encoding="utf-8")
        r = run(NODE, str(site / "tools" / "validate.js"), check=False)
        self.assertEqual(r.returncode, 1)
        self.assertIn("event-handler", r.stdout)

    @unittest.skipUnless(NODE, "node not installed")
    def test_validator_checks_objectives_and_prereq(self):
        spec = example_spec()
        spec["modules"][2]["prereq"] = ["nope"]
        site = build(self.tmp, spec, "objs")
        data = ("COURSE.register({ id: 'w01', objectives: [ { id: 'o1', text: 't' } ],"
                " quiz: [ { q: 'x', obj: 'o9', options: ['a', 'b'], answer: 0 } ] });")
        (site / "data" / "w01.js").write_text(data, encoding="utf-8")
        r = run(NODE, str(site / "tools" / "validate.js"), check=False)
        self.assertIn('obj "o9" is not in', r.stdout)
        self.assertIn('prereq "nope"', r.stdout)
        self.assertIn("have no src", r.stdout)

    def test_validator_checks_bloom_and_needs(self):
        site = build(self.tmp, example_spec(), "bloom")
        data = ("COURSE.register({ id: 'w01', objectives: [ { id: 'o1', text: 't' },"
                " { id: 'o2', text: 'u', needs: ['o1', 'w02.o7', 'zz'] } ],"
                " quiz: [ { q: 'x', obj: 'o1', bloom: 'memorize', src: 's', options: ['a', 'b'], answer: 0 },"
                " { q: 'y', obj: 'o1', bloom: 'remember', src: 's', options: ['a', 'b'], answer: 1 },"
                " { q: 'z', obj: 'o2', bloom: 'remember', src: 's', options: ['a', 'b'], answer: 0 },"
                " { q: 'w', obj: 'o2', bloom: 'understand', src: 's', options: ['a', 'b'], answer: 1 } ] });")
        (site / "data" / "w01.js").write_text(data, encoding="utf-8")
        r = run(NODE, str(site / "tools" / "validate.js"), check=False)
        self.assertIn("memorize", r.stdout)
        self.assertIn("w02.o7", r.stdout)
        self.assertIn('w01.zz', r.stdout)
        self.assertNotIn('"o1" is not', r.stdout)
        self.assertIn("apply", r.stdout)

    def test_stub_check_counts_chinese_fairly(self):
        # A Chinese page of about 900 characters is a short page, not an unwritten stub
        if not NODE:
            self.skipTest("no node")
        site = build(self.tmp, example_spec(), "zhstub")
        validate = lambda: run(NODE, str(site / "tools" / "validate.js"), check=False).stdout
        self.assertIn("w02.html: looks like an unwritten stub", validate())
        page = site / "modules" / "w02.html"
        html = page.read_text(encoding="utf-8")
        body = "".join(f"<p>{'學習目標說明這一段的重點與例子。' * 6}</p>\n" for _ in range(10))
        start, end = html.index('<article id="page">'), html.index("</article>")
        page.write_text(html[:start] + '<article id="page">\n' + body + html[end:], encoding="utf-8")
        self.assertNotIn("w02.html: looks like an unwritten stub", validate())

    def test_certainty_badges(self):
        # News, the learner's own guesses and unplaced claims are marked; unplaced ones stay on the to-do list
        css = (TEMPLATE / "assets" / "style.css").read_text(encoding="utf-8")
        app = (TEMPLATE / "assets" / "app.js").read_text(encoding="utf-8")
        for kind in ("news", "guess", "unsure"):
            self.assertIn(".cert." + kind, css)
            self.assertIn(kind + ":", app)
        refs = SKILL / "references"
        for f in ("sources.md", "components.md", "quiz-and-cards.md", "parallel-build.md"):
            self.assertIn("cert ", (refs / f).read_text(encoding="utf-8"), f)
        if not NODE:
            self.skipTest("no node")
        site = build(self.tmp, example_spec(), "cert")
        page = site / "modules" / "w02.html"
        html = page.read_text(encoding="utf-8").replace(
            '<article id="page">', '<article id="page"><p><span class="cert unsure"></span>x</p>'
            '<p><span class="cert news"></span>y</p>', 1)
        page.write_text(html, encoding="utf-8")
        out = run(NODE, str(site / "tools" / "validate.js"), check=False).stdout
        self.assertIn('w02.html: 1 claim(s) still marked "unconfirmed"', out)

    @unittest.skipUnless(NODE, "node not installed")
    def test_typed_answers(self):
        # The data checks: accept is a list of strings, not mixed with options, tol is a number
        site = build(self.tmp, example_spec(), "typed")
        data = ("COURSE.register({ id: 'w01', objectives: [ { id: 'o1', text: 't' } ], quiz: ["
                " { q: 'a', obj: 'o1', src: 's', accept: ['x'], explain: 'e' },"
                " { q: 'b', obj: 'o1', src: 's', accept: [], explain: 'e' },"
                " { q: 'c', src: 's', accept: ['1'], options: ['1', '2'], answer: 0, explain: 'e' },"
                " { q: 'd', src: 's', accept: ['1'], tol: 'x', explain: 'e' } ] });")
        (site / "data" / "w01.js").write_text(data, encoding="utf-8")
        out = run(NODE, str(site / "tools" / "validate.js"), check=False).stdout
        self.assertIn("data/w01.js quiz 2: accept must be a list", out)
        self.assertIn("data/w01.js quiz 3: accept is for typed answers", out)
        self.assertIn("data/w01.js quiz 4: tol must be a number", out)
        self.assertNotIn("data/w01.js quiz 1:", out)
        # The matcher in the runtime: forms, typos, numbers
        app = (TEMPLATE / "assets" / "app.js").read_text(encoding="utf-8")
        start, end = app.index("  function norm("), app.index("  COURSE.matchBlank")
        script = app[start:end] + """
const cases = [['mitochondria', {accept: ['mitochondria']}], [' Mitochondria. ', {accept: ['mitochondria']}],
  ['mitochondira', {accept: ['mitochondria']}], ['mitochondira', {accept: ['mitochondria'], exact: true}],
  ['cell', {accept: ['cel']}], ['.5', {accept: ['0.5']}], ['0.51', {accept: ['0.5']}],
  ['3.14', {accept: ['3.1416'], tol: 0.01}], ['ＡＢＣ', {accept: ['abc']}], ['1,000', {accept: ['1000']}]];
console.log(JSON.stringify(cases.map(c => matchBlank(c[0], c[1]))));"""
        r = run(NODE, "-e", script)
        self.assertEqual(json.loads(r.stdout), [1, 1, 2, 0, 0, 1, 0, 1, 1, 1])

    def test_exam_date_and_today_settings(self):
        spec = dict(example_spec(), examDate="2027-01-15", today=False)
        site = build(self.tmp, spec, "exam")
        cfg = (site / "course.js").read_text(encoding="utf-8")
        self.assertIn('"examDate": "2027-01-15"', cfg)
        self.assertIn('"today": false', cfg)
        spec_file = self.tmp / "badexam.json"
        spec_file.write_text(json.dumps(dict(example_spec(), examDate="next week")), encoding="utf-8")
        r = run(sys.executable, str(SCAFFOLD), "init", str(self.tmp / "badexam"), "--spec", str(spec_file), "--no-vendor", check=False)
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("examDate", r.stdout + r.stderr)
        app = (TEMPLATE / "assets" / "app.js").read_text(encoding="utf-8")
        for key in ("days: {}", "exam: ''", "mycards: []"):  # backups carry the streak, exam date and own cards
            self.assertIn(key, app)
        # the learner's own cards are plain text: always escaped before they reach innerHTML
        self.assertIn("front: escapeHtml(c.f), back: escapeHtml(c.b)", app)

    def test_plugin_marketplace_and_skill_format(self):
        # /plugin marketplace add alston001/course-study-site, and the Agent Skills format limits
        mk = json.loads((REPO / ".claude-plugin" / "marketplace.json").read_text(encoding="utf-8"))
        self.assertTrue(mk["name"] and mk["owner"]["name"])
        self.assertNotIn("claude", mk["name"])
        (plugin,) = mk["plugins"]
        self.assertEqual(plugin["name"], "course-study-site")
        self.assertEqual(plugin["source"], "./")
        for path in plugin["skills"]:
            self.assertTrue((REPO / path / "SKILL.md").is_file(), path)
        text = (SKILL / "SKILL.md").read_text(encoding="utf-8")
        _, front, body = text.split("---\n", 2)
        meta = dict(line.split(": ", 1) for line in front.strip().splitlines())
        self.assertEqual(meta["name"], SKILL.name)
        self.assertRegex(meta["name"], r"^[a-z0-9]+(-[a-z0-9]+)*$")
        self.assertLessEqual(len(meta["description"]), 1024)
        self.assertLess(len(body.splitlines()), 500)

    def test_rtl_and_content_language(self):
        spec = dict(example_spec(), id="ar", lang="ar", contentLang="en")
        site = build(self.tmp, spec, "ar")
        w02 = (site / "modules" / "w02.html").read_text(encoding="utf-8")
        self.assertIn('<html lang="ar" dir="rtl"', w02)
        self.assertIn('<article id="page" lang="en" dir="ltr"', w02)
        review = (site / "review.html").read_text(encoding="utf-8")
        self.assertNotIn('<article id="page" lang=', review)  # UI pages stay in the learner's language

    def test_strings_for_other_languages(self):
        site = build(self.tmp, dict(example_spec(), id="ja", lang="ja"), "ja")
        run(sys.executable, str(SCAFFOLD), "strings", str(site), "--write")
        text = (site / "course.js").read_text(encoding="utf-8")
        cfg = json.loads(text.split("=", 1)[1].strip().rstrip(";"))
        self.assertGreater(len(cfg["strings"]), 100)
        self.assertIn("Not quite. The answer is {x}", cfg["strings"])
        self.assertTrue(all(v == "" for v in cfg["strings"].values()))

    def test_sync_with_spec_keeps_course_js_additions(self):
        spec = dict(example_spec(), id="keep", lang="ja", aiNotice="AI notice text")
        site = build(self.tmp, spec, "keep")
        run(sys.executable, str(SCAFFOLD), "strings", str(site), "--write")
        text = (site / "course.js").read_text(encoding="utf-8")
        cfg = json.loads(text.split("=", 1)[1].strip().rstrip(";"))
        cfg["strings"]["Glossary"] = "用語集"
        (site / "course.js").write_text("window.COURSE_CONFIG = " + json.dumps(cfg, ensure_ascii=False) + ";\n", encoding="utf-8")
        spec_file = self.tmp / "keep.json"
        run(sys.executable, str(SCAFFOLD), "sync", str(site), "--spec", str(spec_file))
        after = json.loads((site / "course.js").read_text(encoding="utf-8").split("=", 1)[1].strip().rstrip(";"))
        self.assertEqual(after["strings"]["Glossary"], "用語集")
        self.assertEqual(after["aiNotice"], "AI notice text")
        self.assertTrue(list((site / "_backup").glob("*/course.js")))

    @unittest.skipUnless(NODE, "node not installed")
    def test_open_question_with_obj_needs_rubric(self):
        site = build(self.tmp, example_spec(), "rubric")
        data = ("COURSE.register({ id: 'w01', objectives: [ { id: 'o1', text: 't' } ],"
                " quiz: [ { q: 'x', obj: 'o1', answer: 'y', src: 's' }, { q: 'old', retired: true, options: ['a', 'b'], answer: 0, src: 's', obj: 'o1' } ] });")
        (site / "data" / "w01.js").write_text(data, encoding="utf-8")
        r = run(NODE, str(site / "tools" / "validate.js"), check=False)
        self.assertIn("cannot be scored", r.stdout)

    def test_home_page_uses_module_word(self):
        site = build(self.tmp, example_spec(), "units")
        html = (site / "index.html").read_text(encoding="utf-8")
        self.assertIn("3 weeks", html)
        self.assertIn("All Weeks", html)
        site = build(self.tmp, dict(example_spec(), id="units2", moduleWord="Week {n}"), "units2")
        self.assertIn("3 modules", (site / "index.html").read_text(encoding="utf-8"))

    @unittest.skipUnless(NODE, "node not installed")
    def test_no_dash_and_thin_objectives_are_flagged(self):
        spec = dict(example_spec(), id="dash", style={"noDash": True})
        site = build(self.tmp, spec, "dash")
        data = ("COURSE.register({ id: 'w01', objectives: [ { id: 'o1', text: 't' } ],"
                " quiz: [ { q: 'a \u2014 b', obj: 'o1', options: ['x', 'y'], answer: 0, why: ['1', '2'], explain: 'e', src: 's' } ] });")
        (site / "data" / "w01.js").write_text(data, encoding="utf-8")
        page = site / "modules" / "w01.html"
        page.write_text(page.read_text(encoding="utf-8").replace("</article>", "<script>UI.ready(function () { var t = 'x \u2013 y'; });</script></article>"), encoding="utf-8")
        r = run(NODE, str(site / "tools" / "validate.js"), check=False)
        self.assertIn("em or en dash in 1 string", r.stdout)
        self.assertIn("inline script contains an em or en dash", r.stdout)
        self.assertIn("1 scored question", r.stdout)

    @unittest.skipUnless(NODE, "node not installed")
    def test_term_from_other_module_and_event_notation(self):
        site = build(self.tmp, dict(example_spec(), id="terms"), "terms")
        (site / "data" / "w01.js").write_text(
            "COURSE.register({ id: 'w01', glossary: [ { term: 'Example Term', en: 'Example Term', def: 'd' } ],"
            " quiz: [ { q: 'x', options: ['P(A) = 0.2', 'P(B)'], answer: 0, why: ['P(A) is given', 'P(A|B) differs'], explain: 'e', src: 's' } ] });",
            encoding="utf-8")
        # The stub page w02 uses "Example Term", but only w01's glossary defines it.
        r = run(NODE, str(site / "tools" / "validate.js"), check=False)
        self.assertIn("defined only in another module", r.stdout)
        self.assertNotIn("names an option letter", r.stdout)

    def test_chat_prompt_uses_relative_paths(self):
        spec = dict(example_spec(), id="relp", chat={"sourcesDir": "../srcs", "port": 8799})
        site = build(self.tmp, spec, "relp")
        text = (site / "tools" / "chat_system_prompt.md").read_text(encoding="utf-8")
        self.assertIn("`../site/modules/*.html`", text)
        self.assertNotIn(str(self.tmp), text)

    def test_mermaid_loads_only_where_needed(self):
        # 3 MB: pages load it on demand (app.js), never from <head>
        site = build(self.tmp, example_spec(), "lazy")
        for page in site.rglob("*.html"):
            self.assertNotIn("mermaid.min.js", page.read_text(encoding="utf-8"), page)
        app = (site / "assets" / "app.js").read_text(encoding="utf-8")
        self.assertIn("'assets/vendor/mermaid.min.js'", app)
        for demo in REPO.glob("demo/*/site"):
            for page in demo.rglob("*.html"):
                self.assertNotIn("mermaid.min.js", page.read_text(encoding="utf-8"), page)

    def test_guided_install_docs_agree(self):
        # INSTALL.md (read by any AI before installing) points at the setup questions the skill ships
        install = (REPO / "INSTALL.md").read_text(encoding="utf-8")
        setup = (SKILL / "references" / "setup.md").read_text(encoding="utf-8")
        skill = (SKILL / "SKILL.md").read_text(encoding="utf-8")
        self.assertIn("skills/course-study-site/references/setup.md", install)
        self.assertIn("raw.githubusercontent.com/alston001/course-study-site/master/skills/course-study-site/references/setup.md", install)
        for f in (install, setup, skill):
            self.assertIn(".course-study-site/preferences.json", f)
        self.assertEqual([n for n in range(1, 10) if f"\n{n}. **" in setup], [1, 2, 3, 4, 5, 6])
        self.assertIn("six questions", install)
        self.assertIn("(INSTALL.md)", (REPO / "README.md").read_text(encoding="utf-8"))

    def test_mac_launchers_run(self):
        # macOS runs a double-clicked .command only if it has LF line ends and the executable bit
        cmds = sorted(REPO.glob("skills/**/*.command")) + sorted(REPO.glob("demo/**/*.command"))
        self.assertTrue(cmds)
        for p in cmds:
            data = p.read_bytes()
            self.assertTrue(data.startswith(b"#!/bin/sh\n"), p)
            self.assertNotIn(b"\r", data, p)
        if shutil.which("git") and (REPO / ".git").exists():
            listed = run("git", "ls-files", "-s", "--", "*.command", cwd=REPO).stdout.splitlines()
            self.assertTrue(listed)
            for line in listed:
                self.assertTrue(line.startswith("100755"), line)
        site = build(self.tmp, example_spec(), "macx")
        if os.name != "nt":
            for p in site.glob("*.command"):
                self.assertTrue(os.access(p, os.X_OK), p)

    def test_demo_uses_current_runtime(self):
        # After changing template/, refresh the demo: scaffold.py upgrade demo/statistics/site
        demo = REPO / "demo" / "statistics" / "site"
        if not demo.exists():
            self.skipTest("no demo")
        tpl = SKILL / "template"
        for full in (demo, REPO / "demo" / "intellectual-property" / "site"):
            if not full.exists():
                continue
            for rel in ("assets/app.js", "assets/chat.js", "assets/style.css", "assets/chat.css",
                        "tools/validate.js", "tools/chat_server.py", "tools/check_sources.py", "tools/course_search.py"):
                self.assertEqual((tpl / rel).read_bytes(), (full / rel).read_bytes(), str(full) + " " + rel)
            if NODE:
                r = run(NODE, str(full / "tools" / "validate.js"), check=False)
                self.assertIn("0 error(s), 0 warning(s)", r.stdout, str(full))
                self.assertNotIn("AUTHOR", r.stdout, str(full))
        lite = REPO / "demo" / "statistics-lite" / "site"
        if lite.exists():
            for rel in ("assets/app.js", "assets/style.css", "tools/validate.js", "tools/check_sources.py"):
                self.assertEqual((tpl / rel).read_bytes(), (lite / rel).read_bytes(), "lite " + rel)
            for rel in ("assets/chat.js", "tools/chat_server.py", "start-site.bat"):
                self.assertFalse((lite / rel).exists(), "lite demo should not have " + rel)
            if NODE:
                r = run(NODE, str(lite / "tools" / "validate.js"), check=False)
                self.assertIn("0 error(s), 0 warning(s)", r.stdout)

    def test_bad_language_tag_is_refused(self):
        spec_file = self.tmp / "badlang.json"
        spec_file.write_text(json.dumps(dict(example_spec(), lang="<script>")), encoding="utf-8")
        r = run(sys.executable, str(SCAFFOLD), "init", str(self.tmp / "badlang"), "--spec", str(spec_file), "--no-vendor", check=False)
        self.assertNotEqual(r.returncode, 0)

    def test_broad_sources_dir_is_refused(self):
        spec = dict(example_spec(), chat={"sourcesDir": str(Path.home())})
        spec_file = self.tmp / "broad.json"
        spec_file.write_text(json.dumps(spec), encoding="utf-8")
        r = run(sys.executable, str(SCAFFOLD), "init", str(self.tmp / "broad" / "site"), "--spec", str(spec_file), "--no-vendor", check=False)
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("sourcesDir", r.stdout)

    def test_upgrade_keeps_content_and_backs_up(self):
        site = build(self.tmp, example_spec(), "up")
        app = site / "assets" / "app.js"
        app.write_text("// old runtime\n", encoding="utf-8")
        page = site / "modules" / "w01.html"
        page.write_text("<p>my page</p>", encoding="utf-8")
        r = run(sys.executable, str(SCAFFOLD), "upgrade", str(site))
        self.assertIn("assets/app.js", r.stdout)
        self.assertNotEqual(app.read_text(encoding="utf-8"), "// old runtime\n")
        self.assertEqual(page.read_text(encoding="utf-8"), "<p>my page</p>")
        backups = list((site / "_backup").glob("*/assets/app.js"))
        self.assertEqual(len(backups), 1)
        self.assertIn("already up to date", run(sys.executable, str(SCAFFOLD), "upgrade", str(site)).stdout)


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class ChatServer(unittest.TestCase):
    """The server must only hand out site files, and only to the learner's own browser."""

    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp(prefix="css-srv-"))
        cls.site = build(cls.tmp, example_spec(), "srv")
        (cls.site / "_notes").mkdir(exist_ok=True)
        (cls.site / "_notes" / "brief.md").write_text("private", encoding="utf-8")
        (cls.site / "secret.env").write_text("KEY=1", encoding="utf-8")
        (cls.site.parent / "outside.txt").write_text("course file", encoding="utf-8")
        cls.port = free_port()
        env = dict(os.environ, STUDY_PORT=str(cls.port), CLAUDE_BIN=str(cls.tmp / "no-such-cli"))
        cls.proc = subprocess.Popen([sys.executable, str(cls.site / "tools" / "chat_server.py"), "--no-browser"],
                                    env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        # Wait for an HTTP answer, not just an open port.
        deadline = time.time() + 30
        while time.time() < deadline:
            try:
                c = http.client.HTTPConnection("127.0.0.1", cls.port, timeout=2)
                c.request("GET", "/index.html", headers={"Host": f"localhost:{cls.port}"})
                c.getresponse().read()
                c.close()
                break
            except OSError:
                time.sleep(0.2)

    @classmethod
    def tearDownClass(cls):
        cls.proc.terminate()
        cls.proc.wait(timeout=10)
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def req(self, method, path, headers=None, body=None):
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        h = {"Host": f"localhost:{self.port}"}
        h.update(headers or {})
        c.putrequest(method, path, skip_host=True, skip_accept_encoding=True)
        for k, v in h.items():
            c.putheader(k, v)
        c.endheaders(body)
        r = c.getresponse()
        data = r.read()
        c.close()
        return r.status, dict(r.getheaders()), data

    def test_pages_are_served_with_csp(self):
        status, headers, _ = self.req("GET", "/index.html")
        self.assertEqual(status, 200)
        self.assertIn("script-src 'self'", headers.get("Content-Security-Policy", ""))
        self.assertEqual(headers.get("X-Content-Type-Options"), "nosniff")

    def test_private_paths_are_hidden(self):
        for path in ["/tools/chat_server.py", "/%74ools/chat_server.py", "/x/../tools/validate.js", "/Tools/validate.js",
                     "/tools./validate.js", "/_notes/brief.md", "/%5Fnotes/brief.md", "/secret.env", "/assets/",
                     "/../outside.txt", "/..%2foutside.txt", "/%2e%2e/outside.txt"]:
            with self.subTest(path=path):
                self.assertEqual(self.req("GET", path)[0], 404, path)

    def test_other_sites_cannot_read_or_post(self):
        status, _, _ = self.req("GET", "/course.js", {"Sec-Fetch-Site": "cross-site", "Sec-Fetch-Mode": "no-cors", "Sec-Fetch-Dest": "script"})
        self.assertEqual(status, 403)
        status, _, _ = self.req("GET", "/index.html", {"Sec-Fetch-Site": "cross-site", "Sec-Fetch-Mode": "navigate", "Sec-Fetch-Dest": "document"})
        self.assertEqual(status, 200)
        body = b'{"question":"hi"}'
        status, _, _ = self.req("POST", "/api/chat", {"Sec-Fetch-Site": "cross-site", "Content-Type": "application/json",
                                                      "X-Study-Chat": "1", "Content-Length": str(len(body))}, body)
        self.assertEqual(status, 403)

    def test_csp_hash_matches_crlf_pages(self):
        # Pages saved with Windows line ends: browsers hash the script after turning CRLF into LF.
        import base64, hashlib
        script = "UI.ready(function () {\r\n  var x = 1;\r\n});\r\n"
        html = '<!doctype html>\r\n<html><head></head><body><article id="page"></article>\r\n<script>' + script + '</script>\r\n</body></html>'
        (self.site / "crlf.html").write_bytes(html.encode("utf-8"))
        want = base64.b64encode(hashlib.sha256(script.replace("\r\n", "\n").encode()).digest()).decode()
        _, headers, _ = self.req("GET", "/crlf.html")
        self.assertIn(want, headers.get("Content-Security-Policy", ""))

    def test_dns_rebinding_host_is_refused(self):
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        c.putrequest("GET", "/index.html", skip_host=True)
        c.putheader("Host", "evil.example")
        c.endheaders()
        self.assertEqual(c.getresponse().status, 403)
        c.close()

    def test_bad_content_length(self):
        status, _, _ = self.req("POST", "/api/chat", {"Origin": f"http://localhost:{self.port}", "Content-Type": "application/json",
                                                      "X-Study-Chat": "1", "Content-Length": "-1"})
        self.assertEqual(status, 400)

    def test_reply_language(self):
        import importlib.util
        spec = importlib.util.spec_from_file_location("cs_test", self.site / "tools" / "chat_server.py")
        old = sys.argv
        sys.argv = ["chat_server.py"]
        try:
            m = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(m)
        finally:
            sys.argv = old
        self.assertTrue(m.reply_language("zh-Hans-CN").startswith("Simplified Chinese"))
        self.assertTrue(m.reply_language("zh-Hant").startswith("Traditional Chinese"))
        self.assertTrue(m.reply_language("ja").startswith("Japanese"))
        self.assertEqual(m.reply_language("<b>"), "English (en)")

    def test_health(self):
        status, _, data = self.req("GET", "/api/health")
        self.assertEqual(status, 200)
        h = json.loads(data)
        self.assertIn("cli", h)
        self.assertIn("logged_in", h)


class FakeOpenAI(http.server.BaseHTTPRequestHandler):
    """Stands in for an OpenAI-compatible API: records each request, streams a fixed answer."""
    seen = []
    redirect = False

    def do_GET(self):  # only reached if the chat server followed a redirect
        FakeOpenAI.seen.append({"path": self.path, "auth": self.headers.get("Authorization"), "body": None})
        self.send_response(404)
        self.end_headers()

    def log_message(self, *a):
        pass

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        FakeOpenAI.seen.append({"path": self.path, "auth": self.headers.get("Authorization"), "body": body})
        if FakeOpenAI.redirect:
            self.send_response(302)
            self.send_header("Location", "/stolen")
            self.end_headers()
            return
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.end_headers()
        for piece in ("Hello", " world"):
            self.wfile.write(("data: " + json.dumps({"choices": [{"delta": {"content": piece}}]}) + "\n\n").encode())
        self.wfile.write(b"data: [DONE]\n\n")


class ChatOpenAICompatible(unittest.TestCase):
    """chat.provider "openai": passages from the course folder go to the API, the key never reaches the browser."""

    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp(prefix="css-oai-"))
        cls.fake = http.server.ThreadingHTTPServer(("127.0.0.1", 0), FakeOpenAI)
        threading.Thread(target=cls.fake.serve_forever, daemon=True).start()
        spec = dict(example_spec(), id="oai", chat={
            "sourcesDir": "..", "provider": "openai",
            "openai": {"baseUrl": f"http://127.0.0.1:{cls.fake.server_address[1]}/v1", "model": "test-model",
                       "keyEnv": "TEST_AI_KEY", "label": "TestAI"}})
        cls.site = build(cls.tmp, spec, "oai")
        (cls.site.parent / "lecture01.md").write_text(
            "# Lecture 1\n\nThe Tennis Court Oath was sworn on 20 June 1789 by the Third Estate.\n\n"
            "Unrelated paragraph about something else entirely.", encoding="utf-8")
        cls.port = free_port()
        env = dict(os.environ, STUDY_PORT=str(cls.port), TEST_AI_KEY="sk-test-secret-123")
        cls.proc = subprocess.Popen([sys.executable, str(cls.site / "tools" / "chat_server.py"), "--no-browser"],
                                    env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        deadline = time.time() + 30
        while time.time() < deadline:
            try:
                c = http.client.HTTPConnection("127.0.0.1", cls.port, timeout=2)
                c.request("GET", "/index.html", headers={"Host": f"localhost:{cls.port}"})
                c.getresponse().read()
                c.close()
                break
            except OSError:
                time.sleep(0.2)

    @classmethod
    def tearDownClass(cls):
        cls.proc.terminate()
        cls.proc.wait(timeout=10)
        cls.fake.shutdown()
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def call(self, method, path, body=None):
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=30)
        h = {"Host": f"localhost:{self.port}"}
        if body is not None:
            h.update({"Content-Type": "application/json", "X-Study-Chat": "1"})
            body = json.dumps(body).encode()
        c.request(method, path, body=body, headers=h)
        r = c.getresponse()
        data = r.read().decode("utf-8")
        c.close()
        return r.status, data

    def test_health_names_provider_without_key(self):
        status, data = self.call("GET", "/api/health")
        self.assertEqual(status, 200)
        h = json.loads(data)
        self.assertEqual((h["provider"], h["ready"], h["name"], h["model"]), ("openai", True, "TestAI", "test-model"))
        self.assertNotIn("sk-test-secret-123", data)

    def test_question_sends_passages_and_remembers_turns(self):
        FakeOpenAI.seen.clear()
        status, data = self.call("POST", "/api/chat", {"question": "When was the Tennis Court Oath sworn?",
                                                         "context": "Section: The Estates-General", "lang": "en"})
        self.assertEqual(status, 200)
        events = [json.loads(line) for line in data.splitlines() if line.strip()]
        text = "".join(e["v"] for e in events if e["t"] == "text")
        self.assertEqual(text, "Hello world")
        self.assertIn("lecture01.md", [e.get("v") for e in events if e["t"] == "tool_detail"])
        done = [e for e in events if e["t"] == "done"][-1]
        self.assertIsNone(done["error"])
        sent = FakeOpenAI.seen[-1]
        self.assertEqual(sent["path"], "/v1/chat/completions")
        self.assertEqual(sent["auth"], "Bearer sk-test-secret-123")
        self.assertEqual(sent["body"]["model"], "test-model")
        user = sent["body"]["messages"][-1]["content"]
        self.assertIn("20 June 1789", user)
        self.assertIn('file="lecture01.md"', user)
        self.assertIn("You cannot open files", sent["body"]["messages"][0]["content"])
        # second turn: the first question and answer are sent back
        self.call("POST", "/api/chat", {"question": "And who swore it?", "context": "", "session": done["session"]})
        roles = [m["role"] for m in FakeOpenAI.seen[-1]["body"]["messages"]]
        self.assertEqual(roles, ["system", "user", "assistant", "user"])
        self.assertEqual(FakeOpenAI.seen[-1]["body"]["messages"][2]["content"], "Hello world")

    def test_guide_me_mode_adds_tutor_note(self):
        FakeOpenAI.seen.clear()
        self.call("POST", "/api/chat", {"question": "Why did the Estates-General meet?", "context": "", "mode": "socratic"})
        self.assertIn("Tutor mode: guide, do not tell", FakeOpenAI.seen[-1]["body"]["messages"][-1]["content"])
        self.call("POST", "/api/chat", {"question": "Why did the Estates-General meet?", "context": "", "mode": "answer"})
        self.assertNotIn("Tutor mode", FakeOpenAI.seen[-1]["body"]["messages"][-1]["content"])

    def test_redirect_is_not_followed_with_the_key(self):
        FakeOpenAI.seen.clear()
        FakeOpenAI.redirect = True
        try:
            status, data = self.call("POST", "/api/chat", {"question": "Tennis Court Oath?", "context": ""})
        finally:
            FakeOpenAI.redirect = False
        done = [json.loads(line) for line in data.splitlines() if line.strip()][-1]
        self.assertIn("HTTP 302", done["error"])
        self.assertEqual([x["path"] for x in FakeOpenAI.seen], ["/v1/chat/completions"])

    def test_settings_refuse_plain_http_and_missing_key(self):
        import importlib.util
        spec = importlib.util.spec_from_file_location("cs_oai", self.site / "tools" / "chat_server.py")
        old = sys.argv
        sys.argv = ["chat_server.py"]
        try:
            m = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(m)
        finally:
            sys.argv = old
        m.CHAT["openai"] = {"baseUrl": "http://example.com/v1", "model": "x"}
        self.assertEqual(m.openai_settings()["problem"], "not_https")
        m.CHAT["openai"] = {"baseUrl": "https://example.com/v1", "model": "x", "keyEnv": "CSS_NO_SUCH_KEY_ENV"}
        self.assertEqual(m.openai_settings()["problem"], "no_key")
        m.CHAT["openai"] = {"baseUrl": "http://localhost:11434/v1", "model": "llama3", "keyEnv": "CSS_NO_SUCH_KEY_ENV"}
        self.assertIsNone(m.openai_settings()["problem"])  # a local model needs no key
        m.CHAT["openai"] = {"baseUrl": "https://example.com/v1", "model": "x", "keyEnv": "bad name; rm"}
        self.assertEqual(m.openai_settings()["key_env"], "OPENAI_API_KEY")


FAKE_CODEX = r'''
import json, os, sys
args = sys.argv[1:]
if args[:2] == ["exec", "--help"]:
    print("Usage: codex exec [OPTIONS] [PROMPT]\n  --json\n  --skip-git-repo-check\n  --sandbox <MODE>\n  --ephemeral\n  -m, --model")
    sys.exit(0)
if args[:2] == ["login", "status"]:
    print("Logged in using ChatGPT")
    sys.exit(0)
prompt = sys.stdin.read()
with open(os.environ["FAKE_CODEX_LOG"], "a", encoding="utf-8") as fh:
    fh.write(json.dumps({"args": args, "cwd": os.getcwd(), "prompt": prompt,
                         "api_key": "CODEX_API_KEY" in os.environ}) + "\n")
for ev in [{"type": "thread.started", "thread_id": "0199a213-81c0-7800-8aa1-bbab2a035a53"},
           {"type": "turn.started"},
           {"type": "item.started", "item": {"id": "item_1", "type": "command_execution", "command": "cat lecture01.md", "status": "in_progress"}},
           {"type": "item.completed", "item": {"id": "item_2", "type": "agent_message", "text": "Earlier turns: %d" % prompt.count("[Earlier question]")}},
           {"type": "turn.completed", "usage": {"input_tokens": 10, "output_tokens": 5}}]:
    print(json.dumps(ev), flush=True)
'''


class ChatCodex(unittest.TestCase):
    """chat.provider "codex": codex exec runs read-only in the course folder with the learner's sign-in."""

    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp(prefix="css-codex-"))
        spec = dict(example_spec(), id="cdx", chat={"sourcesDir": "..", "provider": "codex",
                                                    "codex": {"model": "gpt-test"}})
        cls.site = build(cls.tmp, spec, "cdx")
        fake = cls.tmp / "fake_codex.py"
        fake.write_text(FAKE_CODEX, encoding="utf-8")
        if os.name == "nt":
            cli = cls.tmp / "codex.cmd"
            cli.write_text(f'@"{sys.executable}" -I "{fake}" %*\r\n', encoding="utf-8")
        else:
            cli = cls.tmp / "codex"
            cli.write_text(f"#!/bin/sh\nexec '{sys.executable}' -I '{fake}' \"$@\"\n", encoding="utf-8")
            cli.chmod(0o755)
        cls.log = cls.tmp / "codex.log"
        cls.port = free_port()
        env = dict(os.environ, STUDY_PORT=str(cls.port), CODEX_BIN=str(cli), FAKE_CODEX_LOG=str(cls.log),
                   CODEX_API_KEY="sk-should-not-reach-codex")
        cls.proc = subprocess.Popen([sys.executable, str(cls.site / "tools" / "chat_server.py"), "--no-browser"],
                                    env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        deadline = time.time() + 30
        while time.time() < deadline:
            try:
                c = http.client.HTTPConnection("127.0.0.1", cls.port, timeout=2)
                c.request("GET", "/index.html", headers={"Host": f"localhost:{cls.port}"})
                c.getresponse().read()
                c.close()
                break
            except OSError:
                time.sleep(0.2)

    @classmethod
    def tearDownClass(cls):
        cls.proc.terminate()
        cls.proc.wait(timeout=10)
        shutil.rmtree(cls.tmp, ignore_errors=True)

    call = ChatOpenAICompatible.call

    def ask(self, question, session=None):
        status, data = self.call("POST", "/api/chat", {"question": question, "context": "Page: w01", "session": session})
        self.assertEqual(status, 200, data)
        return [json.loads(line) for line in data.splitlines() if line.strip()]

    def test_health(self):
        status, data = self.call("GET", "/api/health")
        h = json.loads(data)
        self.assertEqual((status, h["provider"], h["ready"], h["name"], h["model"]), (200, "codex", True, "Codex", "gpt-test"))

    def test_runs_read_only_in_course_folder_and_keeps_turns(self):
        first = self.ask("What happened on 20 June 1789?")
        session = first[0]["id"]
        self.assertIn({"t": "text", "v": "Earlier turns: 0"}, first)
        self.assertIn({"t": "tool_detail", "v": "cat lecture01.md"}, first)
        self.assertEqual((first[-1]["t"], first[-1]["error"]), ("done", None))
        run = json.loads(self.log.read_text(encoding="utf-8").splitlines()[-1])
        args = run["args"]
        self.assertEqual(args[0], "exec")
        self.assertEqual(args[args.index("--sandbox") + 1], "read-only")
        for flag in ("--json", "--skip-git-repo-check", "--ephemeral"):
            self.assertIn(flag, args)
        self.assertEqual(args[args.index("-m") + 1], "gpt-test")
        self.assertEqual(args[-1], "-")  # the prompt comes on stdin, never on the command line
        self.assertEqual(os.path.realpath(run["cwd"]), os.path.realpath(self.site.parent))
        self.assertIn("read-only sandbox", run["prompt"])
        self.assertIn("What happened on 20 June 1789?", run["prompt"])
        self.assertFalse(run["api_key"])
        second = self.ask("And after that?", session)
        self.assertIn({"t": "text", "v": "Earlier turns: 1"}, second)


FAKE_AGY = r'''
import json, os, sys
args = sys.argv[1:]
if args == ["--help"]:
    print("Usage: agy [options]\n  -p, --print\n  --input-format <fmt>\n  --output-format <fmt>\n  --settings <json|file>\n  --disable-slash-commands\n  --model <slug>")
    sys.exit(0)
if args == ["login", "--status"]:
    print("Signed in")
    sys.exit(0)
lines = [json.loads(l) for l in sys.stdin.read().splitlines() if l.strip()]
prompt = lines[0]["message"]["content"]
settings = json.load(open(args[args.index("--settings") + 1], encoding="utf-8"))
with open(os.environ["FAKE_AGY_LOG"], "a", encoding="utf-8") as fh:
    fh.write(json.dumps({"args": args, "cwd": os.getcwd(), "prompt": prompt, "events": [l["event"] for l in lines],
                         "settings": settings}) + "\n")
cid = "c-123"
out = [{"event": "init", "conversation_id": cid, "init": {"cwd": os.getcwd(), "tools": ["read_file"], "permission_mode": "request-review"}},
       {"event": "step_update", "step_update": {"conversation_id": cid, "step_index": 1, "state": "ACTIVE", "step_type": "tool",
                                                "tool_name": "read_file", "tool_info": {"name": "read_file", "parameters": {"file_path": "lecture01.md"}}}}]
if "FAIL" in prompt:
    out.append({"event": "result", "result": {"conversation_id": cid, "status": "ERROR", "error": "quota exceeded"}})
else:
    n = prompt.count("[Earlier question]")
    out += [{"event": "step_update", "step_update": {"conversation_id": cid, "state": "ACTIVE", "step_type": "agent_response", "text_delta": "Earlier turns: "}},
            {"event": "step_update", "step_update": {"conversation_id": cid, "state": "DONE", "step_type": "agent_response", "text_delta": str(n)}},
            {"event": "result", "result": {"conversation_id": cid, "status": "SUCCESS", "response": "Earlier turns: %d" % n}}]
for ev in out:
    print(json.dumps(ev), flush=True)
'''


class ChatAntigravity(unittest.TestCase):
    """chat.provider "antigravity": agy runs headless in the course folder with writes, commands and web denied."""

    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp(prefix="css-agy-"))
        spec = dict(example_spec(), id="agy", chat={"sourcesDir": "..", "provider": "antigravity",
                                                    "antigravity": {"model": "gemini-test"}})
        cls.site = build(cls.tmp, spec, "agysite")  # not "agy": the fake CLI below takes that name
        fake = cls.tmp / "fake_agy.py"
        fake.write_text(FAKE_AGY, encoding="utf-8")
        if os.name == "nt":
            cli = cls.tmp / "agy.cmd"
            cli.write_text(f'@"{sys.executable}" -I "{fake}" %*\r\n', encoding="utf-8")
        else:
            cli = cls.tmp / "agy"
            cli.write_text(f"#!/bin/sh\nexec '{sys.executable}' -I '{fake}' \"$@\"\n", encoding="utf-8")
            cli.chmod(0o755)
        cls.log = cls.tmp / "agy.log"
        cls.port = free_port()
        env = dict(os.environ, STUDY_PORT=str(cls.port), AGY_BIN=str(cli), FAKE_AGY_LOG=str(cls.log))
        cls.proc = subprocess.Popen([sys.executable, str(cls.site / "tools" / "chat_server.py"), "--no-browser"],
                                    env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        deadline = time.time() + 30
        while time.time() < deadline:
            try:
                c = http.client.HTTPConnection("127.0.0.1", cls.port, timeout=2)
                c.request("GET", "/index.html", headers={"Host": f"localhost:{cls.port}"})
                c.getresponse().read()
                c.close()
                break
            except OSError:
                time.sleep(0.2)

    @classmethod
    def tearDownClass(cls):
        cls.proc.terminate()
        cls.proc.wait(timeout=10)
        shutil.rmtree(cls.tmp, ignore_errors=True)

    call = ChatOpenAICompatible.call
    ask = ChatCodex.ask

    def test_health(self):
        status, data = self.call("GET", "/api/health")
        h = json.loads(data)
        self.assertEqual((status, h["provider"], h["ready"], h["name"], h["model"]),
                         (200, "antigravity", True, "Antigravity", "gemini-test"))

    def test_streams_read_only_in_course_folder_and_keeps_turns(self):
        first = self.ask("What happened on 20 June 1789?")
        session = first[0]["id"]
        self.assertEqual("".join(e["v"] for e in first if e["t"] == "text"), "Earlier turns: 0")
        self.assertEqual(len([e for e in first if e["t"] == "text"]), 2)  # streamed, not repeated from result
        self.assertIn({"t": "tool_detail", "v": "read_file lecture01.md"}, first)
        self.assertEqual((first[-1]["t"], first[-1]["error"]), ("done", None))
        run = json.loads(self.log.read_text(encoding="utf-8").splitlines()[-1])
        args = run["args"]
        self.assertNotIn("-p", args)  # the prompt comes on stdin, never on the command line
        self.assertEqual(args[args.index("--input-format") + 1], "stream-json")
        self.assertEqual(args[args.index("--output-format") + 1], "stream-json")
        self.assertEqual(args[args.index("--model") + 1], "gemini-test")
        self.assertIn("--disable-slash-commands", args)
        self.assertEqual(run["events"], ["user"])
        deny = run["settings"]["permissions"]["deny"]
        for rule in ("write_file(*)", "command(*)", "read_url(*)", "execute_url(*)", "download_url(*)", "mcp(*)"):
            self.assertIn(rule, deny)
        self.assertEqual(run["settings"]["agentMode"], "")  # not auto mode, which approves edits
        self.assertFalse(run["settings"]["allowNonWorkspaceAccess"])
        self.assertEqual(os.path.realpath(run["cwd"]), os.path.realpath(self.site.parent))
        self.assertIn("What happened on 20 June 1789?", run["prompt"])
        second = self.ask("And after that?", session)
        self.assertEqual("".join(e["v"] for e in second if e["t"] == "text"), "Earlier turns: 1")

    def test_reports_errors(self):
        events = self.ask("FAIL please")
        self.assertEqual((events[-1]["t"], events[-1]["error"]), ("done", "quota exceeded"))


class CourseSearch(unittest.TestCase):
    """tools/course_search.py: finds the right passage, reads Chinese, skips runtime code and private notes."""

    def test_ranking_and_skips(self):
        import importlib.util
        tools = SKILL / "template" / "tools"
        spec = importlib.util.spec_from_file_location("course_search_t", tools / "course_search.py")
        cs = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cs)
        tmp = Path(tempfile.mkdtemp(prefix="css-search-"))
        try:
            (tmp / "week1.md").write_text("Photosynthesis turns light into chemical energy in the chloroplast.", encoding="utf-8")
            (tmp / "week2.txt").write_text("Mitosis splits one cell into two identical daughter cells.", encoding="utf-8")
            (tmp / "mitosis_api_token.txt").write_text("mitosis sk-live-123", encoding="utf-8")
            (tmp / "第三週.md").write_text("光合作用在葉綠體中進行，把光能轉成化學能。", encoding="utf-8")
            site = tmp / "site"
            for d in ("_notes", "tools", "node_modules"):
                (site / d).mkdir(parents=True)
                (site / d / "x.md").write_text("mitosis secret note", encoding="utf-8")
            idx = cs.CourseIndex(tmp, site)
            hits = idx.search("What does mitosis do to a cell?")
            self.assertEqual(hits[0][0], "week2.txt")
            self.assertTrue(all("secret" not in h[2] and "sk-live" not in h[2] for h in hits))
            zh = idx.search("葉綠體是什麼")
            self.assertEqual(zh[0][0], "第三週.md")
            self.assertEqual(idx.search("zzqx nothing matches"), [])
        finally:
            shutil.rmtree(tmp, ignore_errors=True)


class LiteMode(unittest.TestCase):
    """mode "lite" (and chat: false): no chat files, no launchers; the site needs only a browser."""

    def test_lite_site_has_no_chat_runtime(self):
        tmp = Path(tempfile.mkdtemp(prefix="css-lite-"))
        try:
            site = build(tmp, dict(example_spec(), id="lite", mode="lite"), "lite")
            names = sorted(p.relative_to(site).as_posix() for p in site.rglob("*") if p.is_file())
            for gone in ("assets/chat.js", "assets/chat.css", "tools/chat_server.py", "tools/course_search.py",
                         "tools/chat_system_prompt.md", "start-site.bat", "start-site.command", "sign-in.bat"):
                self.assertNotIn(gone, names)
            for kept in ("assets/app.js", "assets/style.css", "index.html", "review.html", "glossary.html",
                         "roadmap.html", "modules/w01.html", "data/w01.js", "tools/validate.js"):
                self.assertIn(kept, names)
            cfg = json.loads((site / "course.js").read_text(encoding="utf-8").split("=", 1)[1].strip().rstrip(";"))
            self.assertIs(cfg["chat"], False)
            self.assertEqual(cfg["mode"], "lite")
            page = (site / "modules" / "w01.html").read_text(encoding="utf-8")
            home = (site / "index.html").read_text(encoding="utf-8")
            for text in (page, home):
                self.assertNotIn("widget", text)
                self.assertNotIn("<!--full", text)
                self.assertNotIn("<!--lite", text)
            self.assertNotIn("UI.ready", page)
            self.assertIn("Work the examples yourself", home)
            one = build(tmp, dict(example_spec(), id="one", modules=example_spec()["modules"][:1]), "one")
            self.assertIn("1 week</span>", (one / "index.html").read_text(encoding="utf-8"))
            # upgrade keeps it chat-free; turning chat on and upgrading brings the chat files back
            self.assertIn("already up to date", run(sys.executable, str(SCAFFOLD), "upgrade", str(site)).stdout)
            cfg["chat"] = {"sourcesDir": ".."}
            (site / "course.js").write_text("window.COURSE_CONFIG = " + json.dumps(cfg) + ";\n", encoding="utf-8")
            run(sys.executable, str(SCAFFOLD), "upgrade", str(site))
            self.assertTrue((site / "assets" / "chat.js").exists())
            self.assertTrue((site / "start-site.bat").exists())
            if NODE:
                r = run(NODE, str(site / "tools" / "validate.js"), check=False)
                self.assertIn(" 0 error(s)", " " + r.stdout.splitlines()[-1])
        finally:
            shutil.rmtree(tmp, ignore_errors=True)

    def test_full_mode_drops_the_markers(self):
        tmp = Path(tempfile.mkdtemp(prefix="css-full-"))
        try:
            site = build(tmp, example_spec(), "full")
            page = (site / "modules" / "w01.html").read_text(encoding="utf-8")
            home = (site / "index.html").read_text(encoding="utf-8")
            for text in (page, home):
                self.assertNotIn("<!--full", text)
                self.assertNotIn("/full-->", text)
                self.assertNotIn("<!--lite", text)
            self.assertIn('class="widget"', page)
            self.assertIn("UI.ready", page)
            self.assertIn("Blocks marked", home)
        finally:
            shutil.rmtree(tmp, ignore_errors=True)

    def test_bad_mode_is_refused(self):
        tmp = Path(tempfile.mkdtemp(prefix="css-lite-"))
        try:
            spec_file = tmp / "s.json"
            spec_file.write_text(json.dumps(dict(example_spec(), mode="tiny")), encoding="utf-8")
            r = run(sys.executable, str(SCAFFOLD), "init", str(tmp / "site"), "--spec", str(spec_file), "--no-vendor", check=False)
            self.assertNotEqual(r.returncode, 0)
            self.assertIn("'mode'", r.stdout)
        finally:
            shutil.rmtree(tmp, ignore_errors=True)

    def test_no_python_guide_matches_scaffold(self):
        """references/no-python.md repeats the pinned hashes and config keys; keep them in step."""
        guide = (SKILL / "references" / "no-python.md").read_text(encoding="utf-8")
        code = SCAFFOLD.read_text(encoding="utf-8")
        import re as _re
        for name in ("KATEX_SHA256", "MERMAID_SHA256", "KATEX_URL", "MERMAID_URL"):
            value = _re.search(name + r' = "([^"]+)"', code).group(1)
            self.assertIn(value, guide, name)
        keys = _re.search(r"CONFIG_KEYS = \[(.*?)\]", code, _re.S).group(1)
        self.assertIn(" ".join(_re.findall(r'"([^"]+)"', keys)), " ".join(guide.split()))
        chat_only = _re.search(r"CHAT_ONLY = \{(.*?)\}", code, _re.S).group(1)
        for rel in _re.findall(r'"([^"]+)"', chat_only):
            self.assertIn(rel.split("/", 1)[1], guide, rel)


if __name__ == "__main__":
    unittest.main()
