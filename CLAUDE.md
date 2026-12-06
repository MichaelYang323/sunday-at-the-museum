# Sunday at the Museum: project spec and conventions

A private, single-user PWA audio guide for weekly solo visits to LACMA's
David Geffen Galleries. Personal use only: no accounts, payments, analytics,
gamification, frameworks, or API keys. Zero running cost (GitHub Pages).

## Layout
- `app/`: static app (vanilla HTML/CSS/JS, service worker). No build tools.
- `content/`: all content as JSON plus media, separate from code (see `docs/schema.md`).
- `pipeline/`: Python 3 stdlib + Pillow. `common.py` (polite cached fetch, log),
  `lacma.py` (on-view objects), `sources.py` (fetch/read research pages, Commons search),
  `verify.py`, `voice.py` (Piper TTS → MP3), `build.py` (→ `site/`), `generate.py` (driver).
- `scripts/deploy.sh`: push `site/` to the `gh-pages` branch.
- `logs/run.md`: problems from the latest run (dropped, unverified, broken, limitations).
- `cache/`: fetched pages (gitignored). Only URLs fetched (HTTP 200) here may be cited.

## The weekly command: "Generate gallery: <number> <name>"
When the user says this, run end to end **without asking questions**; log problems
to `logs/run.md` instead of stopping.

1. `python3 pipeline/generate.py <n> "<name>" --stage data`
   (LACMA's gallery filter uses the exact gallery name shown on object pages after "On view:";
   if 0 results, search a known object in that gallery to find the exact name).
   If fewer than 8 objects are confirmed, add nearby galleries with
   `--nearby-names "16=Textiles of the Andes;18=Blue-and-White Porcelain of East Asia"`.
2. Select highlights (aim for 8; with limited time, fewer works done fully beats more done halfway).
   Prefer objects with curatorial notes and public-domain images. Put slugs in `gallery.json` `order`.
3. For each artwork: research with WebSearch, then **fetch every page you will cite** with
   `python3 pipeline/sources.py fetch URL…` and read it with `sources.py text URL [--grep word]`.
   Good sources: the LACMA object page (curatorial notes, provenance), Unframed (unframed.lacma.org),
   Wikipedia, museum open-access APIs. Smarthistory blocks automated fetches (403).
4. Write `content/galleries/<n>/artworks/<slug>.json` (schema in `docs/schema.md`):
   400–650 words, a warm, erudite docent voice, stories over catalogue prose, history and
   context, connections to other works in the room and in nearby galleries, specific things
   to look for. Every name, date, and attribution must come from a fetched source;
   if unsure, cut it or hedge it ("LACMA suggests…", "likely").
   Images: 3–6, each tied to a paragraph; use `sources.py commons "terms"` to find files.
   Videos: 0–3 links only.
5. `python3 pipeline/generate.py <n> "<name>" --stage verify`, then read the flags.
   Fix every flagged token (rewrite, cite, or add to `hedged` only if the text hedges it). Re-run.
6. Then run the `voice`, `build`, and `deploy` stages. Update `logs/run.md` with a short
   summary, commit, push.

## Conventions
- Never invent artworks, sources, images, or locations. Unverifiable → leave out and log it.
- Media must be public domain or openly licensed (CC0/CC BY/CC BY-SA), with source,
  license, and attribution recorded. LACMA images only if LACMA marks them public domain.
- Fetch politely: single pages, 1.5 s per host (4 s for Wikimedia), identifying User-Agent,
  cached. Wikimedia: use standard thumbnail widths (originals get HTTP 429).
- Audio: Piper voice `tools/voices/en_US-lessac-high.onnx` (download per README); macOS `say` fallback.
- The app must keep working offline: anything new under `site/` that the app needs should be
  in the service worker's precache list or under `media/`, `audio/` or `data/artworks/`.
- Do not put model names or personal details in commits or content.
