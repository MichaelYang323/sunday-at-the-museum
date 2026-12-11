"""Fetch research pages politely into the run cache, and show their text.

Usage:
  python3 pipeline/sources.py fetch URL [URL ...]      # fetch + cache, print status & title
  python3 pipeline/sources.py text URL [--grep WORD]   # print cached text (optionally only around WORD)
  python3 pipeline/sources.py commons "search terms"   # list Commons files with license
  python3 pipeline/sources.py archive "search terms"   # list Internet Archive audio with an open license
                                                       # (Musopen uploads included: add "musopen")
  python3 pipeline/sources.py youtube VIDEO_ID         # check a YouTube video exists (oEmbed)
  python3 pipeline/sources.py scholar "search terms"   # open-access scholarship via OpenAlex
                                                       # (includes Unpaywall's legal free copies)

Only pages fetched with this tool (status 200) may be cited in content; verify.py
enforces that.
"""
import json
import os
import re
import sys
import urllib.parse

sys.path.insert(0, os.path.dirname(__file__))
from common import cached_text, fetch, html_to_text  # noqa: E402

COMMONS_API = "https://commons.wikimedia.org/w/api.php"
OK_LICENSES = re.compile(r"^(public domain|pd|cc0|cc by(-sa)? [0-9.]+|cc-by(-sa)?-[0-9.]+|cc by(-sa)?$)", re.I)


def title_of(body):
    m = re.search(r"<title[^>]*>(.*?)</title>", body, re.S | re.I)
    return html_to_text(m.group(1)) if m else ""


def do_fetch(urls):
    for u in urls:
        st, body = fetch(u, max_age_hours=72)
        print(st, u, "|", title_of(body)[:90], "|", len(html_to_text(body)), "chars")


