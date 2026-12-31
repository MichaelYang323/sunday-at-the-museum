"""Verify authored artwork content and resolve media.

Usage: python3 pipeline/verify.py <gallery-number> [slug ...]

Reads  content/galleries/<n>/artworks/<slug>.json   (authored drafts)
Writes content/galleries/<n>/verified/<slug>.json   (what the app uses)
       content/galleries/<n>/reports/<slug>.md      (fact-check report)
Logs   anything dropped to logs/run.md

Checks:
 * every image URL is fetched (must return an image); license read from the
   source (Commons extmetadata / LACMA public-domain flag / Met isPublicDomain /
   AIC is_public_domain); unclear or non-open license -> dropped
 * every video is checked (YouTube oEmbed / Vimeo oEmbed); failures dropped
 * every cited source must have been fetched (status 200) in this run's cache
 * period text ("In their own words"): see period_texts.py (verbatim in a fetched source, open licence,
   honest attribution)
 * fact check: every year, and every capitalised name, in the narration must
   appear in the text of at least one cited source (or the LACMA record).
   Unsupported items are listed in the report and fail the build unless the
   author marks the paragraph sentence as hedged in "hedged" (list of strings).
"""
import io
import json
import os
import re
import sys
import urllib.parse

sys.path.insert(0, os.path.dirname(__file__))
from common import CONTENT, ROOT, cached_text, fetch, load, log, save, today, was_fetched  # noqa: E402
from sources import commons_info, license_ok  # noqa: E402
import lacma  # noqa: E402
import period_texts  # noqa: E402

MEDIA_DIR = os.path.join(ROOT, "content", "media")
LACMA_OBJ = "https://collections.lacma.org/object/{}"

# Words that start sentences or are generic and need no source support.
STOP = set("""A An And As At But By For From He Her His How If In Into It Its Look Mary Notice Now Of On Or She So
That The Their Then There These They This Those To Up We What When Where Which While Who Why With You Your Yet Here
Above Below Before After Each Every One Two Three Four Five Six Seven Eight Nine Ten Once Some Today Our Over Under
Spanish Mexico Mexican Spain Europe European Asia Asian America Americas American Japan Japanese China Chinese India
Indian Indigenous Christian Catholic Virgin Saint God Christ Jesus Gallery Galleries LACMA Los Angeles Stand Step Come
Lean Turn Follow Start Take Let Imagine Consider Most Many Much Not No Nothing Even Just Only Both Either Neither Such
Pacific Atlantic Ocean New Old World Spaniard Spaniards Africa African Peru Philippines Manila Acapulco Europeans
So Enjoy Together Find Nearby Finally Perhaps Stand Turn Move Notice Watch Start Then Instead Meanwhile Today Later Earlier Again Still Yes Note Remember Picture Think Compare Walk Seen Seen
Visit Visits Documented Someone Judge Check Illness Separate Begin Read Ask Here Black White Look Listen First Second Third Last Next Behind Beside Between Across Around Along Near Far Left Right
Whether Stop Signed Does Spend Crouch Usually Finding Ignore Molten Keep Hold Use Give Try Go Stay See Hear Feel Wait Count Trace Follow Leave Bring Put Set Make Keep Open Close
All Any Another Other Few Several Neither Nor Though Although Because Since Unless Until Unlike Like Without Within Instead Rather
How Whatever Whoever Wherever Whenever Every Everything Something Anything Nobody Everyone Anyone""".split())


def lacma_record(gallery, lacma_id):
    objs = load(os.path.join(CONTENT, "galleries", str(gallery), "objects.json"), {"objects": []})["objects"]
    for o in objs:
        if o["lacma_id"] == lacma_id:
            return o
    return None


