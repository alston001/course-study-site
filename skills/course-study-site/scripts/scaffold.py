#!/usr/bin/env python3
"""Create or update a course study site from the skill's template.

    python scaffold.py init   <site_dir> --spec course_spec.json [--no-vendor | --vendor-from DIR] [--force]
    python scaffold.py sync   <site_dir> [--spec course_spec.json]   # add stubs for modules added since init
    python scaffold.py vendor <site_dir> [--from DIR]                # (re)install KaTeX + Mermaid for offline use
    python scaffold.py strings <site_dir> [--write]                  # list UI strings to translate (other languages)
    python scaffold.py upgrade <site_dir>                            # update the runtime of an existing site

init copies the runtime (assets/, tools/, launchers), writes course.js from the spec, renders the
home / glossary / review / roadmap pages, and creates one stub page + data file per module.
It never overwrites an existing page or data file (use --force to overwrite runtime files only).
upgrade replaces assets/, tools/ and the launchers with this version of the skill, keeping a copy of every
replaced file in _backup/<time>/; course.js, pages, data and tools/chat_system_prompt.md are never touched.
The spec format is documented in references/course-spec.md.
"""
from __future__ import annotations

import argparse
import filecmp
import hashlib
import time
import io
import json
import os
import re
import shutil
import sys
import tarfile
import urllib.request
from pathlib import Path

SKILL = Path(__file__).resolve().parent.parent
TPL = SKILL / "template"
PAGES = TPL / "pages"

# Pinned offline libraries (downloaded once, then the site never touches the network).
KATEX_URL = "https://registry.npmjs.org/katex/-/katex-0.16.11.tgz"
KATEX_SHA256 = "8c5494c5f7d8e8bf73ff3fe64d4bd09a340e4878b7eec9bbd9ef8d8f3e24193f"  # matches npm dist.integrity (sha512)
MERMAID_URL = "https://cdn.jsdelivr.net/npm/mermaid@10.9.1/dist/mermaid.min.js"
MERMAID_SHA256 = "61b335a46df05a7ce1c98378f60e5f3e77a7fb608a1056997e8a649304a936d6"

CONFIG_KEYS = ["id", "title", "title_alt", "lang", "contentLang", "langLabel", "theme", "moduleWord", "moduleLabel",
               "modules", "extras", "extrasHeading", "extrasHeading_alt", "extraData", "dataNames", "afterLast",
               "roadmap", "mirror", "shuffleQuiz", "chat", "sources", "style", "strings", "aiNotice", "mode", "examDate", "today"]
# Files only the chat panel needs: left out of sites with "chat": false (and every "mode": "lite" site),
# so those sites need nothing but a browser.
CHAT_ONLY = {"assets/chat.js", "assets/chat.css", "tools/chat_server.py", "tools/chat_system_prompt.md",
             "tools/course_search.py", "tools/agy_readonly.json"}
RTL_LANGS = {"ar", "he", "fa", "ur", "ps", "yi", "dv", "ckb", "sd", "ug"}
LANG_RE = re.compile(r"^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8}){0,3}$")


def die(msg: str) -> None:
    print("error:", msg)
    sys.exit(1)


def is_zh_hant(lang: str) -> bool:
    low = str(lang).lower()
    return low.startswith("zh") and not re.match(r"zh-(hans|cn|sg|my)\b", low)


def lang_dir(lang: str) -> str:
    """Which built-in page templates to start from: Traditional Chinese or English (all other languages)."""
    return "zh" if is_zh_hant(lang) else "en"


def html_lang(lang: str) -> str:
    return "zh-Hant" if str(lang).lower() in ("zh", "zh-hant") else str(lang)


def is_rtl(lang: str) -> bool:
    return str(lang).lower().split("-")[0] in RTL_LANGS


