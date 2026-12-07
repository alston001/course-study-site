"""Find the passages of the course folder that best match a question.

Used by the chat server for AI providers that cannot open files themselves (OpenAI-compatible APIs):
the server sends the top passages along with the question. Standard library only; PDFs are read
when the free `pypdf` package is installed (`pip install pypdf`), otherwise skipped.

Ranking is BM25 over words (and character pairs for Chinese, Japanese and Korean), which needs no
model and no internet. The index is rebuilt when files change.
"""
import json
import math
import os
import re
import sys
import threading
import time
import zipfile
from collections import Counter

TEXT_EXT = {".md", ".markdown", ".txt", ".rst", ".tex", ".csv", ".tsv", ".srt", ".vtt", ".json",
            ".py", ".r", ".m", ".jl", ".java", ".c", ".h", ".cpp", ".js", ".ts", ".sql", ".sh"}
HTML_EXT = {".html", ".htm"}
SKIP_DIRS = {"node_modules", "__pycache__", "vendor", "venv", "_backup"}
SITE_SKIP = {"assets", "tools", "_notes"}  # inside the study site: runtime code and private notes
MAX_FILES = 3000
MAX_FILE_BYTES = 30 * 1024 * 1024
MAX_FILE_CHARS = 400_000
MAX_TOTAL_CHARS = 10_000_000
MAX_ZIP_MEMBER = 8 * 1024 * 1024    # unpacked size of one part of a .docx/.pptx (zip bombs)
MAX_ZIP_TOTAL = 40 * 1024 * 1024
REBUILD_SECONDS = 60               # stop indexing after this long (point sourcesDir at a smaller folder)
CHUNK_CHARS = 1100
# never send what looks like a secret to an online AI, even if it sits in the course folder
SECRET_NAME_RE = re.compile(r"(secret|credential|password|passwd|token|apikey|api_key|private[_-]?key|\.env)", re.I)

WORD_RE = re.compile(r"[0-9a-zÀ-ɏͰ-ϿЀ-ӿ֐-ۿ]+")
CJK_RE = re.compile(r"[぀-ヿ㐀-䶿一-鿿가-힯]+")
TAG_RE = re.compile(r"<[^<>]+>")
STOP = set("a an and are as at be but by can do does for from has have how i if in is it its me my "
           "of on or so than that the their them then there these they this to was what when where "
           "which who why will with you your".split())

try:  # optional, free: PDF text
    from pypdf import PdfReader  # type: ignore
except Exception:  # noqa: BLE001 - any import problem just means "no PDFs"
    PdfReader = None


def tokens(text):
    low = text.lower()
    out = [sys.intern(w) for w in WORD_RE.findall(low) if w not in STOP and len(w) > 1]
    for run in CJK_RE.findall(low):
        out.extend(sys.intern(run[i:i + 2]) for i in range(max(1, len(run) - 1)))
    return out


def _zip_text(path, members, pattern):
    parts = []
    with zipfile.ZipFile(path) as z:
        names = [n for n in z.namelist() if pattern.match(n)]
        names.sort(key=lambda n: [int(x) if x.isdigit() else x for x in re.split(r"(\d+)", n)])
        total = 0
        for n in names[:members]:
            size = z.getinfo(n).file_size
            total += size
            if size > MAX_ZIP_MEMBER or total > MAX_ZIP_TOTAL:
                break  # declared sizes can lie, so the read below is capped as well
            with z.open(n) as fh:
                data = fh.read(MAX_ZIP_MEMBER + 1)
            if len(data) > MAX_ZIP_MEMBER:
                break
            xml = data.decode("utf-8", errors="replace")
            xml = re.sub(r"</(w:p|a:p)>", "\n", xml)
            parts.append(TAG_RE.sub("", xml))
    return "\n\n".join(parts)


def extract(path):
    """Plain text of one file, or '' if it is not a kind we can read."""
    ext = os.path.splitext(path)[1].lower()
    try:
        if os.path.getsize(path) > MAX_FILE_BYTES:
            return ""
        if ext in TEXT_EXT:
            with open(path, encoding="utf-8", errors="replace") as fh:
                return fh.read(MAX_FILE_CHARS)
        if ext in HTML_EXT:
            with open(path, encoding="utf-8", errors="replace") as fh:
                html = fh.read(MAX_FILE_CHARS * 2)
            html = re.sub(r"<script\b[\s\S]*?</script>|<style\b[\s\S]*?</style>", " ", html, flags=re.I)
            return re.sub(r"[ \t]+", " ", TAG_RE.sub(" ", html))
        if ext == ".ipynb":
            with open(path, encoding="utf-8", errors="replace") as fh:
                nb = json.load(fh)
            return "\n\n".join("".join(c.get("source", "")) for c in nb.get("cells", []))
        if ext == ".docx":
            return _zip_text(path, 1, re.compile(r"word/document\.xml$"))
        if ext == ".pptx":
            return _zip_text(path, 500, re.compile(r"ppt/slides/slide\d+\.xml$"))
        if ext == ".pdf" and PdfReader is not None:
            reader = PdfReader(path)
            pages = []
            for i, page in enumerate(reader.pages):
                pages.append(f"[page {i + 1}]\n" + (page.extract_text() or ""))
                if sum(len(p) for p in pages) > MAX_FILE_CHARS:
                    break
            return "\n\n".join(pages)
    except Exception:  # noqa: BLE001 - a broken file must never stop the chat
        return ""
    return ""