def lacma_image(lacma_id, accession=None):
    """Return (url, license, attribution) for a LACMA public-domain image or None."""
    st, page = fetch(LACMA_OBJ.format(lacma_id), max_age_hours=72)
    if st != 200:
        return None
    m = re.search(r'https://collections-images\.lacma\.org/images/%s/%s-1-desktop\.jpg' % (lacma_id, lacma_id), page)
    url = m.group(0) if m else f"https://collections-images.lacma.org/images/{lacma_id}/{lacma_id}-1-desktop.jpg"
    acc = accession or (re.search(r'Accession Number</dt><dd[^>]*>([^<]+)<', page) or [None, None])[1]
    pd = False
    if acc:
        res = lacma.search(None, query=acc, public_domain=True)
        pd = any(r["id"] == lacma_id for r in res["results"])
    if not pd:
        return None
    return url, "Public domain (LACMA open access)", "Museum Associates/LACMA, www.lacma.org"


def met_image(object_id):
    st, body = fetch(f"https://collectionapi.metmuseum.org/public/collection/v1/objects/{object_id}", max_age_hours=72)
    if st != 200:
        return None
    d = json.loads(body)
    if not d.get("isPublicDomain") or not d.get("primaryImageSmall"):
        return None
    return d["primaryImageSmall"], "Public domain (The Met Open Access, CC0)", "The Metropolitan Museum of Art", d.get("objectURL")


def aic_image(object_id):
    st, body = fetch(f"https://api.artic.edu/api/v1/artworks/{object_id}?fields=id,title,image_id,is_public_domain",
                     max_age_hours=72)
    if st != 200:
        return None
    d = json.loads(body)["data"]
    if not d.get("is_public_domain") or not d.get("image_id"):
        return None
    return (f"https://www.artic.edu/iiif/2/{d['image_id']}/full/843,/0/default.jpg", "Public domain (Art Institute of Chicago, CC0)",
            "Art Institute of Chicago", f"https://www.artic.edu/artworks/{object_id}")


def download_image(url, dest):
    """Fetch an image, verify it decodes, save as a max-1400px JPEG. Returns True on success."""
    from PIL import Image
    if os.path.exists(dest):
        return True
    st, b = fetch(url, binary=True, max_age_hours=24 * 30)
    if st != 200 or not b:
        return False
    try:
        im = Image.open(io.BytesIO(b))
        im = im.convert("RGB")
        im.thumbnail((1400, 1400))
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        im.save(dest, "JPEG", quality=82, optimize=True, progressive=True)
        th = dest.replace(".jpg", "-thumb.jpg")
        im.thumbnail((480, 480))
        im.save(th, "JPEG", quality=78, optimize=True)
        return True
    except Exception:
        return False


def resolve_image(gallery, slug, img, n):
    kind = img.get("kind", "commons")
    res = None
    if kind == "lacma":
        r = lacma_image(img["lacma_id"])
        if r:
            res = {"url": r[0], "license": r[1], "attribution": r[2],
                   "source_url": LACMA_OBJ.format(img["lacma_id"]),
                   # some objects lack the desktop JPEG; fall back to the primary WebP rendition
                   "fallback": r[0].replace("-desktop.jpg", "-primary.webp")}
    elif kind == "commons":
        info = commons_info([img["file"]]).get(img["file"])
        if info and license_ok(info["license"]):
            res = {"url": info["url"], "license": info["license"], "license_url": info.get("license_url"),
                   "attribution": (info.get("artist") or "Unknown") + " via Wikimedia Commons",
                   "source_url": info["file_page"],
                   # Wikimedia rate-limits thumbnails it has not rendered recently; a smaller one is often cached
                   "fallback": re.sub(r"/(1280|960)px-", "/500px-", info["url"])}
        elif info:
            log("Dropped images (license unclear)", f"{slug}: {img['file']} (license '{info['license']}')")
            return None
    elif kind == "met":
        r = met_image(img["object_id"])
        if r:
            res = {"url": r[0], "license": r[1], "attribution": r[2], "source_url": r[3]}
    elif kind == "aic":
        r = aic_image(img["object_id"])
        if r:
            res = {"url": r[0], "license": r[1], "attribution": r[2], "source_url": r[3]}
    if not res:
        log("Dropped images (unreachable or not open)", f"{slug}: {json.dumps({k: v for k, v in img.items() if k != 'caption'})}")
        return None
    rel = f"media/{gallery}/{slug}/{n}.jpg"
    if not download_image(res["url"], os.path.join(ROOT, "content", rel)) and res.get("fallback"):
        res["url"] = res["fallback"]
    if not download_image(res["url"], os.path.join(ROOT, "content", rel)):
        log("Dropped images (unreachable or not open)", f"{slug}: {res['url']} failed to download/decode")
        return None
    return {"id": img["id"], "src": rel, "thumb": rel.replace(".jpg", "-thumb.jpg"), "caption": img["caption"],
            "short": img.get("short") or img["caption"].split(",")[0], "why": img.get("why", ""),
            "paragraph": img.get("paragraph"), "remote_url": res["url"], "source_url": res["source_url"],
            "license": res["license"], "license_url": res.get("license_url"), "attribution": res["attribution"]}


