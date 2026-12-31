"""LACMA collection data: find objects on view in a gallery, fetch each object page.

Usage:
  python3 pipeline/lacma.py <gallery-number> "<gallery name>"

Writes content/galleries/<number>/objects.json with every object LACMA's
collection site currently lists as on view in that gallery (including its
sub-sections), each with the verified-on date. Uses the same JSON search
endpoint as the collections.lacma.org search page, one request per page of
results, plus one request per object page. No crawling beyond that.
"""
import html
import json
import os
import re
import sys

sys.path.insert(0, os.path.dirname(__file__))
from common import CONTENT, fetch, log, save, today  # noqa: E402

SEARCH = "https://collections.lacma.org/api/search"
OBJ = "https://collections.lacma.org/object/{}"


def search(gallery=None, query="", public_domain=False, page=1):
    body = {"query": query, "classification": [], "department": [], "artist": [], "placeMade": [],
            "creditLine": [], "culture": [], "period": [], "style": [], "building": [],
            "gallery": [gallery] if gallery else [], "dateStart": "", "dateEnd": "",
            "showNoDate": False, "exactMatch": False, "onView": True, "hasImage": False,
            "publicDomain": public_domain, "sort": "RELEVANCE", "page": page, "perPage": 100}
    st, txt = fetch(SEARCH + f"#gal={gallery}&pd={public_domain}&p={page}", data=body, max_age_hours=6)
    if st != 200:
        raise RuntimeError(f"LACMA search failed ({st}) for {gallery}")
    return json.loads(txt)


def search_all(gallery, public_domain=False):
    out, page = [], 1
    while True:
        d = search(gallery, public_domain=public_domain, page=page)
        out += d["results"]
        if len(out) >= d["total"] or not d["results"]:
            return out
        page += 1


def _dd(page, label):
    m = re.search(r'<dt class="font-lacma">' + re.escape(label) + r'</dt><dd[^>]*>(.*?)</dd>', page, re.S)
    if not m:
        return None
    return m.group(1)


def _maker(page):
    """The first maker row. Design objects say "Designed by" or "Architect" instead of "Artist or Maker"."""
    m = re.search(r'<dt class="font-lacma">([^<]*)</dt>', page)
    if not m or m.group(1) in ("Title", "Designed for"):
        return None
    return _dd(page, m.group(1))


def _clean(frag):
    if frag is None:
        return None
    frag = re.sub(r"<br\s*/?>", " | ", frag)
    frag = re.sub(r"</p>\s*<p>", "\n\n", frag)
    frag = re.sub(r"<[^>]+>", "", frag)
    return html.unescape(frag).strip()


def parse_object(oid):
    url = OBJ.format(oid)
    st, page = fetch(url, max_age_hours=6)
    if st != 200:
        return None
    body = re.sub(r"<script.*?</script>", "", page, flags=re.S)
    # "Collections" is the breadcrumb link back to the search page (it can carry a ?gallery= filter), not a location
    galleries = [html.unescape(g) for g in re.findall(r'href="/search\?gallery=[^"]*">([^<]+)</a>', body)
                 if g.strip() != "Collections"]
    building = re.findall(r'href="/search\?building=[^"]*">([^<]+)</a>', body)
    building = [b for b in building if b.strip() != "Collections"]
    bib = _clean(_dd(body, "Selected Bibliography"))
    rec = {
        "lacma_id": oid,
        "collection_url": url,
        "artist": (_clean(_maker(body)) or "").split(" | ")[0] or None,
        "artist_bio": ((_clean(_maker(body)) or "").split(" | ") + [None])[1],
        "title": _clean(_dd(body, "Title")),
        "place_made": _clean(_dd(body, "Place Made")),
        "date": _clean(_dd(body, "Date Made")),
        "medium": _clean(_dd(body, "Medium")),
        "dimensions": _clean(_dd(body, "Dimensions")),
        "credit_line": _clean(_dd(body, "Credit Line")),
        "accession_number": _clean(_dd(body, "Accession Number")),
        "classification": _clean(_dd(body, "Classification")),
        "department": _clean(_dd(body, "Collecting Area")),
        "curatorial_notes": _clean(_dd(body, "Curatorial Notes")),
        "provenance": _clean(_dd(body, "Provenance")),
        "bibliography": bib,
        "on_view_building": building[0] if building else None,
        "on_view_gallery": galleries[0] if galleries else None,
        "location_verified": today() if galleries else None,
    }
    if rec["medium"] and re.fullmatch(r"M\.\d{4}(\.\d+)*", rec["medium"]):
        log("LACMA data problems", f"{rec['title']} ({oid}): 'Medium' field on LACMA's page reads "
            f"'{rec['medium']}' (an accession-like code), so medium is left blank")
        rec["medium"] = None
    return rec


def run(number, name):
    results = search_all(name)
    pd_ids = {r["id"] for r in search_all(name, public_domain=True)}
    objs = []
    for r in results:
        o = r["data"]["object"]
        rec = parse_object(r["id"])
        if not rec:
            log("Dropped objects", f"Gallery {number}: LACMA object {r['id']} page could not be fetched")
            continue
        if not rec["on_view_gallery"] or not rec["on_view_gallery"].startswith(name):
            log("Dropped objects", f"Gallery {number}: {rec['title']} ({r['id']}) object page does not list "
                f"'{name}' as its location (lists: {rec['on_view_gallery']})")
            continue
        imgs = o.get("images") or []
        img = imgs[0]["renditions"] if imgs else {}
        rec["image"] = {
            "url": img.get("desktop"),
            "thumbnail": img.get("thumbnail"),
            "public_domain": r["id"] in pd_ids,
            "rights": ("Public domain; image from LACMA's open-access collection"
                       if r["id"] in pd_ids else "Not marked public domain by LACMA; not used"),
            "caption": _clean(imgs[0].get("webCaption")) if imgs else None,
        } if img else None
        objs.append(rec)
        print(f"  {rec['accession_number'] or '':<18} {(rec['title'] or '')[:60]}")
    out = {"number": str(number), "name": name, "building": "David Geffen Galleries",
           "fetched": today(), "objects": objs}
    save(os.path.join(CONTENT, "galleries", str(number), "objects.json"), out)
    print(f"Gallery {number}: {len(objs)} objects confirmed on view ({len(pd_ids)} public-domain images)")
    return out


if __name__ == "__main__":
    run(sys.argv[1], sys.argv[2])