def load_spec(path: Path) -> dict:
    spec = json.loads(path.read_text(encoding="utf-8"))
    for key in ("id", "title", "lang", "modules"):
        if not spec.get(key):
            die(f"spec is missing '{key}'")
    if spec.get("mode", "full") not in ("full", "lite"):
        die(f"'mode' must be \"full\" or \"lite\" (got {spec['mode']!r})")
    if "examDate" in spec and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", str(spec["examDate"])):
        die(f"'examDate' must be a date written YYYY-MM-DD (got {spec['examDate']!r})")
    if spec.get("mode") == "lite":
        spec["chat"] = False  # lite: quizzes, flashcards, glossary and review only; no chat, no Python
    for key in ("lang", "contentLang"):
        if spec.get(key) and not LANG_RE.match(str(spec[key])):
            die(f"'{key}' must be a language tag such as en, zh-Hant, ja, es or ar (got {spec[key]!r})")
    seen = set()
    for i, m in enumerate(spec["modules"]):
        if not m.get("id") or not m.get("title"):
            die(f"module #{i + 1} needs 'id' and 'title'")
        if not m["id"].replace("-", "").replace("_", "").isalnum():
            die(f"module id '{m['id']}' must be letters, digits, - or _")
        if m["id"] in seen:
            die(f"duplicate module id '{m['id']}'")
        seen.add(m["id"])
    return spec


def write_config(site: Path, spec: dict) -> None:
    cfg = {k: spec[k] for k in CONFIG_KEYS if k in spec}
    old_file = site / "course.js"
    if old_file.exists():
        # Rewriting from a spec must not lose what was added to course.js since: keep a copy, and carry
        # over translations and any setting the spec does not mention.
        keep = site / "_backup" / time.strftime("%Y%m%d-%H%M%S")
        keep.mkdir(parents=True, exist_ok=True)
        shutil.copy2(old_file, keep / "course.js")
        try:
            old = read_config(site)
        except (ValueError, IndexError):
            old = {}
        for k, v in old.items():
            cfg.setdefault(k, v)
        if isinstance(old.get("mirror"), dict) and isinstance(cfg.get("mirror"), dict) and "strings" in old["mirror"]:
            cfg["mirror"].setdefault("strings", old["mirror"]["strings"])
        print(f"previous course.js saved in {keep}")
    cfg.setdefault("moduleWord", "Module" if lang_dir(spec["lang"]) == "en" else "單元")
    cfg.setdefault("chat", {"sourcesDir": "..", "port": 8765})
    cfg.setdefault("sources", {"dir": "..", "rules": []})
    if cfg.get("chat"):
        src = (site / cfg["chat"].get("sourcesDir", "..")).resolve()
        home = Path.home().resolve()
        broad = {home, *(home / n for n in ("Desktop", "Documents", "Downloads", "OneDrive"))}
        if src in broad or src.parent == src:
            die(f"chat.sourcesDir resolves to {src}, which would let the chat read far more than the course. "
                "Put the course materials (and the site) in their own folder, or set chat.sourcesDir to it.")
    save_config(site, cfg)


def save_config(site: Path, cfg: dict) -> None:
    body = json.dumps(cfg, ensure_ascii=False, indent=2)
    # write_bytes, not write_text(newline=): that argument needs Python 3.10, and macOS ships 3.9
    (site / "course.js").write_bytes((
        "// Course settings, read by assets/app.js, assets/chat.js and tools/*.\n"
        "// Keep the object valid JSON (double quotes, no trailing commas): the Python tools parse it.\n"
        "window.COURSE_CONFIG = " + body + ";\n").encode("utf-8"))


def read_config(site: Path) -> dict:
    text = (site / "course.js").read_text(encoding="utf-8")
    return json.loads(text.split("COURSE_CONFIG", 1)[1].split("=", 1)[1].strip().rstrip(";"))