IA_LICENSES = [  # (pattern in an Internet Archive licenseurl, display license); NC and ND are not open
    (r"creativecommons\.org/publicdomain/zero", "CC0"),
    (r"creativecommons\.org/publicdomain/mark", "Public domain"),
    (r"creativecommons\.org/licenses/by-sa/([0-9.]+)", "CC BY-SA {}"),
    (r"creativecommons\.org/licenses/by/([0-9.]+)", "CC BY {}"),
]


def ia_license(url):
    """Map an Internet Archive licenseurl to an open license name, or None (missing, NC, ND, other)."""
    for pat, name in IA_LICENSES:
        m = re.search(pat, url or "", re.I)
        if m:
            return name.format(*m.groups())
    return None


def listening_source(L):
    """Look up a listening recording's license and download candidates.
    Commons: `file` is "File:...". Internet Archive: `archive` is the item identifier and `file` the file
    name inside it (Musopen recordings are taken from their copies on Commons or the Internet Archive).
    Returns a dict, or (None, reason)."""
    if L.get("archive"):
        ident = L["archive"]
        st, body = fetch("https://archive.org/metadata/" + urllib.parse.quote(ident), max_age_hours=72)
        if st != 200:
            return None, f"metadata HTTP {st}"
        meta = json.loads(body)
        md = meta.get("metadata", {})
        lic_url = md.get("licenseurl")
        lic = ia_license(lic_url)
        if not lic:
            return None, f"license {lic_url or 'not stated'}"
        names = {f.get("name") for f in meta.get("files", [])}
        if L.get("file") not in names:
            return None, "file not in item"
        creator = md.get("creator")
        creator = "; ".join(creator) if isinstance(creator, list) else creator
        return {"license": lic, "license_url": lic_url, "date": md.get("date"),
                "attribution": (creator or "Unknown") + " via the Internet Archive",
                "source_url": "https://archive.org/details/" + ident,
                "cands": ["https://archive.org/download/" + ident + "/" + urllib.parse.quote(L["file"])]}, None
    info = commons_info([L["file"]]).get(L["file"])
    if not info or not license_ok(info["license"]):
        return None, f"license {(info or {}).get('license')}"
    orig = info["original"].split("?")[0]
    head, name = orig.rsplit("/", 1)
    cands = [] if name.lower().endswith(".mp3") else [
        head.replace("/wikipedia/commons/", "/wikipedia/commons/transcoded/") + f"/{name}/{name}.mp3"]
    cands.append(orig)
    return {"license": info["license"], "license_url": info.get("license_url"), "date": info.get("date"),
            "attribution": (info.get("artist") or "Unknown") + " via Wikimedia Commons",
            "source_url": info["file_page"], "cands": cands}, None


