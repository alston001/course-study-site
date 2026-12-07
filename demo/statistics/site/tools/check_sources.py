"""Detect new or changed course source files and list which site pages to update.

Usage (from the site folder):
    python tools/check_sources.py            # report changes since the last baseline
    python tools/check_sources.py --accept   # after updating the site, record the current state

Settings come from course.js:
    "sources": {
      "dir": "..",                              # folder that holds the course materials, relative to the site
      "skip": ["node_modules", ".git"],         # folder names to ignore (the site folder itself is always ignored)
      "rules": [{"match": "week0?1|lecture_01", "pages": ["m01"]}]   # first matching regex wins
    }
The baseline is stored in tools/sources_manifest.json.
"""
from __future__ import annotations

import hashlib
import json
import re
import sys
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent
MANIFEST = SITE / "tools" / "sources_manifest.json"
SOURCE_EXT = {".md", ".txt", ".pdf", ".docx", ".doc", ".pptx", ".ppt", ".xlsx", ".csv", ".ipynb",
              ".py", ".r", ".m", ".tex", ".html", ".json", ".epub", ".srt", ".vtt"}


def load_config() -> dict:
    text = (SITE / "course.js").read_text(encoding="utf-8")
    return json.loads(text.split("COURSE_CONFIG", 1)[1].split("=", 1)[1].strip().rstrip(";"))


CFG = load_config()
SRC = CFG.get("sources") or {}
COURSE = (SITE / SRC.get("dir", "..")).resolve()
SKIP = set(SRC.get("skip", [])) | {".git", "node_modules", "__pycache__", ".ipynb_checkpoints"}
RULES = [(r.get("match", ""), r.get("pages", [])) for r in SRC.get("rules", [])]
ZH = not str(CFG.get("lang", "en")).lower().startswith("en")


def say(en: str, zh: str) -> str:
    return zh if ZH else en


def digest(p: Path) -> str:
    h = hashlib.sha1()
    with p.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def scan() -> dict[str, str]:
    out: dict[str, str] = {}
    for p in COURSE.rglob("*"):
        if not p.is_file() or p.suffix.lower() not in SOURCE_EXT:
            continue
        if SITE == p or SITE in p.parents:
            continue
        rel = p.relative_to(COURSE)
        if any(part in SKIP for part in rel.parts):
            continue
        out[rel.as_posix()] = digest(p)
    return out


def pages_for(rel: str) -> list[str]:
    for pat, pages in RULES:
        if pat and re.search(pat, rel, re.IGNORECASE):
            return pages
    return [say("(no rule matched: decide which module it belongs to)", "（沒有對應規則：請判斷屬於哪個單元）")]


def main() -> None:
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except AttributeError:
        pass
    current = scan()
    if "--accept" in sys.argv or not MANIFEST.exists():
        MANIFEST.write_text(json.dumps(current, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
        print(say(f"Recorded {len(current)} source files as the new baseline.", f"已記錄 {len(current)} 個來源檔案為新基準。"))
        return
    old = json.loads(MANIFEST.read_text(encoding="utf-8"))
    added = sorted(set(current) - set(old))
    changed = sorted(k for k in current if k in old and current[k] != old[k])
    removed = sorted(set(old) - set(current))
    if not (added or changed or removed):
        print(say("No source files changed. The site is up to date.", "來源檔案沒有變動，網站不需要更新。"))
        return
    todo: dict[str, list[str]] = {}
    labels = ((say("added", "新增"), added), (say("changed", "修改"), changed), (say("removed", "刪除"), removed))
    for label, items in labels:
        for rel in items:
            print(f"[{label}] {rel}")
            for page in pages_for(rel):
                todo.setdefault(page, []).append(rel)
    print(say("\nPages to update:", "\n需要更新的頁面："))
    for page, files in todo.items():
        print(f"  {page}: {len(files)}")
    print(say("\nPaste this into Claude Code and ask it to update the study site. Then run --accept.",
              "\n把上面這段貼給 Claude Code，請它依這些變動更新學習網站。更新完後執行 --accept。"))


if __name__ == "__main__":
    main()