def page(body: str, *, lang: str, root: str, title: str, attrs: str, data_id: str | None = None,
         content_lang: str | None = None) -> str:
    head = (PAGES / "head.html").read_text(encoding="utf-8")
    data = f'<script src="{root}data/{data_id}.js"></script>\n' if data_id else ""
    head = head.replace("{{PAGE_TITLE}}", title).replace("{{ROOT}}", root).replace("{{DATA_SCRIPT}}", data)
    direction = ' dir="rtl"' if is_rtl(lang) else ""
    if content_lang and content_lang.lower() != str(lang).lower():
        # UI in the learner's language, course text in the course's language (screen readers and fonts follow lang).
        cdir = ' dir="rtl"' if is_rtl(content_lang) else (' dir="ltr"' if direction else "")
        body = body.replace('<article id="page"', f'<article id="page" lang="{html_lang(content_lang)}"{cdir}', 1)
    return f'<!doctype html>\n<html lang="{html_lang(lang)}"{direction} data-root="{root}" {attrs}>\n{head}<body>\n{body}</body>\n</html>\n'


FULL_RE = re.compile(r"<!--full-->\n(.*?)<!--/full-->\n", re.S)
LITE_RE = re.compile(r"<!--lite\n(.*?)-->\n", re.S)


def for_mode(text: str, cfg: dict) -> str:
    """Page templates mark widget-only parts with <!--full-->...<!--/full--> and the lite-mode
    replacement with <!--lite ... -->. Keep the one that fits the site's mode."""
    lite = cfg.get("mode") == "lite"
    text = FULL_RE.sub("" if lite else r"\1", text)
    return LITE_RE.sub(r"\1" if lite else "", text)


def put(path: Path, text: str, overwrite: bool = False) -> bool:
    if path.exists() and not overwrite:
        return False
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="\n") as fh:  # same bytes on every OS
        fh.write(text)
    return True


def render_pages(site: Path, cfg: dict, spec: dict) -> list[str]:
    made = []
    ld = lang_dir(cfg["lang"])
    zh = ld == "zh"
    fill = {
        "{{TITLE}}": spec.get("title_long") or cfg["title"],
        "{{TAGLINE}}": spec.get("tagline", ""),
        "{{KICKER}}": spec.get("kicker", cfg["title"]).upper(),
        "{{MODULE_COUNT}}": str(len(cfg["modules"])),
    }
    # What the course calls its units, for "3 chapters" / "All Chapters" on the home page.
    word = str(cfg.get("moduleWord") or "")
    if zh:
        units = word if word and "{n}" not in word.lower() else "單元"
        fill.update({"{{UNITS}}": units, "{{UNITS_TITLE}}": units})
    else:
        english = str(cfg["lang"]).lower().split("-")[0] == "en"
        if spec.get("moduleWordPlural"):
            plural = str(spec["moduleWordPlural"])
        elif word and "{n}" not in word.lower():
            plural = word + "s" if english else word
        else:
            plural = "Modules"
        count_word = plural
        if len(cfg["modules"]) == 1:  # "1 chapter", not "1 chapters"
            count_word = word if word and "{n}" not in word.lower() else "Module"
        fill.update({"{{UNITS}}": count_word.lower() if count_word[:1].isupper() and count_word[1:].islower() else count_word,
                     "{{UNITS_TITLE}}": plural[:1].upper() + plural[1:]})
    body = for_mode((PAGES / ld / "index.html").read_text(encoding="utf-8"), cfg)
    for k, v in fill.items():
        body = body.replace(k, v)
    if put(site / "index.html", page(body, lang=cfg["lang"], root="", title=cfg["title"], attrs='data-page="home"')):
        made.append("index.html")
    tr = (lambda zh_text, en_text: zh_text if zh else (cfg.get("strings") or {}).get(en_text) or en_text)
    for name, kind, title in (("glossary.html", "glossary", tr("術語表", "Glossary")),
                              ("review.html", "review", tr("記憶卡與綜合測驗", "Flashcards & Mixed Quiz"))):
        body = (PAGES / "builtin.html").read_text(encoding="utf-8").replace("{{BUILTIN}}", kind)
        if put(site / name, page(body, lang=cfg["lang"], root="", title=title, attrs=f'data-page="{kind}"')):
            made.append(name)
    if cfg.get("roadmap", True) is not False:
        body = (PAGES / ld / "roadmap.html").read_text(encoding="utf-8")
        if put(site / "roadmap.html", page(body, lang=cfg["lang"], content_lang=cfg.get("contentLang"), root="", title=tr("整門課的地圖", "Course Map"), attrs='data-page="roadmap"')):
            made.append("roadmap.html")
    made += make_module_stubs(site, cfg)
    return made