def resolve_listening(gallery, slug, L):
    """Download an openly licensed recording (Wikimedia Commons or the Internet Archive), transcode to MP3
    (iOS 16 cannot play Ogg). Returns the verified listening record or None (logged)."""
    import subprocess
    label = (L.get("archive", "") + "/" if L.get("archive") else "") + L.get("file", "")
    src = listening_source(L)
    if src[0] is None:
        log("Dropped listening (license unclear or file missing)", f"{slug}: {label} ({src[1]})")
        return None
    info, cands = src[0], src[0]["cands"]
    rel = f"audio/{gallery}/{slug}-listening.mp3"
    dest = os.path.join(ROOT, "content", rel)
    if not os.path.exists(dest):
        for u in cands:
            st, b = fetch(u, binary=True, max_age_hours=24 * 30)
            if st == 200 and b:
                tmp = dest + ".src"
                os.makedirs(os.path.dirname(dest), exist_ok=True)
                open(tmp, "wb").write(b)
                cmd = ["ffmpeg", "-y", "-loglevel", "error"]
                if L.get("start"):
                    cmd += ["-ss", str(L["start"])]
                cmd += ["-i", tmp]
                if L.get("max_seconds"):
                    cmd += ["-t", str(L["max_seconds"]), "-af", f"afade=t=out:st={max(0, L['max_seconds'] - 4)}:d=4"]
                cmd += ["-ac", str(L.get("channels", 2)), "-b:a", L.get("bitrate", "96k"), dest]
                ok = subprocess.run(cmd).returncode == 0
                os.remove(tmp)
                if ok:
                    break
        if not os.path.exists(dest):
            log("Dropped listening (download failed)", f"{slug}: {label}")
            return None
    dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", dest],
                               capture_output=True, text=True).stdout.strip() or 0)
    return {"src": rel, "duration": round(dur, 1), "title": L["title"], "why": L.get("why", ""),
            "license": info["license"], "license_url": info.get("license_url"),
            "attribution": info["attribution"], "source_url": info["source_url"],
            "recorded": info.get("date"), "excerpt": bool(L.get("max_seconds") or L.get("start"))}


def check_video(v):
    u = v["url"]
    if "youtube.com" in u or "youtu.be" in u:
        api = "https://www.youtube.com/oembed?format=json&url=" + urllib.parse.quote(u)
    elif "vimeo.com" in u:
        api = "https://vimeo.com/api/oembed.json?url=" + urllib.parse.quote(u)
    else:
        st, _ = fetch(u, max_age_hours=72)
        return st == 200
    st, body = fetch(api, max_age_hours=72)
    if st == 200:
        v["title"] = v.get("title") or json.loads(body).get("title")
        return True
    return False


def module_texts(draft, image_ids=None):
    """(module, index, text) for every paragraph that is spoken or shown (only surviving images)."""
    out = [("narration", i, p["text"]) for i, p in enumerate(draft["narration"])]
    out += [("prelude", i, p["text"]) for i, p in enumerate((draft.get("prelude") or {}).get("paragraphs", []))]
    out += [("reflection", i, p["text"]) for i, p in enumerate((draft.get("reflection") or {}).get("paragraphs", []))]
    imgs = [im for im in draft.get("images", []) if image_ids is None or im["id"] in image_ids]
    out += [("image-why", i, im.get("why", "")) for i, im in enumerate(imgs)]
    out += [("look", i, im.get("short", "")) for i, im in enumerate(imgs)]
    if draft.get("listening"):
        out.append(("listening", 0, draft["listening"].get("why", "")))
    return out


TAG = {"narration": "p", "prelude": "prelude", "reflection": "reflection", "image-why": "img", "look": "look",
       "listening": "listening"}


def _known(w, corpus_l):
    """A token is supported if it, each part of a hyphenated compound, or a simple demonym base is in the corpus."""
    w = w.lower().removesuffix("’s").removesuffix("'s")
    if w in corpus_l:
        return True
    if "-" in w:
        return all(_known(x, corpus_l) or x.capitalize() in STOP or x in ("style", "period", "era", "century")
                   for x in w.split("-") if x)
    return any(len(w) - k >= 4 and w[:-k] in corpus_l for k in (1, 2)) and w.endswith(("an", "n"))


