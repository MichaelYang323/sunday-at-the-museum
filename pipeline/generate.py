"""One-command pipeline driver.

  python3 pipeline/generate.py <number> "<gallery name>" [--nearby 16,18] [--stage STAGE]

Stages, in order (each is re-runnable and idempotent):
  data     fetch LACMA on-view objects for the gallery (and nearby galleries)
  journal  print journal/journal.md, generated-log.md and app-history.json: the writer MUST read
           this before drafting (editorial principles, voice, earlier visits, theorists already used, for continuity)
  drafts   list which artworks still need an authored draft (the research &
           writing step, done by Claude Code following CLAUDE.md)
  verify   resolve/verify images, videos, citations; fact-check narration
  voice    generate MP3 narration locally (Piper, or macOS `say`)
  build    assemble site/
  log      append "Generated: <gallery>" to journal/generated-log.md (works, themes, theorists)
  deploy   push site/ to the gh-pages branch (scripts/deploy.sh)

With no --stage it runs data -> journal -> drafts -> verify -> voice -> build -> log -> deploy,
stopping after `drafts` if drafts are missing (so Claude can write them, then
re-run). Problems are logged to logs/run.md; the pipeline does not stop for them.
"""
import argparse
import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(__file__))
from common import CONTENT, ROOT, load, log, save  # noqa: E402
import lacma  # noqa: E402

FALLBACK = []  # nearby galleries only when given (--nearby-names); Gallery 15 used 16 and 18


def stage_data(n, name, nearby):
    out = lacma.run(n, name)
    for m, mname in nearby:
        lacma.run(m, mname)
    gp = os.path.join(CONTENT, "galleries", n, "gallery.json")
    cfg = load(gp, {"number": n, "name": name, "building": "David Geffen Galleries", "published": False,
                    "intro": "", "order": [], "nearby": []})
    cfg["nearby"] = [{"number": m} for m, _ in nearby]
    save(gp, cfg)
    if len(out["objects"]) < 8:
        log("Gallery coverage", f"Gallery {n}: only {len(out['objects'])} objects confirmed on view; "
            f"supplementing with nearby galleries {', '.join(m for m, _ in nearby)}")
    return out


def stage_drafts(n):
    adir = os.path.join(CONTENT, "galleries", n, "artworks")
    have = {f[:-5] for f in os.listdir(adir)} if os.path.isdir(adir) else set()
    cfg = load(os.path.join(CONTENT, "galleries", n, "gallery.json"))
    missing = [s for s in cfg.get("order", []) if s not in have]
    if not cfg.get("order"):
        print("No artworks selected yet: Claude selects highlights and writes drafts (see CLAUDE.md).")
        return False
    if missing:
        print("Missing drafts:", ", ".join(missing))
        return False
    print(f"{len(have)} drafts present")
    return True


def stage_log(n, name):
    """Append a Generated entry built from the verified artworks' theorists and themes."""
    import json
    import tempfile
    cfg = load(os.path.join(CONTENT, "galleries", n, "gallery.json"))
    works, themes, theorists, lenses = [], [], [], {}
    for slug in cfg.get("order", []):
        v = load(os.path.join(CONTENT, "galleries", n, "verified", slug + ".json"))
        if not v:
            continue
        works.append(v["title"])
        themes += [t for t in v.get("themes", []) if t not in themes]
        theorists += [t for t in v.get("theorists", []) if t not in theorists]
        if v.get("lenses"):
            lenses[v["title"]] = v["lenses"]
    e = {"gallery": n, "name": name, "works": works, "themes": themes, "theorists": theorists, "lenses": lenses}
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False) as f:
        json.dump(e, f)
    run([sys.executable, "pipeline/journal.py", "log-generated", f.name])
    os.remove(f.name)


def run(cmd):
    print("$", " ".join(cmd))
    return subprocess.run(cmd, cwd=ROOT).returncode == 0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("number")
    ap.add_argument("name")
    ap.add_argument("--nearby", default=None, help="comma-separated gallery numbers (names fetched from LACMA)")
    ap.add_argument("--nearby-names", default=None, help="'16=Textiles of the Andes;18=...'")
    ap.add_argument("--stage", default=None)
    a = ap.parse_args()
    nearby = FALLBACK
    if a.nearby_names:
        nearby = [tuple(x.split("=", 1)) for x in a.nearby_names.split(";")]
    stages = [a.stage] if a.stage else ["data", "journal", "drafts", "verify", "voice", "build", "log", "deploy"]
    py = sys.executable
    for s in stages:
        print(f"\n=== {s} ===")
        if s == "data":
            stage_data(a.number, a.name, nearby)
        elif s == "journal":
            run([py, "pipeline/journal.py", "context"])
        elif s == "log":
            stage_log(a.number, a.name)
        elif s == "drafts":
            if not stage_drafts(a.number) and not a.stage:
                print("Stopping: write drafts, then re-run with --stage verify (or the full command).")
                return
        elif s == "verify":
            run([py, "pipeline/verify.py", a.number])
        elif s == "voice":
            run([py, "pipeline/voice.py", a.number])
        elif s == "build":
            cfg = load(os.path.join(CONTENT, "galleries", a.number, "gallery.json"))
            cfg["published"] = True
            save(os.path.join(CONTENT, "galleries", a.number, "gallery.json"), cfg)
            run([py, "pipeline/build.py"])
        elif s == "deploy":
            if not run(["bash", "scripts/deploy.sh"]):
                log("Deployment", "scripts/deploy.sh failed; see console output")


if __name__ == "__main__":
    main()