def make_module_stubs(site: Path, cfg: dict) -> list[str]:
    made = []
    ld = lang_dir(cfg["lang"])
    word = cfg.get("moduleWord") or ("Module" if ld == "en" else "單元")
    tpl = for_mode((PAGES / ld / "module.html").read_text(encoding="utf-8"), cfg)
    data_tpl = (PAGES / "data.js").read_text(encoding="utf-8")
    for i, m in enumerate(cfg["modules"]):
        n = m.get("n", i + 1)
        w = str(word).upper() if ld == "en" else str(word)
        label = w.replace("{N}", str(n)) if "{N}" in w else (w.replace("{n}", str(n)) if "{n}" in w else f"{w} {n}")
        body = tpl.replace("{{MODULE_WORD}} {{N}}", label).replace("{{MODULE_TITLE}}", m["title"])
        did = m.get("data", m["id"])
        if put(site / "modules" / f"{m['id']}.html", page(body, lang=cfg["lang"], content_lang=cfg.get("contentLang"), root="../", title=m["title"], attrs=f'data-module="{m["id"]}"', data_id=did)):
            made.append(f"modules/{m['id']}.html")
        if put(site / "data" / f"{did}.js", data_tpl.replace("{{ID}}", did)):
            made.append(f"data/{did}.js")
    for did in cfg.get("extraData", []):
        if put(site / "data" / f"{did}.js", data_tpl.replace("{{ID}}", did)):
            made.append(f"data/{did}.js")
    return made


def runtime_files(site: Path, chat: bool = True):
    """(template file, site file) for every runtime file the skill owns. Without the chat panel the
    chat files and the launchers (which only start the chat server) are left out."""
    for sub in ("assets", "tools"):
        for src in sorted((TPL / sub).rglob("*")):
            if src.is_file() and "__pycache__" not in src.parts:
                rel = src.relative_to(TPL).as_posix()
                if chat or rel not in CHAT_ONLY:
                    yield src, site / sub / src.relative_to(TPL / sub)
    if chat:
        for src in sorted((TPL / "launchers").iterdir()):
            yield src, site / src.name


def copy_runtime(site: Path, force: bool, backup: Path | None = None, chat: bool = True) -> list[str]:
    changed = []
    for src, dst in runtime_files(site, chat):
        if dst.name == "chat_system_prompt.md" and dst.exists():
            continue  # written per course; never replace
        if dst.exists() and (not force or filecmp.cmp(src, dst, shallow=False)):
            continue
        rel = dst.relative_to(site).as_posix()
        if backup and dst.exists():
            keep = backup / rel
            keep.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(dst, keep)
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(src, dst)
        if dst.suffix == ".command":  # macOS runs a double-clicked .command only if it is executable
            dst.chmod(dst.stat().st_mode | 0o111)
        changed.append(rel)
    return changed


def fill_prompt(site: Path, spec: dict) -> None:
    p = site / "tools" / "chat_system_prompt.md"
    if not p.exists():  # no chat panel
        return
    text = p.read_text(encoding="utf-8")
    if "{{COURSE_NAME}}" not in text:
        return
    cp = spec.get("chatPrompt", {})
    rules = cp.get("styleRules") or []
    src_dir = (site / ((spec.get("chat") or {}).get("sourcesDir", ".."))).resolve()
    # Relative to the chat's working directory (the sources folder), so the site can be moved or
    # shared without exposing the learner's folder names. Different drives on Windows: no choice.
    try:
        site_rel = Path(os.path.relpath(site.resolve(), src_dir)).as_posix()
    except ValueError:
        site_rel = str(site.resolve())
    text = (text.replace("{{COURSE_NAME}}", spec.get("title_long") or spec["title"])
                .replace("{{LEARNER_SUMMARY}}", cp.get("learner", "- (not described yet)"))
                .replace("{{SOURCES_SUMMARY}}", cp.get("sources", "lecture files, readings and notes in this folder."))
                .replace("{{SITE_REL}}", site_rel)
                .replace("{{STYLE_RULES}}", "\n".join(f"- {r}" for r in rules)))
    p.write_bytes(text.encode("utf-8"))


