"""Split one authored file into per-artwork drafts and set the gallery's order, intro and Don't-miss flags.

Usage: python3 pipeline/write_drafts.py <gallery> FILE.json

FILE.json: {"gallery": {"display_name"?, "intro"?, "dont_miss"?: {slug: why}, "period_text"?: {...}},
            "artworks": {slug: draft}}   (draft fields as in docs/schema.md)
Order follows the file. Existing drafts for the same slugs are replaced.
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from common import CONTENT, load, save  # noqa: E402

g, f = sys.argv[1], sys.argv[2]
data = json.load(open(f))
gdir = os.path.join(CONTENT, "galleries", g)
cfg = load(os.path.join(gdir, "gallery.json"))
meta = data.get("gallery", {})
if meta.get("display_name"):
    cfg["display_name"] = meta["display_name"]
if meta.get("intro"):
    cfg["intro"] = meta["intro"]
if meta.get("period_text"):
    cfg["period_text"] = meta["period_text"]
if "dont_miss" in meta:
    cfg["dont_miss"] = meta["dont_miss"]
cfg["order"] = list(data["artworks"])
cfg["published"] = True
os.makedirs(os.path.join(gdir, "artworks"), exist_ok=True)
for slug, d in data["artworks"].items():
    d["slug"] = slug
    save(os.path.join(gdir, "artworks", slug + ".json"), d)
save(os.path.join(gdir, "gallery.json"), cfg)
print(f"Gallery {g}: {len(cfg['order'])} drafts written; Don't miss: {list((cfg.get('dont_miss') or {}))}")
