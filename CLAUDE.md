# Sunday at the Museum: project spec and conventions

A private, single-user PWA audio guide for weekly solo visits to LACMA's
David Geffen Galleries. Personal use only: no accounts, payments, analytics,
gamification, frameworks, or API keys. Zero running cost (GitHub Pages).

## Layout
- `app/`: static app (vanilla HTML/CSS/JS, service worker). No build tools.
- `content/`: all content as JSON plus media, separate from code (see `docs/schema.md`).
- `pipeline/`: Python 3 stdlib + Pillow. `common.py` (polite cached fetch, log),
  `lacma.py` (on-view objects), `sources.py` (fetch/read research pages, Commons search),
  `verify.py`, `voice.py` (Kokoro or Piper TTS → MP3), `build.py` (→ `site/`), `generate.py` (driver).
- `scripts/deploy.sh`: push `site/` to the `gh-pages` branch.
- `logs/run.md`: problems from the latest run (dropped, unverified, broken, limitations).
- `cache/`: fetched pages (gitignored). Only URLs fetched (HTTP 200) here may be cited.
- `journal/`: `journal.md` (the user's journal + docent spec; private, gitignored), `generated-log.md`
  (what each gallery used; private, gitignored), `app-history.json` (imported app exports; private, gitignored).
  `pipeline/journal.py` manages all three.
- `pipeline/merge_modules.py`: merges an authored `v2-modules*.json` (prelude, reflection, listening,
  image short/why, video why) into the drafts without touching narration.
- `scripts/compat_check.py` (no features newer than Safari 16) and `scripts/test_ios16.js`
  (Playwright WebKit, iPhone X, iOS 16 user agent).

## Command 1: "Generate gallery: <number> <name>"
When the user says this, run end to end **without asking questions**; log problems
to `logs/run.md` instead of stopping.

1. `python3 pipeline/generate.py <n> "<name>" --stage data`
   (LACMA's gallery filter uses the exact gallery name shown on object pages after "On view:";
   if 0 results, search a known object in that gallery to find the exact name).
   If fewer than 8 objects are confirmed, add nearby galleries with
   `--nearby-names "16=Textiles of the Andes;18=Blue-and-White Porcelain of East Asia"`.
2. **Read the journal first**: `python3 pipeline/journal.py context`. Follow its editorial
   principles, voice, aesthetic preferences, recurring investigations, and theoretical vocabulary.
   Read `generated-log.md` and do not repeat the same theorists or moves soon. Use `app-history.json`
   notes. Draw real connections to works already seen, only where they fit; never force a theme.
   **Facts in the journal are unverified**: before stating one (a date, technique, attribution, or
   location), fetch a source that confirms it (e.g. the LACMA object page); otherwise leave it out,
   or present it only as the user's own earlier observation ("on your last visit you noted…").
3. Select highlights (aim for 8; with limited time, fewer works done fully beats more done halfway).
   Prefer objects with curatorial notes and public-domain images. Put slugs in `gallery.json` `order`.
4. For each artwork: research with WebSearch, then **fetch every page you will cite** with
   `python3 pipeline/sources.py fetch URL…` and read it with `sources.py text URL [--grep word]`.
   Good sources: LACMA object pages, Unframed, Wikipedia, museum open-access APIs. Smarthistory blocks
   automated fetches (403).
5. Write `content/galleries/<n>/artworks/<slug>.json` (schema in `docs/schema.md`) and a
   `content/galleries/<n>/v2-modules.json`, then run `pipeline/merge_modules.py`:
   - **Narration** 400–650 words, warm, erudite docent voice. Images tied to paragraphs; when the image
     changes, the pipeline adds the chime, the "Look:" line, and the spoken "If you look at your screen,
     you'll see <short>". So give every image a `short` (a noun phrase that reads after "you'll see")
     and a one-sentence `why` (for See more). Videos: 0–3 links, each with a `why`.
   - **Prelude** (optional, 130–240 words, 60–90 s): second person, in the object's original world: who
     you are, what you believe and fear, what the object is for, where and how you'd meet it (light,
     sound, smell, ritual). Especially for sacred and court objects. Reconstruct experiential context;
     do not simulate belief. Only sourced history; typical details must be framed as imagined
     ("imagine", "you might"), never as documented specifics. Skip it where it adds nothing.
   - **Reflection** (280–600 words, 2–4 min): paragraphs with `kind` `eye` (Connoisseur's eye:
     materials, manufacturing steps, technical challenges, how to judge quality; separate technical
     difficulty from aesthetic achievement), `fact` (documented), `interpretation` (scholarship, named),
     `analysis` (original, said to be so). One or two frameworks; introduce an unfamiliar theorist
     occasionally; compare across cultures and earlier visits; challenge the user's assumptions where
     warranted; no excessive praise or automatic reverence.
   - **Listening** (optional): only an openly licensed recording (Wikimedia Commons file) that genuinely
     aids understanding, e.g. period music or place-specific sound. Never mixed under narration.
     Internet Archive items without a license are not usable. Skip if none; log it.
   - Every name, date, and attribution in any module must come from a fetched source.
6. `python3 pipeline/generate.py <n> "<name>" --stage verify`, then read the flags.
   Fix every flagged token (rewrite, cite, or add to `hedged` only if the text hedges it). Re-run.
7. Run `voice` and `build`, then `python3 scripts/compat_check.py` and
   `node scripts/test_ios16.js` (serves `site/` itself; see README). **The app must keep working on
   the user's iPhone X (Safari, iOS 16)**: no JS/CSS newer than Safari 16.0.
8. `--stage log` (appends to `journal/generated-log.md`; add a "moves" line by hand if useful), then
   `deploy`. Update `logs/run.md` (dropped, unverified, still broken on iOS), commit, push.

## Command 2: "Update journal"
The user pastes new visit notes. Save them to a temporary file and run
`python3 pipeline/journal.py update FILE`. Never rewrite existing history; a full replacement only via
`journal.py save` when the user provides a whole new journal. Do not commit `journal.md`.

## Command 3: "Import history"
The user pastes the JSON from the app's Export my history. Save it to a temporary file and run
`python3 pipeline/journal.py import-history FILE`. It merges into `journal/app-history.json` and appends
notable notes to `journal.md`. Do not commit either file.

## Conventions
- Never invent artworks, sources, images, or locations. Unverifiable → leave out and log it.
- Media must be public domain or openly licensed (CC0/CC BY/CC BY-SA), with source,
  license, and attribution recorded. LACMA images only if LACMA marks them public domain.
- Fetch politely: single pages, 1.5 s per host (4 s for Wikimedia), identifying User-Agent,
  cached. Wikimedia: use standard thumbnail widths (originals get HTTP 429).
- Audio: new galleries use Kokoro, voice `af_heart` at speed 0.92 (the user's choice, Dec 2026); model files
  in `tools/voices/` (download per README). Gallery 15 is pinned to Piper (`"tts"` in its gallery.json):
  do not re-voice it. If Kokoro is missing, install it per README before the voice stage rather than
  accepting the Piper fallback.
- The app must keep working offline: anything new under `site/` that the app needs should be
  in the service worker's precache list or under `media/`, `audio/` or `data/artworks/`.
- Do not put model names or personal details in commits or content. The journal is personal: refer to
  it in content as "your journal" or "your last visit", never quote private details (beliefs, health).
- Safari 16 only: run `scripts/compat_check.py` after any app change.
