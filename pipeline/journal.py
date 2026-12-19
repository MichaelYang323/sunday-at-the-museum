"""The museum journal: long-term memory for the content pipeline.

The journal lives in a separate PRIVATE GitHub repo (default: <owner>/sunday-journal, the owner taken
from this repo's origin; override with SUNDAY_JOURNAL_REPO). It is cloned into journal/, which this
public repo ignores entirely, so journal content can never be committed here or deployed.

Files (all in journal/, i.e. at the root of the private repo):
  journal.md          the user's cumulative museum journal + docent specification (theirs; never rewritten)
  generated-log.md    one entry per generated gallery: works, themes, theorists (continuity across galleries)
  app-history.json    merged exports from the app's "Export my history" button
  app-sync/latest.json  written by the relay (relay/README.md): the app's notes, visits, bookmarks and Ask chats,
                      synced automatically from the phone; nothing ever synced is dropped

Commands
  python3 pipeline/journal.py context                 print everything the writer must read before drafting
  python3 pipeline/journal.py save FILE               save a full journal file as journal.md (first time / replace),
                                                       applying the standing section-8 iPhone edit
  python3 pipeline/journal.py update FILE             "Update journal": append pasted visit notes, never rewriting history
  python3 pipeline/journal.py import-history FILE     "Import history": merge exported app JSON, append notable notes
  python3 pipeline/journal.py log-generated FILE.json append a "Generated: <gallery>" entry
  python3 pipeline/journal.py theorists               list theorists already used (from generated-log.md)
  python3 pipeline/journal.py pull                    clone the private journal repo into journal/, or pull it
  python3 pipeline/journal.py push [MESSAGE]          commit and push journal/ changes to the private repo
  python3 pipeline/journal.py status                  show where the journal comes from and whether it is synced

save, update, import-history and log-generated pull first and push afterwards (best effort: if the
private repo is unreachable they still write locally and log the problem). context pulls first.
"""
import json
import os
import re
import shutil
import subprocess
import sys
from datetime import datetime, timezone

sys.path.insert(0, os.path.dirname(__file__))
from common import ROOT, log  # noqa: E402

JDIR = os.path.join(ROOT, "journal")
JOURNAL = os.path.join(JDIR, "journal.md")
GENLOG = os.path.join(JDIR, "generated-log.md")
HISTORY = os.path.join(JDIR, "app-history.json")
APPSYNC = os.path.join(JDIR, "app-sync", "latest.json")
PLACEHOLDER_MARK = "<!-- PLACEHOLDER: journal not yet provided -->"
IPHONE_LINE = "Works on iPhone X, iOS 16."
PRIVATE_IGNORE = ".backups/\ninbox/\n"


# ---------- the private journal repo ----------

def _git(*args, cwd=JDIR, check=False):
    return subprocess.run(["git", *args], cwd=cwd, capture_output=True, text=True, check=check)


def repo_url():
    if os.environ.get("SUNDAY_JOURNAL_REPO"):
        return os.environ["SUNDAY_JOURNAL_REPO"]
    origin = _git("remote", "get-url", "origin", cwd=ROOT).stdout.strip()
    m = re.search(r"^(.*[/:])[^/:]+?(\.git)?/?$", origin)
    return (m.group(1) + "sunday-journal") if m else ""


def is_repo():
    return os.path.isdir(os.path.join(JDIR, ".git"))


def cmd_pull(quiet=False):
    """Clone the private repo into journal/ (moving any loose local files into it), or pull it."""
    url = repo_url()
    if is_repo():
        if not _git("ls-remote", "--heads", "origin").stdout.strip():
            return  # private repo is still empty: nothing to pull
        r = _git("pull", "--ff-only", "--quiet")
        if r.returncode:
            log("Journal", f"could not pull the private journal repo: {r.stderr.strip()[:200]}")
            print("journal pull FAILED (using the local copy):", r.stderr.strip()[:200])
        elif not quiet:
            print("journal/ is up to date with the private repo")
        return
    if not url:
        log("Journal", "no private journal repo configured (set SUNDAY_JOURNAL_REPO)")
        return
    tmp = JDIR + ".clone-tmp"
    shutil.rmtree(tmp, ignore_errors=True)
    r = subprocess.run(["git", "clone", "--quiet", url, tmp], capture_output=True, text=True)
    if r.returncode:
        log("Journal", f"could not clone the private journal repo {url}: {r.stderr.strip()[:200]}")
        print("journal clone FAILED (using any local copy):", r.stderr.strip()[:200])
        return
    # keep loose files written before the split (e.g. generated-log.md) unless the repo already has them
    if os.path.isdir(JDIR):
        for name in os.listdir(JDIR):
            src, dst = os.path.join(JDIR, name), os.path.join(tmp, name)
            if not os.path.exists(dst):
                shutil.move(src, dst)
            else:
                print(f"kept the private repo's {name}; local copy left in {JDIR}.pre-split/")
                os.makedirs(JDIR + ".pre-split", exist_ok=True)
                shutil.move(src, os.path.join(JDIR + ".pre-split", name))
        os.rmdir(JDIR)
    os.rename(tmp, JDIR)
    if not os.path.exists(os.path.join(JDIR, ".gitignore")):
        open(os.path.join(JDIR, ".gitignore"), "w").write(PRIVATE_IGNORE)
    print(f"cloned the private journal repo into journal/")


