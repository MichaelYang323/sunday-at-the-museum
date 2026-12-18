"""Merge authored v2 module files (prelude, period_text, reflection, listening, image short/why, video why)
into the artwork drafts. Usage: python3 pipeline/merge_modules.py <gallery> FILE.json [FILE.json ...]
Re-runnable: existing narration is never touched."""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from common import CONTENT, load, save  # noqa: E402

g = sys.argv[1]
for f in sys.argv[2:]:
    for slug, m in json.load(open(f)).items():
        p = os.path.join(CONTENT, "galleries", g, "artworks", slug + ".json")
        d = load(p)
        for u in m.get("sources_add", []):
            if u not in d["sources"]:
                d["sources"].append(u)
        for k in ("prelude", "period_text", "reflection", "listening", "theorists", "themes", "lenses", "journal_links"):
            if k in m:
                d[k] = m[k]
        d["hedged"] = sorted(set(d.get("hedged", []) + m.get("hedged", [])))
        for im in d["images"]:
            if im["id"] in m.get("images", {}):
                im["short"], im["why"] = m["images"][im["id"]]
        for v in d.get("videos", []):
            if v["url"] in m.get("videos", {}):
                v["why"] = m["videos"][v["url"]]
        save(p, d)
        print("merged", slug)
