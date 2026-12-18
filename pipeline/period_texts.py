"""Period texts ("In their own words"): a short primary text from the period, read aloud.

A gallery opening (gallery.json "period_text") should carry one; an artwork draft may carry one
("period_text") when its subject or maker left writings, or a contemporary wrote about them.
Schema: docs/schema.md. Checks, per text:
 * source_url was fetched this run (cache) and every passage of the excerpt appears in it verbatim
   (case, spacing, quote marks and dashes normalised; "…" and [editorial brackets] split passages)
 * licence: "Public domain" needs the year this wording (translation, or original if English) was
   published, and that year must be US public domain now (published 96+ years ago); otherwise CC0,
   CC BY or CC BY-SA with a licence URL. NC/ND and unknown licences are dropped.
 * attribution is "documented", "attributed" or "legendary"; anything not documented must say so in
   the spoken intro (attributed, traditionally, legend, …), so a legend is never read as a record
 * the spoken intro's names and years must appear in the source (or the context sources)
 * 30–320 words of excerpt (about 15 s to 2.5 min)

Usage: python3 pipeline/period_texts.py <gallery>   re-checks the gallery opening and every verified
artwork's period text without re-running verify (then run voice.py <gallery> and build.py).
"""
import os
import re
import sys

sys.path.insert(0, os.path.dirname(__file__))
from common import CONTENT, cached_text, load, log, save, today, was_fetched  # noqa: E402

ATTRIBUTION = ("documented", "attributed", "legendary")
HONEST = re.compile(r"\b(attribut\w*|ascribed|traditional\w*|legend\w*|said to|apocryphal|pious|later|believed)\b", re.I)
OPEN = {"cc0": "CC0", "cc by": "CC BY", "cc by-sa": "CC BY-SA"}
FIELDS = ("title", "author", "date", "attribution", "translator", "published", "license", "license_url",
          "source_url", "source_title", "intro", "why", "voice", "lang", "language")


def norm(s):
    s = s.lower().replace("’", "'").replace("‘", "'").replace("“", '"').replace("”", '"')
    s = re.sub(r"[—–-]+", " ", s)
    s = re.sub(r"[^\w' ]+", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def passages(text):
    """Excerpt split at ellipses and [editorial insertions]: each piece must be in the source."""
    out = []
    for chunk in re.split(r"\.\.\.|…|\[[^\]]*\]", text):
        c = norm(chunk)
        if len(c.split()) >= 3:
            out.append(c)
    return out


def licence_ok(pt):
    lic = (pt.get("license") or "").strip()
    low = lic.lower()
    if low.startswith("public domain"):
        y = pt.get("published")
        if isinstance(y, int) and y <= int(today()[:4]) - 96:
            return "Public domain", None
        return None, f"public domain needs a 'published' year of {int(today()[:4]) - 96} or earlier (got {y!r})"
    for k, v in OPEN.items():
        if low == k or low.startswith(k + " "):
            if "nc" in low.split("-") or "nd" in low.split("-"):
                break
            if not pt.get("license_url"):
                return None, f"{v} needs license_url"
            return lic, None
    return None, f"licence not open: {lic!r}"


def check(pt, where, extra_sources=()):
    """Return the verified period text (dict) or None; logs every problem to logs/run.md."""
    if not pt:
        return None
    prob = []
    paras = [p if isinstance(p, str) else p.get("text", "") for p in pt.get("paragraphs", [])]
    paras = [p.strip() for p in paras if p and p.strip()]
    u = pt.get("source_url")
    if not paras:
        prob.append("no excerpt")
    if not u or not was_fetched(u):
        prob.append(f"source not fetched this run: {u}")
    lic, why = licence_ok(pt)
    if not lic:
        prob.append(why)
    att = pt.get("attribution", "documented")
    if att not in ATTRIBUTION:
        prob.append(f"attribution must be one of {ATTRIBUTION}")
    intro = (pt.get("intro") or "").strip()
    if att != "documented" and not HONEST.search(intro + " " + (pt.get("title") or "")):
        prob.append(f"attribution is {att} but the intro does not say so")
    if not prob:
        src = norm(cached_text(u))
        for p in paras:
            for piece in passages(p):
                if piece not in src:
                    prob.append(f"excerpt not found verbatim in source: \"{piece[:60]}…\"")
        corpus = " ".join([cached_text(u)] + [cached_text(x) for x in extra_sources if was_fetched(x)])
        missing = intro_flags(intro + " " + (pt.get("why") or ""), corpus, pt.get("hedged", []))
        if missing:
            prob.append("intro tokens not in sources: " + ", ".join(missing))
    words = sum(len(p.split()) for p in paras)
    if paras and not 30 <= words <= 320:
        log("Period text length outside 30-320 words", f"{where}: {words} words")
    if prob:
        for p in prob:
            log("Period texts dropped", f"{where}: {p}")
        print(f"{where}: period text DROPPED ({'; '.join(prob)})")
        return None
    out = {k: pt[k] for k in FIELDS if pt.get(k) not in (None, "")}
    out.update({"attribution": att, "license": lic, "paragraphs": [{"text": p} for p in paras], "words": words})
    print(f"{where}: period text ok ({words} words, {lic}, {att})")
    return out


def intro_flags(text, corpus, hedged=()):
    """Years and capitalised names in the spoken intro that no source supports (same rule as verify)."""
    import verify  # noqa: late import, verify imports this module
    rec = {"t": ""}
    draft = {"sources": [], "narration": [{"text": text}], "hedged": list(hedged)}
    old = verify.cached_text
    verify.cached_text = lambda _u: corpus
    try:
        draft["sources"] = ["corpus"]
        return [t for _lab, t in verify.fact_check(draft, rec)]
    finally:
        verify.cached_text = old


def gallery_opening(g):
    """Verify the gallery opening (intro + period text) into content/galleries/<g>/opening.json."""
    gdir = os.path.join(CONTENT, "galleries", str(g))
    cfg = load(os.path.join(gdir, "gallery.json")) or {}
    prev = load(os.path.join(gdir, "opening.json"), {}) or {}
    ctx = cfg.get("period_text", {}).get("context_sources", []) if cfg.get("period_text") else []
    out = {"gallery": str(g), "intro": cfg.get("intro"),
           "period_text": check(cfg.get("period_text"), f"Gallery {g} opening", ctx),
           "tracks": prev.get("tracks", [])}
    if cfg.get("period_text") is None:
        log("Gallery openings without a period text", f"Gallery {g}")
    save(os.path.join(gdir, "opening.json"), out)
    return out


if __name__ == "__main__":
    g = sys.argv[1]
    gallery_opening(g)
    gdir = os.path.join(CONTENT, "galleries", g)
    for f in sorted(os.listdir(os.path.join(gdir, "verified"))):
        slug = f[:-5]
        d = load(os.path.join(gdir, "artworks", f)) or {}
        v = load(os.path.join(gdir, "verified", f))
        if not d.get("period_text") and not v.get("period_text"):
            continue
        v["period_text"] = check(d.get("period_text"), slug, d.get("sources", []))
        save(os.path.join(gdir, "verified", f), v)