def cmd_push(message=None):
    if not is_repo():
        log("Journal", "journal/ is not a clone of the private repo; changes are local only (run journal.py pull)")
        print("journal/ is not the private repo; nothing pushed")
        return
    _git("add", "-A")
    if not _git("status", "--porcelain").stdout.strip():
        print("journal: nothing to push")
        return
    _git("-c", "user.name=Sunday at the Museum", "-c", "user.email=journal@localhost",
         "commit", "--quiet", "-m", message or f"Journal update {today()}")
    r = _git("push", "--quiet")
    if r.returncode:
        r = _git("push", "--quiet", "-u", "origin", "HEAD")
    if r.returncode:
        log("Journal", f"journal committed locally but push failed: {r.stderr.strip()[:200]}")
        print("journal push FAILED (committed locally):", r.stderr.strip()[:200])
    else:
        print("journal pushed to the private repo")


def cmd_status():
    print("private repo:", repo_url() or "(none)")
    print("journal/:", "clone of the private repo" if is_repo() else "NOT a clone (local files only)")
    if is_repo():
        print(_git("status", "--short", "--branch").stdout.strip())
    for p in (JOURNAL, GENLOG, HISTORY):
        print(f"  {os.path.basename(p)}: {'present' if os.path.exists(p) else 'missing'}")


def today():
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


def read(p, default=""):
    return open(p, encoding="utf-8").read() if os.path.exists(p) else default


def is_placeholder():
    return PLACEHOLDER_MARK in read(JOURNAL, PLACEHOLDER_MARK)


def backup(p):
    if os.path.exists(p):
        bdir = os.path.join(JDIR, ".backups")
        os.makedirs(bdir, exist_ok=True)
        shutil.copy(p, os.path.join(bdir, f"{os.path.basename(p)}.{datetime.now().strftime('%Y%m%d-%H%M%S')}"))


def fix_section8(text):
    """Replace the line in section 8 saying the app did not work on the iPhone X."""
    lines = text.split("\n")
    in8, changed = False, False
    for i, ln in enumerate(lines):
        if re.match(r"^#{1,4}\s*(section\s*)?8\b|^#{1,4}\s*8[.):]", ln, re.I):
            in8 = True
            continue
        if in8 and re.match(r"^#{1,4}\s", ln):
            in8 = False
        if in8 and re.search(r"iphone\s*x", ln, re.I) and re.search(r"(not|n[’']t|fail|unable|doesn|didn|won)", ln, re.I):
            # replace only the sentence that says it did not work; keep any other sentence on the line
            parts = re.split(r"(?<=[.!?])\s+", ln.strip())
            keep = [IPHONE_LINE if (re.search(r"iphone\s*x", s, re.I) and
                                    re.search(r"(not|n[’']t|fail|unable)", s, re.I)) else s for s in parts]
            prefix = re.match(r"^(\s*(?:[-*]|\d+[.)])?\s*)", ln).group(1)
            lines[i] = prefix + " ".join(keep).lstrip("-* ")
            changed = True
    return "\n".join(lines), changed


def cmd_save(path):
    text = read(path)
    if not text.strip():
        sys.exit("empty journal file")
    text, changed = fix_section8(text)
    if not changed:
        log("Journal", "Section 8 edit: no line about the app not working on iPhone X was found; nothing replaced")
    backup(JOURNAL)
    os.makedirs(JDIR, exist_ok=True)
    open(JOURNAL, "w", encoding="utf-8").write(text if text.endswith("\n") else text + "\n")
    print(f"journal.md saved ({len(text.split())} words); section 8 edit {'applied' if changed else 'NOT found'}")


