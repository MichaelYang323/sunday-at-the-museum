"""Static check that app/ uses nothing newer than Safari 16.0 (iPhone X tops out at iOS 16).

Playwright's WebKit is a current engine, so it cannot catch features Safari 16.0 lacks; this does.
Usage: python3 scripts/compat_check.py   (exit 1 on any finding)
"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
JS = {  # pattern: (feature, first Safari)
    r"\(\?<[=!]": ("regex lookbehind", "16.4"),
    r"Object\.groupBy|Map\.groupBy": ("groupBy", "17.4"),
    r"Promise\.withResolvers": ("Promise.withResolvers", "17.4"),
    r"\.toSorted\(|\.toReversed\(|\.toSpliced\(": ("change-array-by-copy", "16.0 (avoid: 16.0 only)"),
    r"Array\.fromAsync": ("Array.fromAsync", "16.4"),
    r"\bstatic\s*\{": ("class static blocks", "16.4"),
    r"navigator\.wakeLock": ("Wake Lock", "16.4"),
    r"\.showPopover|popover=": ("popover", "17"),
    r"\bimport\s*\(|^\s*import\s": ("modules/dynamic import in classic script", "n/a"),
    r"\.findLastIndex\(|\.findLast\(": ("findLast", "15.4 (ok, but flagged for review)"),
    r"/[a-z]*v[a-z]*\s*[,;)]\s*$": ("RegExp v flag", "17"),
}
CSS = {
    r"@container": ("container queries", "16.0 (avoid)"),
    r"color-mix\(": ("color-mix()", "16.2"),
    r"^\s*&|\{\s*&": ("CSS nesting", "16.5"),
    r"@scope": ("@scope", "17.4"),
    r"text-wrap\s*:": ("text-wrap", "17.4"),
    r"view-transition": ("view transitions", "18"),
    r"\blh\b|\brlh\b": ("lh units", "16.4"),
    r":has\(": ("':has()'", "15.4 (ok)"),
}
bad = []
for d, _, files in os.walk(os.path.join(ROOT, "app")):
    for f in files:
        p = os.path.join(d, f)
        rules = JS if f.endswith(".js") else CSS if f.endswith(".css") else None
        if not rules:
            continue
        for n, line in enumerate(open(p, encoding="utf-8"), 1):
            for pat, (feat, ver) in rules.items():
                if re.search(pat, line) and "(ok" not in ver:
                    bad.append(f"{os.path.relpath(p, ROOT)}:{n}: {feat} (Safari {ver})")
print("\n".join(bad) or "compat: no features newer than Safari 16.0 found")
sys.exit(1 if bad else 0)