def fetch(url: str) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "course-study-site-scaffold"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def check_hash(name: str, data: bytes, want: str | None) -> None:
    got = hashlib.sha256(data).hexdigest()
    if not want:
        die(f"{name}: no pinned SHA-256 in scaffold.py; refusing to install an unverified download (got {got})")
    if got != want:
        die(f"{name}: SHA-256 mismatch (got {got}); refusing to install")


def install_vendor(site: Path, from_dir: Path | None) -> None:
    vendor = site / "assets" / "vendor"
    if from_dir:
        # Accept the vendor folder itself or a whole site folder that contains one.
        if not (from_dir / "katex").exists() and (from_dir / "assets" / "vendor" / "katex").exists():
            from_dir = from_dir / "assets" / "vendor"
        for rel in ("katex", "mermaid.min.js"):
            src = from_dir / rel
            if not src.exists():
                die(f"{src} not found")
            dst = vendor / rel
            if src.is_dir():
                shutil.copytree(src, dst, dirs_exist_ok=True)
            else:
                dst.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(src, dst)
        print("vendor libraries copied from", from_dir)
        return
    print("downloading KaTeX and Mermaid (one time, about 4 MB)...")
    tgz = fetch(KATEX_URL)
    check_hash("katex", tgz, KATEX_SHA256)
    want = {"package/dist/katex.min.js": "katex/katex.min.js",
            "package/dist/katex.min.css": "katex/katex.min.css",
            "package/dist/contrib/auto-render.min.js": "katex/contrib/auto-render.min.js"}
    with tarfile.open(fileobj=io.BytesIO(tgz), mode="r:gz") as tar:
        for member in tar.getmembers():
            name = member.name
            target = want.get(name)
            if target is None and name.startswith("package/dist/fonts/") and name.endswith(".woff2") and "/" not in name[len("package/dist/fonts/"):]:
                target = "katex/fonts/" + name.rsplit("/", 1)[1]
            if target and member.isfile():
                dst = vendor / target
                dst.parent.mkdir(parents=True, exist_ok=True)
                dst.write_bytes(tar.extractfile(member).read())
    js = fetch(MERMAID_URL)
    check_hash("mermaid", js, MERMAID_SHA256)
    (vendor / "mermaid.min.js").write_bytes(js)
    print("vendor libraries installed in", vendor)


def cmd_init(a) -> None:
    site = Path(a.site).resolve()
    spec = load_spec(Path(a.spec))
    if (site / "course.js").exists() and not a.force:
        die(f"{site} already has course.js; use 'sync' to add modules or 'upgrade' to update the runtime "
            "(--force rewrites course.js from the spec and replaces the runtime; copies go to _backup/)")
    site.mkdir(parents=True, exist_ok=True)
    copy_runtime(site, a.force, backup=site / "_backup" / time.strftime("%Y%m%d-%H%M%S") if a.force else None,
                 chat=spec.get("chat") is not False)
    write_config(site, spec)
    fill_prompt(site, spec)
    made = render_pages(site, read_config(site), spec)
    print(f"site created in {site}")
    for m in made:
        print("  +", m)
    if a.no_vendor:
        print("skipped vendor libraries; run 'scaffold.py vendor' before opening pages with math or diagrams")
    else:
        install_vendor(site, Path(a.vendor_from) if a.vendor_from else None)


def cmd_sync(a) -> None:
    site = Path(a.site).resolve()
    if a.spec:
        spec = load_spec(Path(a.spec))
        write_config(site, spec)
    made = make_module_stubs(site, read_config(site))
    print("new stubs:" if made else "nothing new to create")
    for m in made:
        print("  +", m)