def cmd_update(path):
    notes = read(path).strip()
    if not notes:
        sys.exit("no notes")
    if is_placeholder():
        log("Journal", "Update journal ran before the full journal was saved; notes appended to the placeholder")
    cur = read(JOURNAL)
    if notes in cur:
        print("these notes are already in journal.md")
        return
    backup(JOURNAL)
    block = f"\n\n---\n\n<!-- appended by 'Update journal' on {today()} -->\n\n{notes}\n"
    open(JOURNAL, "a", encoding="utf-8").write(block)
    print(f"appended {len(notes.split())} words to journal.md (existing text untouched)")


def cmd_import_history(path):
    new = json.loads(read(path))
    old = json.loads(read(HISTORY, "{}") or "{}")
    merged = {"app": "sunday-at-the-museum", "imports": old.get("imports", []) + [today()],
              "visited": {}, "bookmarks": [], "notes": {}}
    for src in (old, new):
        for v in src.get("visited", []) if isinstance(src.get("visited"), list) else []:
            k = v["slug"]
            if k not in merged["visited"] or v.get("at", "") > merged["visited"][k].get("at", ""):
                merged["visited"][k] = v
        for b in src.get("bookmarks", []):
            s = b["slug"] if isinstance(b, dict) else b
            if s not in [x["slug"] if isinstance(x, dict) else x for x in merged["bookmarks"]]:
                merged["bookmarks"].append(b)
        for n in (src.get("notes") or []):
            k = n["slug"]
            prev = merged["notes"].get(k)
            if not prev or n.get("updated", "") >= prev.get("updated", ""):
                merged["notes"][k] = n
    out = dict(merged, visited=sorted(merged["visited"].values(), key=lambda v: v.get("at", "")),
               notes=sorted(merged["notes"].values(), key=lambda n: n.get("updated", "")))
    backup(HISTORY)
    os.makedirs(JDIR, exist_ok=True)
    json.dump(out, open(HISTORY, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    # notable notes: anything with substance (5+ words) not already in the journal
    cur = read(JOURNAL)
    notable = [n for n in (new.get("notes") or []) if len(n.get("text", "").split()) >= 5 and n["text"].strip() not in cur]
    if notable:
        backup(JOURNAL)
        lines = [f"\n\n---\n\n<!-- appended by 'Import history' on {today()} -->\n\n### Notes from the app ({today()})\n"]
        for n in notable:
            when = (n.get("updated") or "")[:10]
            lines.append(f"- **{n.get('title', n['slug'])}** (Gallery {n.get('gallery', '?')}, {when}): {n['text'].strip()}")
        open(JOURNAL, "a", encoding="utf-8").write("\n".join(lines) + "\n")
    print(f"app-history.json: {len(out['visited'])} visited, {len(out['bookmarks'])} bookmarks, {len(out['notes'])} notes; "
          f"{len(notable)} notable notes appended to journal.md")


def cmd_log_generated(path):
    e = json.loads(read(path))
    lines = [f"\n## Generated: Gallery {e['gallery']}, {e['name']} ({e.get('date', today())})", ""]
    lines.append("- Works: " + "; ".join(e["works"]))
    lines.append("- Themes: " + "; ".join(e.get("themes", [])))
    lines.append("- Theorists and frameworks: " + "; ".join(e.get("theorists", [])))
    if e.get("lenses"):
        lines.append("- Lenses: " + "; ".join(f"{w}: {', '.join(ls)}" for w, ls in e["lenses"].items()))
    if e.get("moves"):
        lines.append("- Moves used: " + "; ".join(e["moves"]))
    if e.get("notes"):
        lines.append("- Notes: " + e["notes"])
    if not os.path.exists(GENLOG):
        open(GENLOG, "w", encoding="utf-8").write("# Generated galleries\n\nOne entry per generated gallery. "
                                                  "Read before writing: return to a theorist when it builds continuity; vary habitual moves.\n")
    open(GENLOG, "a", encoding="utf-8").write("\n".join(lines) + "\n")
    print("generated-log.md updated")


LENSES = ["form", "iconography", "materials and making", "condition and conservation", "provenance",
          "curation and display", "function and ritual", "patronage and markets", "social history", "religion",
          "gender and identity", "cross-cultural exchange", "reception", "perception", "philosophy of art"]


def lens_tally(last=3):
    """How often each standard lens was used in the last few generated galleries (anti-narrowing check)."""
    entries = re.split(r"\n## Generated: ", read(GENLOG))[1:][-last:]
    count = {l: 0 for l in LENSES}
    for e in entries:
        m = re.search(r"- Lenses: (.*)", e)
        for part in (m.group(1).split(";") if m else []):
            for l in part.split(":", 1)[-1].split(","):
                l = l.strip().lower()
                if l:
                    count[l] = count.get(l, 0) + 1
    return count, len(entries)


def theorists():
    out = []
    for m in re.finditer(r"Theorists and frameworks: (.*)", read(GENLOG)):
        out += [t.strip() for t in m.group(1).split(";") if t.strip()]
    return out


def cmd_context():
    print("=" * 70)
    if is_placeholder():
        print("JOURNAL NOT PROVIDED YET: journal/journal.md is a placeholder.")
        print("Do not invent earlier visits, preferences, or vocabulary. Write without cross-visit references,")
        print("and log that the journal was missing.")
    print("=" * 70)
    print("# journal/journal.md\n")
    print(read(JOURNAL, "(missing)"))
    print("\n# journal/generated-log.md\n")
    print(read(GENLOG, "(none yet)"))
    h = app_history()
    print("\n# app history: app-history.json + relay sync (summary)\n")
    if h:
        print(f"visited: {', '.join(v.get('title', v['slug']) for v in h.get('visited', []))}")
        print(f"bookmarks: {', '.join(b if isinstance(b, str) else b.get('title', b['slug']) for b in h.get('bookmarks', []))}")
        for n in h.get("notes", []):
            print(f"note on {n.get('title', n['slug'])}: {n.get('text', '')}")
        for c in h.get("chats", []):
            qs = [t.get("content", "") for t in c.get("turns", []) if t.get("role") == "user"]
            if qs:
                print(f"asked in the app chat at {c.get('title', c.get('key', ''))}: " + " | ".join(qs))
    else:
        print("(no history imported yet)")
    used = theorists()
    print("\nTheorists already used (return to one when it builds continuity):", ", ".join(used) or "none")
    count, n = lens_tally()
    if n:
        print(f"\nLenses used in the last {n} generated galleries:",
              ", ".join(f"{k} {v}" for k, v in sorted(count.items(), key=lambda x: -x[1]) if v) or "none logged")
        print("Unused lately, favour where an object rewards them:", ", ".join(k for k in LENSES if not count.get(k)))


def app_history():
    """Imported exports merged with what the relay synced; the newer entry per work wins."""
    out = {}
    for path in (HISTORY, APPSYNC):
        h = json.loads(read(path, "{}") or "{}")
        for key, stamp in (("visited", "at"), ("notes", "updated")):
            m = {x["slug"]: x for x in out.get(key, [])}
            for x in h.get(key, []) if isinstance(h.get(key), list) else []:
                if x["slug"] not in m or x.get(stamp, "") >= m[x["slug"]].get(stamp, ""):
                    m[x["slug"]] = x
            out[key] = sorted(m.values(), key=lambda x: x.get(stamp, ""))
        m = {c["id"]: c for c in out.get("chats", [])}
        for c in h.get("chats", []) if isinstance(h.get("chats"), list) else []:
            if c.get("id") and (c["id"] not in m or c.get("updated", "") >= m[c["id"]].get("updated", "")):
                m[c["id"]] = c
        out["chats"] = sorted(m.values(), key=lambda c: c.get("updated", ""))
        if h.get("bookmarks"):
            out["bookmarks"] = h["bookmarks"]
    return out


def synced(fn, message):
    """Pull the private repo, run a write command, then commit and push it."""
    def run(*a):
        cmd_pull(quiet=True)
        fn(*a)
        cmd_push(message)
    return run


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    c, args = sys.argv[1], sys.argv[2:]
    {"context": lambda: (cmd_pull(quiet=True), cmd_context()),
     "save": lambda: synced(cmd_save, "Save full journal")(args[0]),
     "update": lambda: synced(cmd_update, f"Update journal {today()}")(args[0]),
     "import-history": lambda: synced(cmd_import_history, f"Import app history {today()}")(args[0]),
     "log-generated": lambda: synced(cmd_log_generated, "Log generated gallery")(args[0]),
     "theorists": lambda: print("\n".join(theorists())),
     "pull": lambda: cmd_pull(), "push": lambda: cmd_push(" ".join(args) or None),
     "status": lambda: cmd_status()}[c]()
