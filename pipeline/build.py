"""Assemble the static site in site/ from app/ + content/.

Usage: python3 pipeline/build.py
"""
import hashlib
import json
import os
import shutil
import sys

sys.path.insert(0, os.path.dirname(__file__))
from common import CONTENT, ROOT, load, today  # noqa: E402

SITE = os.path.join(ROOT, "site")


def brief(o):
    return {"title": o["title"], "maker": None if (o.get("artist") or "").lower() in ("unknown", "anonymous", "none", "")
            else o["artist"], "date": o.get("date"), "accession": o.get("accession_number"), "url": o["collection_url"]}


def build():
    if os.path.exists(SITE):
        shutil.rmtree(SITE)
    shutil.copytree(os.path.join(ROOT, "app"), SITE)
    os.makedirs(os.path.join(SITE, "data", "artworks"))
    galleries = []
    gdir = os.path.join(CONTENT, "galleries")
    for n in sorted(os.listdir(gdir), key=lambda x: int(x) if x.isdigit() else 999):
        cfg = load(os.path.join(gdir, n, "gallery.json"))
        if not cfg or not cfg.get("published"):
            continue
        objs = load(os.path.join(gdir, n, "objects.json"))["objects"]
        arts = []
        for slug in cfg["order"]:
            a = load(os.path.join(gdir, n, "verified", slug + ".json"))
            if not a or not a.get("audio"):
                print(f"skip {slug}: not verified/voiced")
                continue
            shutil.copy(os.path.join(gdir, n, "verified", slug + ".json"),
                        os.path.join(SITE, "data", "artworks", slug + ".json"))
            for i in a["images"]:
                for p in (i["src"], i["thumb"]):
                    os.makedirs(os.path.dirname(os.path.join(SITE, p)), exist_ok=True)
                    shutil.copy(os.path.join(ROOT, "content", p), os.path.join(SITE, p))
            files = [t["src"] for t in a.get("tracks", [])] or [a["audio"]["src"]]
            if a.get("listening"):
                files.append(a["listening"]["src"])
            for f in files:
                os.makedirs(os.path.dirname(os.path.join(SITE, f)), exist_ok=True)
                shutil.copy(os.path.join(ROOT, "content", f), os.path.join(SITE, f))
            arts.append({"slug": slug, "title": a["title"], "maker": a["lacma"]["artist"], "date": a["lacma"]["date"],
                         "thumb": a["images"][0]["thumb"] if a["images"] else None, "confidence": a["confidence"],
                         "lacma_id": a["lacma"]["lacma_id"], "dont_miss": (cfg.get("dont_miss") or {}).get(slug)})
        guided = {a["lacma_id"] for a in arts}
        nearby = []
        for m in cfg.get("nearby", []):
            o = load(os.path.join(gdir, str(m["number"]), "objects.json"))
            if o:
                nearby.append({"number": str(m["number"]), "name": o["name"], "objects": [brief(x) for x in o["objects"]]})
        op = load(os.path.join(gdir, n, "opening.json"), {}) or {}
        for t in op.get("tracks", []):
            os.makedirs(os.path.dirname(os.path.join(SITE, t["src"])), exist_ok=True)
            shutil.copy(os.path.join(ROOT, "content", t["src"]), os.path.join(SITE, t["src"]))
        opening = {"period_text": op.get("period_text"), "tracks": op.get("tracks", [])} \
            if (op.get("period_text") or op.get("tracks")) else None
        galleries.append({"number": n, "name": cfg.get("display_name") or cfg["name"], "building": cfg.get("building", ""), "intro": cfg.get("intro"), "opening": opening,
                          "artworks": arts, "also": [brief(o) for o in objs if o["lacma_id"] not in guided],
                          "nearby": nearby})
    idx = {"generated": today(), "galleries": galleries}
    json.dump(idx, open(os.path.join(SITE, "data", "index.json"), "w"), ensure_ascii=False)
    shell = ["./", "index.html", "app.js", "styles.css", "manifest.webmanifest", "data/index.json",
             "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png"]
    shell += [f"data/artworks/{a['slug']}.json" for g in galleries for a in g["artworks"]]
    shell += [a["thumb"] for g in galleries for a in g["artworks"] if a["thumb"]]
    h = hashlib.sha1()
    for root, _, files in os.walk(SITE):
        for f in sorted(files):
            h.update(open(os.path.join(root, f), "rb").read())
    sw = open(os.path.join(SITE, "sw.js")).read()
    sw = sw.replace("__VERSION__", h.hexdigest()[:10]).replace("__PRECACHE__", json.dumps(shell))
    open(os.path.join(SITE, "sw.js"), "w").write(sw)
    open(os.path.join(SITE, ".nojekyll"), "w").write("")
    print(f"site/ built: {sum(len(g['artworks']) for g in galleries)} guided artworks in {len(galleries)} galleries")


if __name__ == "__main__":
    build()
