# Sunday at the Museum: project spec and conventions

A private, single-user PWA audio guide for weekly solo visits to LACMA's
David Geffen Galleries. Personal use only: no analytics, gamification, frameworks, or API keys in
client code. Free tools first; the user accepts accounts and small costs (a dollar here or there) when
they clearly improve quality (Dec 2026). Hosting stays on GitHub Pages.

## Layout
- `app/`: static app (vanilla HTML/CSS/JS, service worker). No build tools.
- `content/`: all content as JSON plus media, separate from code (see `docs/schema.md`).
- `pipeline/`: Python 3 stdlib + Pillow. `common.py` (polite cached fetch, log),
  `lacma.py` (on-view objects), `sources.py` (fetch/read research pages and PDFs, Commons search,
  open-access scholarship search via OpenAlex),
  `verify.py`, `voice.py` (Kokoro or Piper TTS → MP3), `build.py` (→ `site/`), `generate.py` (driver).
- `scripts/deploy.sh`: push `site/` to the `gh-pages` branch.
- `logs/run.md`: problems from the latest run (dropped, unverified, broken, limitations).
- `cache/`: fetched pages (gitignored). Only URLs fetched (HTTP 200) here may be cited.
- `journal/`: a clone of the **private** repo `sunday-journal` (this public repo ignores all of `journal/`).
  Holds `journal.md` (the user's journal + docent spec), `generated-log.md` (what each gallery used),
  `app-history.json` (imported app exports). `pipeline/journal.py` manages all three and pulls/pushes the
  private repo itself (`journal.py pull|push|status`). Never copy journal content into this repo.
- `pipeline/merge_modules.py`: merges an authored `v2-modules*.json` (prelude, reflection, listening,
  image short/why, video why) into the drafts without touching narration.
- `relay/`: Cloudflare Worker that syncs app notes and Ask chats to the private repo (`app-sync/latest.json`;
  `journal.py context` reads it) and answers the app's in-museum Ask chat (`/v1/chat`, Claude API key as a
  Worker secret). Secrets live only in Cloudflare and on the phone; see `relay/README.md`.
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
   Read `generated-log.md` for the theorists and moves earlier galleries used. Returning to a theorist
   is welcome when it builds continuity (say so: "as with the Chola bronze last week…"); avoid only
   reusing the same move or argument by habit. Use `app-history.json`
   notes. Draw real connections to works already seen, only where they fit; never force a theme.
   **Facts in the journal are unverified**: before stating one (a date, technique, attribution, or
   location), fetch a source that confirms it (e.g. the LACMA object page); otherwise leave it out,
   or present it only as the user's own earlier observation ("on your last visit you noted…").
