"""Shared helpers: polite cached fetching, paths, logging.

Every page fetched during a run is stored in cache/pages/ with a metadata
record (URL, HTTP status, fetch time). Citations in content are only allowed
to point at URLs that have such a record (see verify.py).
"""
import hashlib
import html
import json
import os
import re
import subprocess
import shutil
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, "cache", "pages")
CONTENT = os.path.join(ROOT, "content")
LOG = os.path.join(ROOT, "logs", "run.md")
UA = "SundayMuseumGuide/1.0 (personal, non-commercial museum guide; polite single-page fetches)"
DELAY = 1.5  # seconds between requests to the same host
_last = {}

os.makedirs(CACHE, exist_ok=True)


def now_iso():
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def today():
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


def _key(url):
    return hashlib.sha1(url.encode()).hexdigest()[:20]


def _polite(url):
    host = urllib.parse.urlparse(url).netloc
    delay = 4.0 if "wikimedia.org" in host else DELAY
    wait = delay - (time.time() - _last.get(host, 0))
    if wait > 0:
        time.sleep(wait)
    _last[host] = time.time()


def fetch(url, data=None, headers=None, max_age_hours=24, binary=False, method=None):
    """Fetch a URL (cached). Returns (status, body). body is str unless binary."""
    key = _key(url + (json.dumps(data, sort_keys=True) if data else ""))
    meta_p = os.path.join(CACHE, key + ".json")
    body_p = os.path.join(CACHE, key + ".body")
    if os.path.exists(meta_p) and os.path.exists(body_p):
        meta = json.load(open(meta_p))
        age = time.time() - meta.get("ts", 0)
        if age < max_age_hours * 3600 and meta["status"] == 200:
            b = open(body_p, "rb").read()
            return meta["status"], b if binary else b.decode("utf-8", "replace")
    _polite(url)
    h = {"User-Agent": UA}
    if headers:
        h.update(headers)
    payload = json.dumps(data).encode() if data is not None else None
    if payload:
        h["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=payload, headers=h, method=method)
    status, b = 0, b""
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=40) as r:
                status, b = r.status, r.read()
            break
        except urllib.error.HTTPError as e:
            status, b = e.code, b""
            if e.code not in (429, 500, 502, 503, 504):
                break
        except Exception as e:  # network error
            status, b = 0, str(e).encode()
        time.sleep(5 * (attempt + 1))
    json.dump({"url": url, "status": status, "fetched_at": now_iso(), "ts": time.time()},
              open(meta_p, "w"))
    open(body_p, "wb").write(b)
    return status, b if binary else b.decode("utf-8", "replace")


def was_fetched(url):
    """True if url was fetched successfully (status 200) and is in the cache."""
    p = os.path.join(CACHE, _key(url) + ".json")
    return os.path.exists(p) and json.load(open(p))["status"] == 200


def cached_text(url):
    p = os.path.join(CACHE, _key(url) + ".body")
    if not os.path.exists(p):
        return ""
    b = open(p, "rb").read()
    if b[:5] == b"%PDF-":  # open-access articles are often PDFs
        txt = p[:-5] + ".txt"
        if not os.path.exists(txt) and shutil.which("pdftotext"):
            subprocess.run(["pdftotext", "-q", "-enc", "UTF-8", p, txt], check=False)
        return re.sub(r"\s+", " ", open(txt, encoding="utf-8", errors="replace").read()).strip() \
            if os.path.exists(txt) else ""
    return html_to_text(b.decode("utf-8", "replace"))


def html_to_text(t):
    t = re.sub(r"<(script|style|noscript)[^>]*>.*?</\1>", " ", t, flags=re.S | re.I)
    t = re.sub(r"<[^>]+>", " ", t)
    t = html.unescape(t)
    return re.sub(r"\s+", " ", t).strip()


def log(section, line):
    """Append a line under a section heading in logs/run.md."""
    os.makedirs(os.path.dirname(LOG), exist_ok=True)
    existing = open(LOG).read() if os.path.exists(LOG) else "# Run log\n"
    head = f"\n## {section}\n"
    entry = f"- {line}\n"
    if entry in existing:
        return
    if head in existing:
        i = existing.index(head) + len(head)
        j = existing.find("\n## ", i)
        j = len(existing) if j == -1 else j
        existing = existing[:j].rstrip("\n") + "\n" + entry + existing[j:]
    else:
        existing = existing.rstrip("\n") + "\n" + head + entry
    open(LOG, "w").write(existing)


def slugify(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def load(p, default=None):
    return json.load(open(p)) if os.path.exists(p) else default


def save(p, obj):
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, "w") as f:
        json.dump(obj, f, indent=2, ensure_ascii=False)
        f.write("\n")