def do_text(url, grep=None, width=700):
    t = cached_text(url)
    if not grep:
        print(t)
        return
    for m in re.finditer(re.escape(grep), t, re.I):
        print("…" + t[max(0, m.start() - width // 2): m.end() + width // 2] + "…\n")


def commons_info(titles):
    """Return {File:title: info} with URL, thumb, license, artist, description page."""
    q = {"action": "query", "format": "json", "prop": "imageinfo", "iiprop": "url|extmetadata|mime|size",
         "iiurlwidth": "1280", "titles": "|".join(titles)}
    url = COMMONS_API + "?" + urllib.parse.urlencode(q)
    st, body = fetch(url, max_age_hours=72)
    out = {}
    if st != 200:
        return out
    for p in json.loads(body)["query"]["pages"].values():
        if "imageinfo" not in p:
            continue
        ii = p["imageinfo"][0]
        md = ii.get("extmetadata", {})
        g = lambda k: html_to_text(md.get(k, {}).get("value", ""))  # noqa: E731
        out[p["title"]] = {
            "file_page": ii.get("descriptionurl"),
            "url": standard_thumb(ii),
            "original": ii.get("url"),
            "mime": ii.get("mime"),
            "license": g("LicenseShortName"),
            "license_url": g("LicenseUrl"),
            "artist": g("Artist"),
            "credit": g("Credit"),
            "description": g("ImageDescription")[:300],
            "date": g("DateTimeOriginal"),
        }
    return out


STEPS = [1280, 960, 500, 330, 250]  # Wikimedia's standard thumbnail widths (https://w.wiki/GHai)


def standard_thumb(ii):
    """A thumbnail URL at a standard width, never the original (originals are rate-limited)."""
    w = next((s for s in STEPS if s < (ii.get("width") or 0)), None)
    orig = ii.get("url", "").split("?")[0]
    if not w or "/commons/" not in orig:
        return ii.get("thumburl") or ii.get("url")
    head, name = orig.rsplit("/", 1)
    head = head.replace("/wikipedia/commons/", "/wikipedia/commons/thumb/")
    ext = ".png" if name.lower().endswith((".png", ".svg", ".tif", ".tiff")) else ""
    if name.lower().endswith((".tif", ".tiff")):
        ext = ".jpg"
    return f"{head}/{name}/{w}px-{name}{ext if name.lower().endswith(('.svg', '.tif', '.tiff')) else ''}"


def license_ok(lic):
    return bool(lic) and bool(OK_LICENSES.match(lic.strip()))


def do_commons(terms):
    q = {"action": "query", "format": "json", "list": "search", "srnamespace": "6", "srlimit": "15",
         "srsearch": terms}
    st, body = fetch(COMMONS_API + "?" + urllib.parse.urlencode(q), max_age_hours=72)
    hits = [h["title"] for h in json.loads(body)["query"]["search"]]
    info = commons_info(hits) if hits else {}
    for t in hits:
        i = info.get(t, {})
        print(("OK " if license_ok(i.get("license")) else "?? ") + t, "|", i.get("license"), "|",
              i.get("artist", "")[:50], "|", i.get("description", "")[:120])


def do_scholar(terms, n=12):
    """Open-access works only (OpenAlex merges Unpaywall data), most relevant first. No key needed."""
    q = urllib.parse.urlencode({"search": terms, "filter": "is_oa:true", "per-page": n,
                                "select": "display_name,publication_year,authorships,best_oa_location,doi,cited_by_count"})
    st, body = fetch("https://api.openalex.org/works?" + q, max_age_hours=168)
    if st != 200:
        print("OpenAlex error", st)
        return
    for w in json.loads(body).get("results", []):
        loc = w.get("best_oa_location") or {}
        url = loc.get("pdf_url") or loc.get("landing_page_url") or w.get("doi") or ""
        who = ", ".join(a["author"]["display_name"] for a in w.get("authorships", [])[:3])
        src = ((loc.get("source") or {}).get("display_name") or "")[:50]
        print(f"{w.get('publication_year')} | {w['display_name'][:100]} | {who} | {src} | "
              f"cited {w.get('cited_by_count', 0)} | {loc.get('license') or 'license ?'}\n    {url}")


def youtube_ok(vid):
    u = "https://www.youtube.com/oembed?format=json&url=" + urllib.parse.quote(
        f"https://www.youtube.com/watch?v={vid}")
    st, body = fetch(u, max_age_hours=72)
    return (json.loads(body) if st == 200 else None)


def do_archive(terms):
    """Internet Archive audio items whose licenseurl is CC0, public domain mark, CC BY or CC BY-SA."""
    q = {"q": f"({terms}) AND mediatype:audio AND licenseurl:*creativecommons.org*",
         "fl[]": ["identifier", "title", "creator", "date", "licenseurl"], "rows": "20", "output": "json"}
    st, body = fetch("https://archive.org/advancedsearch.php?" + urllib.parse.urlencode(q, doseq=True),
                     max_age_hours=72)
    if st != 200:
        print("archive.org search failed: HTTP", st)
        return
    open_lic = re.compile(r"publicdomain|licenses/by(-sa)?/", re.I)
    for d in json.loads(body)["response"]["docs"]:
        lic = d.get("licenseurl", "")
        print(("OK " if open_lic.search(lic) and not re.search(r"-n[cd]", lic) else "?? ") + d["identifier"],
              "|", lic, "|", str(d.get("creator", ""))[:50], "|", str(d.get("title", ""))[:100])
    print("Then list an item's files: https://archive.org/metadata/<identifier> (fetch it first).")


if __name__ == "__main__":
    cmd = sys.argv[1]
    if cmd == "fetch":
        do_fetch(sys.argv[2:])
    elif cmd == "text":
        g = sys.argv[sys.argv.index("--grep") + 1] if "--grep" in sys.argv else None
        do_text(sys.argv[2], g)
    elif cmd == "commons":
        do_commons(" ".join(sys.argv[2:]))
    elif cmd == "archive":
        do_archive(" ".join(sys.argv[2:]))
    elif cmd == "scholar":
        do_scholar(" ".join(sys.argv[2:]))
    elif cmd == "youtube":
        print(youtube_ok(sys.argv[2]))