3. Select highlights (aim for 8; with limited time, fewer works done fully beats more done halfway).
   Prefer objects with curatorial notes and public-domain images. Put slugs in `gallery.json` `order`.
   **Gallery opening** (`gallery.json` `intro`, 150–250 words, on the gallery page, voiced by `voice.py` as the gallery's opening track): what
   holds the room together, and the period eye: daily life for the people who first saw these works,
   what they believed and feared, where and in what light and sound they met such objects. Sourced
   history only; typical details framed as imagined. Per-object preludes can then be shorter or skipped.
   **In their own words** (`gallery.json` `period_text`, every new gallery): a short primary text from the
   period, read aloud in a second voice after the opening (a papal bull, a letter, a poem, a temple hymn,
   a traveller's account). Excerpt 30–320 words, **verbatim** from a fetched page, in the original if English
   or a translation that is public domain (published 1930 or earlier) or CC0/CC BY/CC BY-SA. Mark
   `attribution` honestly (`documented`, `attributed`, `legendary`) and say it in the spoken `intro`
   (schema: `docs/schema.md`). Good free hosts: Wikisource, Project Gutenberg, Fordham's Internet
   Medieval/Ancient/Modern History Sourcebooks, the Internet Archive; skip any that is not on the network
   allowlist and log it. No suitable open text → skip it and log it, never paraphrase as a quotation.
   Flag 1–3 **Don't miss** works (`gallery.json` `dont_miss`: `{slug: one-line why}`): LACMA's own
   emphasis, rarity, or quality that is easy to walk past. Simplest route: write everything in
   `content/galleries/<n>/authored.json` and run `python3 pipeline/write_drafts.py <n> FILE` (see `docs/schema.md`).
4. For each artwork, **research lean: a happy medium, not a treatise.** The user is not an art
   historian. LACMA's curatorial note (in `objects.json`) is the backbone and is read verbatim by the
   pipeline. Add **one to three** outside sources, in this order of preference:
   Unframed (LACMA's curator-written blog) if it covers the object (always search it first, e.g.
   `site:unframed.lacma.org "<title>"`); the Met's Heilbrunn Timeline essay
   for the culture or type (`site:metmuseum.org/toah`); an open-access article from
   `python3 pipeline/sources.py scholar "terms"` (OpenAlex with Unpaywall's legal free copies;
   Knowledge Commons, JSTOR open content, Getty and HathiTrust full-view also qualify); Wikipedia for
   basics. **Fetch every page you will cite** with `sources.py fetch URL…` and read it with
   `sources.py text URL [--grep word]` (PDFs work). If a good source's host is not on the network
   allowlist, skip it and log it; do not stop. Never use shadow libraries (Anna's Archive, LibGen) or
   get around a site that blocks automated readers (Smarthistory returns 403: skip it).
   This applies to every department of the museum, not only Spanish American art.
5. Write `content/galleries/<n>/artworks/<slug>.json` (schema in `docs/schema.md`) and a
   `content/galleries/<n>/v2-modules.json`, then run `pipeline/merge_modules.py`. Page and audio order:
   Step back in time → In their own words (optional `period_text`: the maker's or the subject's own
   writing, or a contemporary's account, same rules as the gallery's) → **Curators' note** (LACMA, verbatim; added automatically) → **Beyond the note** →
   Reflection → See more → Listening.
   - **Beyond the note** (when LACMA has a note), 150–300 words: assumes the listener has just heard
     the note. A light echo is fine: one short phrase from the note as the pivot to something new; otherwise
     never restate it (verify flags any 12-word run shared with the note, or short echoes in more than one
     paragraph). Spend the words on where to look and what the outside sources add. **Look first**: say
     what is visibly there, including any passage the note and sources skip (a central panel, an inscription,
     another material); if no source explains it, say so and invite the user to look. Say whose claim it is ("the Met's essay
     notes…"). **No note** → a full **Narration**, 400–650 words, as before.
   - Narration style either way: warm, erudite docent voice. Images tied to paragraphs; when the image
     changes, the pipeline adds the chime, the "Look:" line, and the spoken "If you look at your screen,
     you'll see <short>". So give every image a `short` (a noun phrase that reads after "you'll see")
     and a one-sentence `why` (for See more). Videos: 0–3 links, each with a `why`.
   - **Prelude** (optional, 130–240 words, 60–90 s): second person, in the object's original world: who
     you are, what you believe and fear, what the object is for, where and how you'd meet it (light,
     sound, smell, ritual). Especially for sacred and court objects. Reconstruct experiential context;
     do not simulate belief. Only sourced history; typical details must be framed as imagined
     ("imagine", "you might"), never as documented specifics. Skip it where it adds nothing.
   - **Reflection** (200–330 words, about 2 min): paragraphs with `kind` `eye` (Connoisseur's eye:
     materials, manufacturing, how to judge quality; technical difficulty vs. aesthetic achievement),
     `fact` (documented), `interpretation` (what a named scholar argues about this object or its type;
     **requires `cite`**, the URL of a fetched source that actually discusses it, or verify relabels it
     as analysis), `analysis` (this guide's own, said to be so). Prefer quoting a scholar's real argument
     over synthesizing one. At most one framework; connect to the user's earlier visits where it fits;
     challenge assumptions where warranted; no excessive praise or automatic reverence.
   - **Lenses**: pick, per object, the lens it rewards most and vary them across the gallery (form;
     iconography; materials and making; condition and conservation; provenance; curation and display;
     function and ritual; patronage and markets; social history; religion; gender; cross-cultural
     exchange; reception; perception; philosophy of art). Record them in the draft's `lenses` (1–2 per
     object). `journal.py context` lists lenses unused in the last three galleries: favour those where an
     object rewards them, so the guide does not narrow into its own habits (journal section 2, "The patient
     uncle" and "Backstage"). The journal's threads (art vs. craft, who decides how art exists) stay welcome
     where an object calls for them but should not be the default ending. No quotas. Lean slightly more
     on theory at the same length: most objects should test one named scholar's specific argument,
     sourced from the scholar or solid secondary literature rather than only an encyclopedia.
   - **Listening** (optional): an openly licensed recording (public domain, CC0, CC BY, CC BY-SA) that
     genuinely aids understanding, e.g. period music or place-specific sound. Sources: Wikimedia Commons
     (`sources.py commons`), the Internet Archive (`sources.py archive`; only items whose license field is
     open, never NC/ND or unstated), and Musopen recordings via their Commons or Internet Archive copies.
     Never mixed under narration. Skip if none; log it.
   - Every name, date, and attribution in any module must come from a fetched source.
   - **Provenance and publications**: LACMA's notes sometimes end in a provenance chain or publication list;
     `verify.py` drops those from the note (never shown or voiced). Use provenance only as a story where it
     changes how the object is seen (a dealer, a looting, a cleaning); when several works in a room share
     one, tell it once (gallery opening or one object's provenance lens), not piece by piece.
6. `python3 pipeline/generate.py <n> "<name>" --stage verify`, then read the flags.
   Fix every flagged token (rewrite, cite, or add to `hedged` only if the text hedges it). Re-run.
7. Run `voice` and `build`, then `python3 scripts/compat_check.py` and
   `node scripts/test_ios16.js` (serves `site/` itself; see README). **The app must keep working on
   the user's iPhone X (Safari, iOS 16)**: no JS/CSS newer than Safari 16.0.
8. `--stage log` (appends to `journal/generated-log.md`; add a "moves" line by hand if useful), then
   `deploy`. Update `logs/run.md` (dropped, unverified, still broken on iOS), commit, push.

## Command 2: "Update journal"
The user pastes new visit notes. Save them to a temporary file and run
`python3 pipeline/journal.py update FILE` (it pushes to the private repo). Never rewrite existing history; a full replacement only via
`journal.py save` when the user provides a whole new journal. Do not commit `journal.md` to this repo.

## Command 3: "Import history"
The user pastes the JSON from the app's Export my history. Save it to a temporary file and run
`python3 pipeline/journal.py import-history FILE`. It merges into `journal/app-history.json` and appends
notable notes to `journal.md`, then pushes both to the private repo. Do not commit either file to this repo.

## Conventions
- Never invent artworks, sources, images, or locations. Unverifiable → leave out and log it.
- Media must be public domain or openly licensed (CC0/CC BY/CC BY-SA), with source,
  license, and attribution recorded. LACMA images only if LACMA marks them public domain.
- Fetch politely: single pages, 1.5 s per host (4 s for Wikimedia), identifying User-Agent,
  cached. Wikimedia: use standard thumbnail widths (originals get HTTP 429).
- Gallery format: new galleries are format 3 (curators' note + Beyond the note). Gallery 15 is pinned
  to format 2 (`"format": 2` in its gallery.json) and keeps its v2 structure; do not convert it.
- Audio: new galleries use Kokoro, voice `af_heart` at speed 0.92 (the user's choice, Dec 2026); model files
  in `tools/voices/` (download per README). Period texts are read in a second voice (`bm_george`, en-gb, unless
  the gallery's `tts.reader` or the text's `voice` says otherwise). Gallery 15 is pinned to Piper (`"tts"` in its gallery.json):
  do not re-voice it. If Kokoro is missing, install it per README before the voice stage rather than
  accepting the Piper fallback.
- The app must keep working offline: anything new under `site/` that the app needs should be
  in the service worker's precache list or under `media/`, `audio/` or `data/artworks/`.
- Do not put model names or personal details in commits or content. The journal is personal: refer to
  it in content as "your journal" or "your last visit", never quote private details (beliefs, health).
- Safari 16 only: run `scripts/compat_check.py` after any app change.