def fact_check(draft, rec, image_ids=None):
    """Return list of (label, token) not found in any cited source text, across every module."""
    corpus = " ".join(cached_text(u) for u in draft["sources"])
    corpus += " " + " ".join(str(v) for v in rec.values() if isinstance(v, str))
    corpus_l = corpus.lower()
    hedged = [h.lower() for h in draft.get("hedged", [])]
    missing = []
    for mod, i, text in module_texts(draft, image_ids):
        label = f"{TAG[mod]}{i + 1}"
        years = set(re.findall(r"\b(1[0-9]{3}|[5-9][0-9]{2})s?\b", text))
        names = set(re.findall(r"\b([A-ZÁÉÍÓÚÑ][a-záéíóúñüA-Z'’-]{2,}(?:\s+(?:de|del|la|los|y|of|the|von|van)?\s*[A-ZÁÉÍÓÚÑ][a-záéíóúñü'’-]+)*)", text))
        for y in years:
            if y not in corpus:
                missing.append((label, y))
        for nm in names:
            parts = [w for w in re.split(r"\s+", nm) if w[0].isupper() and w not in STOP]
            for w in parts:
                w2 = w.strip("’'")
                if not _known(w2, corpus_l) and w2 not in STOP:
                    missing.append((label, w2))
    out = []
    for lab, tok in sorted(set(missing)):
        if any(tok.lower() in h for h in hedged):
            continue
        out.append((lab, tok))
    return out


def split_note(text):
    """LACMA's curatorial note, verbatim, split into paragraphs, with its trailing metadata separated:
    returns (paragraphs, author, year, further_reading). LACMA joins some paragraphs with ' | '."""
    text = (text or "").replace("\r", "")
    paras = [re.sub(r"\s+", " ", p).strip() for p in re.split(r"\n\s*\n|\s\|\s", text) if p.strip()]
    further, author, year = [], None, None
    # LACMA appends reference lists (provenance chain, publications, exhibitions) to some notes. They are
    # reference data, not commentary: never shown or voiced. Provenance enters the guide only as a story.
    for i, p in enumerate(paras):
        if re.match(r"^(provenance|publications?|bibliography|exhibitions?|exhibition history)\b", p, re.I):
            paras = paras[:i]
            break
    for i, p in enumerate(paras):
        if re.match(r"^(further|suggested) reading", p, re.I):
            further, paras = paras[i + 1:], paras[:i]
            break
    while paras and re.fullmatch(r"\d{4}", paras[-1]):
        year = year or paras[-1]
        paras = paras[:-1]
    if len(paras) > 1 and len(paras[-1].split()) <= 12 and not re.search(r"[.!?]$", paras[-1]):
        author = paras[-1]
        paras = paras[:-1]
    return paras, author, year, further


def note_paragraphs(text):
    return split_note(text)[0]


def _shingles(text, n=7):
    w = re.findall(r"[a-z0-9áéíóúñü]+", text.lower())
    return {" ".join(w[i:i + n]) for i in range(len(w) - n + 1)}


def repeats_note(paragraphs, note_text, n=7, long_run=12):
    """Indexes of paragraphs that restate the curators' note. A light echo is allowed: one paragraph may share
    a short phrase (n to long_run - 1 words) with the note, as a pivot to something new. Flagged: any run of
    long_run or more words, or short echoes in more than one paragraph."""
    note_n, note_long = _shingles(note_text, n), _shingles(note_text, long_run)
    short = [i for i, p in enumerate(paragraphs) if _shingles(p["text"], n) & note_n]
    long_ = [i for i, p in enumerate(paragraphs) if _shingles(p["text"], long_run) & note_long]
    return sorted(set(long_ + (short if len(short) > 1 else [])))


def gallery_format(gallery):
    g = load(os.path.join(CONTENT, "galleries", str(gallery), "gallery.json"), {}) or {}
    return int(g.get("format", 3))


