"""The museum journal: long-term memory for the content pipeline.

Files (all in journal/):
  journal.md          the user's cumulative museum journal + docent specification (theirs; never rewritten)
  generated-log.md    one entry per generated gallery: works, themes, theorists (continuity across galleries)
  app-history.json    merged exports from the app's "Export my history" button

Commands
  python3 pipeline/journal.py context                 print everything the writer must read before drafting
  python3 pipeline/journal.py save FILE               save a full journal file as journal.md (first time / replace),
                                                       applying the standing section-8 iPhone edit
  python3 pipeline/journal.py update FILE             "Update journal": append pasted visit notes, never rewriting history
  python3 pipeline/journal.py import-history FILE     "Import history": merge exported app JSON, append notable notes
  python3 pipeline/journal.py log-generated FILE.json append a "Generated: <gallery>" entry
  python3 pipeline/journal.py theorists               list theorists already used (from generated-log.md)
"""
import json
import os
import re
import shutil
import sys
from datetime import datetime, timezone

sys.path.insert(0, os.path.dirname(__file__))
from common import ROOT, log  # noqa: E402

JDIR = os.path.join(ROOT, "journal")
JOURNAL = os.path.join(JDIR, "journal.md")
GENLOG = os.path.join(JDIR, "generated-log.md")
HISTORY = os.path.join(JDIR, "app-history.json")
PLACEHOLDER_MARK = "<!-- PLACEHOLDER: journal not yet provided -->"
IPHONE_LINE = "Works on iPhone X, iOS 16."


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
    if e.get("moves"):
        lines.append("- Moves used: " + "; ".join(e["moves"]))
    if e.get("notes"):
        lines.append("- Notes: " + e["notes"])
    if not os.path.exists(GENLOG):
        open(GENLOG, "w", encoding="utf-8").write("# Generated galleries\n\nOne entry per generated gallery. "
                                                  "Read before writing: return to a theorist when it builds continuity; vary habitual moves.\n")
    open(GENLOG, "a", encoding="utf-8").write("\n".join(lines) + "\n")
    print("generated-log.md updated")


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
    h = json.loads(read(HISTORY, "{}") or "{}")
    print("\n# journal/app-history.json (summary)\n")
    if h:
        print(f"visited: {', '.join(v.get('title', v['slug']) for v in h.get('visited', []))}")
        print(f"bookmarks: {', '.join(b if isinstance(b, str) else b.get('title', b['slug']) for b in h.get('bookmarks', []))}")
        for n in h.get("notes", []):
            print(f"note on {n.get('title', n['slug'])}: {n.get('text', '')}")
    else:
        print("(no history imported yet)")
    used = theorists()
    print("\nTheorists already used (return to one when it builds continuity):", ", ".join(used) or "none")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    c, args = sys.argv[1], sys.argv[2:]
    {"context": lambda: cmd_context(), "save": lambda: cmd_save(args[0]), "update": lambda: cmd_update(args[0]),
     "import-history": lambda: cmd_import_history(args[0]), "log-generated": lambda: cmd_log_generated(args[0]),
     "theorists": lambda: print("\n".join(theorists()))}[c]()