T_CALL = re.compile(r"""\bT\(\s*'((?:\\.|[^'\\])*)'\s*,\s*'((?:\\.|[^'\\])*)'""")


def ui_strings(root: Path) -> list[str]:
    """English UI strings used by the runtime, in order of first use."""
    out: list[str] = []
    for name in ("app.js", "chat.js"):
        f = root / "assets" / name
        if not f.exists():
            continue
        for m in T_CALL.finditer(f.read_text(encoding="utf-8")):
            en = re.sub(r"\\(.)", r"\1", m.group(2))
            if en not in out:
                out.append(en)
    return out


def cmd_strings(a) -> None:
    site = Path(a.site).resolve()
    cfg = read_config(site)
    keys = ui_strings(site)
    targets = [("strings", cfg.get("lang", "en"), cfg)]
    if isinstance(cfg.get("mirror"), dict):
        targets.append(("mirror.strings", cfg["mirror"].get("lang", "en"), cfg["mirror"]))
    changed = False
    for label, lang, holder in targets:
        if lang_dir(lang) == "zh" or str(lang).lower().startswith("en"):
            print(f"{label}: {lang} is built in; nothing to translate")
            continue
        have = holder.get("strings") or {}
        missing = [k for k in keys if not have.get(k)]
        print(f"{label} ({lang}): {len(keys) - len(missing)} of {len(keys)} translated")
        if a.write and missing:
            merged = {k: have.get(k, "") for k in keys}
            merged.update({k: v for k, v in have.items() if k not in merged})
            holder["strings"] = merged
            changed = True
        elif missing:
            for k in missing:
                print("  ", json.dumps(k, ensure_ascii=False))
    if changed:
        save_config(site, cfg)
        print("course.js now lists every string; fill the empty values (keep {placeholders} and HTML tags as they are).")


def cmd_upgrade(a) -> None:
    site = Path(a.site).resolve()
    if not (site / "course.js").exists():
        die(f"{site} has no course.js; is this a study site?")
    read_config(site)  # fails early on a broken course.js
    backup = site / "_backup" / time.strftime("%Y%m%d-%H%M%S")
    changed = copy_runtime(site, force=True, backup=backup, chat=read_config(site).get("chat") is not False)
    if not changed:
        print("already up to date")
        return
    print(f"updated {len(changed)} runtime file(s); replaced versions saved in {backup}")
    for rel in changed:
        print("  ~", rel)
    if not (site / "assets" / "vendor" / "katex").exists():
        print("note: KaTeX/Mermaid are missing; run 'scaffold.py vendor' for math and diagrams")
    cfg = read_config(site)
    if lang_dir(cfg.get("lang", "en")) == "en" and not str(cfg.get("lang", "en")).lower().startswith("en"):
        print("new UI text may need translating: run 'scaffold.py strings' (see references/course-spec.md)")
    print("then run: node tools/validate.js")


def cmd_vendor(a) -> None:
    install_vendor(Path(a.site).resolve(), Path(getattr(a, "from")) if getattr(a, "from") else None)


def main() -> None:
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except AttributeError:
        pass
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("init"); p.add_argument("site"); p.add_argument("--spec", required=True)
    p.add_argument("--no-vendor", action="store_true"); p.add_argument("--vendor-from"); p.add_argument("--force", action="store_true")
    p.set_defaults(fn=cmd_init)
    p = sub.add_parser("sync"); p.add_argument("site"); p.add_argument("--spec"); p.set_defaults(fn=cmd_sync)
    p = sub.add_parser("vendor"); p.add_argument("site"); p.add_argument("--from"); p.set_defaults(fn=cmd_vendor)
    p = sub.add_parser("upgrade"); p.add_argument("site"); p.set_defaults(fn=cmd_upgrade)
    p = sub.add_parser("strings"); p.add_argument("site"); p.add_argument("--write", action="store_true")
    p.set_defaults(fn=cmd_strings)
    a = ap.parse_args()
    a.fn(a)


if __name__ == "__main__":
    main()