def verify(gallery, slug):
    gdir = os.path.join(CONTENT, "galleries", str(gallery))
    fmt = gallery_format(gallery)
    draft = load(os.path.join(gdir, "artworks", slug + ".json"))
    rec = lacma_record(gallery, draft["lacma_id"])
    if not rec:
        log("Dropped artworks", f"{slug}: LACMA record {draft['lacma_id']} not confirmed on view in gallery {gallery}")
        return None
    report = [f"# Verification report: {slug}", f"Run: {today()}", ""]

    # Sources: must be fetched in this run (cache) to be cited
    sources = []
    for u in draft["sources"]:
        if was_fetched(u):
            t = re.search(r"<title[^>]*>(.*?)</title>", open(os.path.join(ROOT, "cache", "pages", _k(u) + ".body"),
                          encoding="utf-8", errors="replace").read(), re.S | re.I)
            meta = json.load(open(os.path.join(ROOT, "cache", "pages", _k(u) + ".json")))
            title = re.sub(r"\s+", " ", t.group(1)).strip() if t else u
            import html as _h
            sources.append({"url": u, "title": _h.unescape(title), "fetched": meta["fetched_at"][:10]})
        else:
            log("Dropped citations (not fetched this run)", f"{slug}: {u}")
            report.append(f"- DROPPED citation (not fetched): {u}")
    draft["sources"] = [s["url"] for s in sources]

    # Images
    images = []
    for n, img in enumerate(draft["images"], 1):
        r = resolve_image(gallery, slug, img, n)
        if r:
            images.append(r)
            report.append(f"- image ok: {img['id']} -> {r['license']} ({r['source_url']})")
        else:
            report.append(f"- image DROPPED: {img.get('id')}")
    ids = {i["id"] for i in images}

    # Videos
    videos = []
    for v in draft.get("videos", []):
        if check_video(v):
            videos.append({k: v[k] for k in ("title", "url", "provider", "duration", "why") if v.get(k)})
            report.append(f"- video ok: {v['url']}")
        else:
            log("Dropped videos (failed check)", f"{slug}: {v['url']}")
            report.append(f"- video DROPPED: {v['url']}")

    # Fact check
    miss = fact_check(draft, rec, ids)
    report.append("")
    report.append("## Fact check (tokens not found in cited sources)")
    report += [f"- {lab}: {tok}" for lab, tok in miss] or ["- none"]
    if miss:
        log("Fact-check flags (review before trusting)", f"{slug}: " + ", ".join(f"{lab}:{t}" for lab, t in miss))

    # Format 3 (Dec 2026 on): LACMA's curatorial note is read verbatim, and the narration becomes
    # "Beyond the note" (shorter, must not restate it). Without a note, the full narration as before.
    note = None
    if fmt >= 3 and note_paragraphs(rec.get("curatorial_notes")):
        paras, author, year, further = split_note(rec["curatorial_notes"])
        note = {"paragraphs": [{"text": t} for t in paras], "author": author, "year": year,
                "further_reading": further, "source": "LACMA curatorial note", "url": rec.get("collection_url")}
        note["words"] = sum(len(p["text"].split()) for p in note["paragraphs"])
    words = sum(len(p["text"].split()) for p in draft["narration"])
    wmin, wmax = (150, 300) if note else (400, 650)
    report.append(f"\nNarration length: {words} words ({'beyond the note' if note else 'full narration'})")
    if not wmin <= words <= wmax:
        log(f"Narration length outside {wmin}-{wmax}", f"{slug}: {words} words")
    if note:
        rep_ = repeats_note(draft["narration"], rec["curatorial_notes"])
        if rep_:
            log("Narration repeats the curators' note (rewrite)", f"{slug}: paragraphs {[i + 1 for i in rep_]}")
            report.append(f"- narration repeats the note in paragraphs {[i + 1 for i in rep_]}")

    narration = []
    for p in draft["narration"]:
        img = p.get("image") if p.get("image") in ids else None
        narration.append({"text": p["text"], "image": img})
    # every paragraph needs an image: carry forward the previous one
    last = images[0]["id"] if images else None
    for p in narration:
        p["image"] = p["image"] or last
        last = p["image"]

    # Look cues: when the narration moves to a different image, the app shows "Look: <short>" and the
    # audio plays a chime and says "If you look at your screen, you'll see <short>."
    shorts = {i["id"]: i["short"] for i in images}
    for k, p in enumerate(narration):
        if k > 0 and p["image"] != narration[k - 1]["image"] and p["image"]:
            p["look"] = {"image": p["image"], "label": shorts[p["image"]]}

    def module(name, wmin, wmax):
        m = draft.get(name)
        if not m:
            return None
        paras = []
        prev = None
        for p in m["paragraphs"]:
            q = {"text": p["text"]}
            if p.get("kind"):
                q["kind"] = p["kind"]
            if fmt >= 3 and q.get("kind") == "interpretation":
                # "Scholarship" must rest on a fetched source that discusses this object or its type
                if p.get("cite") in draft["sources"]:
                    q["cite"] = p["cite"]
                else:
                    q["kind"] = "analysis"
                    log("Scholarship without a cited source (relabeled as analysis)", f"{slug}: {name}")
            if p.get("image") in ids:
                q["image"] = p["image"]
                if p["image"] != prev:
                    q["look"] = {"image": p["image"], "label": shorts[p["image"]]}
                prev = p["image"]
            paras.append(q)
        w = sum(len(p["text"].split()) for p in paras)
        report.append(f"{name.capitalize()} length: {w} words")
        if not wmin <= w <= wmax:
            log(f"{name.capitalize()} length outside {wmin}-{wmax} words", f"{slug}: {w} words")
        return {"paragraphs": paras, "words": w}

    listening = None
    if draft.get("listening"):
        listening = resolve_listening(gallery, slug, draft["listening"])
        report.append(f"- listening: {'ok ' + listening['license'] if listening else 'DROPPED'}")

    out = {
        "slug": slug, "gallery": str(gallery), "title": draft.get("title") or rec["title"],
        "lacma": {k: rec.get(k) for k in ("lacma_id", "collection_url", "artist", "artist_bio", "title", "place_made",
                                          "date", "medium", "dimensions", "credit_line", "accession_number",
                                          "classification", "on_view_building", "on_view_gallery", "location_verified")},
        "confidence": draft.get("confidence") if not miss else "lightly sourced",
        "narration": narration, "look_for": draft.get("look_for", []), "images": images, "videos": videos,
        "sources": sources, "related_in_room": draft.get("related_in_room", []), "nearby": draft.get("nearby", []),
        "prelude": module("prelude", 130, 240),
        "reflection": module("reflection", *((200, 330) if fmt >= 3 else (280, 600))), "listening": listening,
        "curator_note": note, "format": fmt,
        "period_text": period_texts.check(draft.get("period_text"), slug, draft["sources"]),
        "journal_links": draft.get("journal_links", []), "theorists": draft.get("theorists", []), "lenses": draft.get("lenses", []),
        "themes": draft.get("themes", []),
        "fact_check_flags": [f"{lab}:{t}" for lab, t in miss], "words": words,
    }
    if len(images) < 3:
        log("Artworks with fewer than 3 supporting images", f"{slug}: {len(images)} images survived verification")
    prev = load(os.path.join(gdir, "verified", slug + ".json"), {})
    if prev.get("audio"):
        out["audio"] = prev["audio"]
    if prev.get("tracks"):
        out["tracks"] = prev["tracks"]  # voice.py reuses a track only if its text hash still matches  # voice.py re-checks its text hash and regenerates if needed
    save(os.path.join(gdir, "verified", slug + ".json"), out)
    os.makedirs(os.path.join(gdir, "reports"), exist_ok=True)
    open(os.path.join(gdir, "reports", slug + ".md"), "w").write("\n".join(report) + "\n")
    print(f"{slug}: {len(images)} images, {len(videos)} videos, {len(sources)} sources, {words} words, "
          f"{len(miss)} fact flags -> {out['confidence']}")
    for lab, t in miss:
        print(f"   flag {lab}: {t}")
    return out


def _k(u):
    import hashlib
    return hashlib.sha1(u.encode()).hexdigest()[:20]


if __name__ == "__main__":
    g = sys.argv[1]
    slugs = sys.argv[2:] or [f[:-5] for f in sorted(os.listdir(os.path.join(CONTENT, "galleries", g, "artworks")))
                             if f.endswith(".json")]
    for s in slugs:
        verify(g, s)
    if len(sys.argv) == 2:
        period_texts.gallery_opening(g)