def chunks(text):
    """Split on blank lines into pieces of about CHUNK_CHARS."""
    buf, size = [], 0
    for para in re.split(r"\n\s*\n", text):
        para = para.strip()
        if not para:
            continue
        while len(para) > CHUNK_CHARS * 2:  # one huge paragraph (slides, minified text)
            yield para[:CHUNK_CHARS]
            para = para[CHUNK_CHARS:]
        if size + len(para) > CHUNK_CHARS and buf:
            yield "\n\n".join(buf)
            buf, size = [], 0
        buf.append(para)
        size += len(para)
    if buf:
        yield "\n\n".join(buf)


class CourseIndex:
    def __init__(self, root, site_dir=None):
        self.root = os.path.realpath(root)
        self.site_dir = os.path.realpath(site_dir) if site_dir else None
        self.lock = threading.Lock()
        self.sig = None
        self.checked = 0.0
        self.docs = []  # (relpath, chunk text, Counter of tokens, length)
        self.df = Counter()
        self.avg = 1.0

    def inside(self, path):
        rp = os.path.realpath(path)
        try:
            if os.path.commonpath([rp, self.root]) != self.root:
                return False
            if self.site_dir and os.path.commonpath([rp, self.site_dir]) == self.site_dir:
                first = os.path.relpath(rp, self.site_dir).split(os.sep)[0]
                return first not in SITE_SKIP
        except ValueError:  # different drives on Windows
            return False
        return True

    def files(self):
        out = []
        for d, subdirs, names in os.walk(self.root):
            in_site = self.site_dir is not None and os.path.realpath(d) == self.site_dir
            subdirs[:] = sorted(s for s in subdirs if not s.startswith(".") and s not in SKIP_DIRS
                                and not (in_site and s in SITE_SKIP))
            for n in sorted(names):
                if n.startswith(".") or SECRET_NAME_RE.search(n):
                    continue
                p = os.path.join(d, n)
                if os.path.islink(p) or not self.inside(p):
                    continue  # a link could point outside the course folder or into private notes
                ext = os.path.splitext(n)[1].lower()
                if ext in TEXT_EXT or ext in HTML_EXT or ext in {".ipynb", ".docx", ".pptx", ".pdf"}:
                    out.append(p)
                    if len(out) >= MAX_FILES:
                        return out
        return out

    def signature(self, files):
        h = []
        for p in files:
            try:
                st = os.stat(p)
                h.append((p, st.st_mtime_ns, st.st_size))
            except OSError:
                pass
        return hash(tuple(h))

    def refresh(self):
        with self.lock:
            if time.time() - self.checked < 20 and self.sig is not None:
                return
            files = self.files()
            sig = self.signature(files)
            self.checked = time.time()
            if sig == self.sig:
                return
            docs, df, total = [], Counter(), 0
            stop_at = time.monotonic() + REBUILD_SECONDS
            for p in files:
                if time.monotonic() > stop_at:
                    break  # a huge folder: keep what was indexed rather than stall every question
                text = extract(p)
                if not text.strip():
                    continue
                total += len(text)
                if total > MAX_TOTAL_CHARS:
                    break
                rel = os.path.relpath(p, self.root).replace(os.sep, "/")
                for i, ch in enumerate(chunks(text)):
                    tf = Counter(tokens(ch))
                    if not tf:
                        continue
                    docs.append((rel, i + 1, ch, tf, sum(tf.values())))
                    df.update(tf.keys())
            self.docs, self.df, self.sig = docs, df, sig
            self.avg = (sum(d[4] for d in docs) / len(docs)) if docs else 1.0

    def search(self, query, k=6, max_chars=9000):
        """Top passages as [(relpath, part, text)], best first."""
        self.refresh()
        q = Counter(tokens(query))
        if not q or not self.docs:
            return []
        n = len(self.docs)
        scored = []
        for idx, (_, _, _, tf, length) in enumerate(self.docs):
            s = 0.0
            for term, qn in q.items():
                f = tf.get(term)
                if not f:
                    continue
                idf = math.log(1 + (n - self.df[term] + 0.5) / (self.df[term] + 0.5))
                s += qn * idf * f * 2.2 / (f + 1.2 * (0.25 + 0.75 * length / self.avg))
            if s > 0:
                scored.append((s, idx))
        scored.sort(reverse=True)
        out, used = [], 0
        for _, idx in scored[:k * 3]:
            rel, part, text, _, _ = self.docs[idx]
            if used + len(text) > max_chars and out:
                break
            out.append((rel, part, text))
            used += len(text)
            if len(out) >= k:
                break
        return out
