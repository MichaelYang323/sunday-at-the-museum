# Content schema

All content lives in `content/`, separate from the app code in `app/`.
`pipeline/build.py` copies what the app needs into `site/`.

```
content/
  galleries/<n>/
    gallery.json            gallery config (hand/Claude-edited)
    objects.json            every object LACMA lists as on view there (pipeline/lacma.py)
    artworks/<slug>.json    authored DRAFT: narration, image picks, sources (Claude writes)
    verified/<slug>.json    VERIFIED record the app reads (pipeline/verify.py + voice.py)
    reports/<slug>.md       verification + fact-check report per artwork
  media/<n>/<slug>/<k>.jpg  downloaded, resized images (+ -thumb.jpg)
  audio/<n>/<slug>.mp3      narration audio
```

## gallery.json

| field | type | notes |
|---|---|---|
| number | string | gallery number, e.g. `"15"` |
| name | string | gallery name as LACMA lists it |
| building | string | e.g. `"David Geffen Galleries"` |
| published | bool | only published galleries are built |
| intro | string | 1–3 sentence introduction (must be supported by sources) |
| order | string[] | slugs of guided artworks, in walking order |
| nearby | `{number}`[] | nearby galleries whose `objects.json` is listed in the app |
| display_name | string | optional; shown instead of `name` (e.g. "Andreas Gursky: Oceans" for LACMA's "Oceans") |
| dont_miss | `{slug: why}` | optional; 1–3 works flagged ★ Don't miss on the gallery page and artwork page, with a one-line reason |
| format | int | optional; 3 (default) or 2 (Gallery 15) |
| tts | `{engine}` | optional; pin a gallery to a voice engine (Gallery 15: piper); `reader: {voice, lang}` sets the second voice for period texts (default Kokoro `bm_george`, `en-gb`) |
| period_text | PeriodText | the gallery opening's "In their own words" (see below); every new gallery should have one |

### PeriodText ("In their own words")

A short primary text from the period, read aloud in a second voice after a spoken docent intro.
Used by `gallery.json` (gallery opening) and by an artwork draft (optional). Checked by `pipeline/period_texts.py`
(also run inside `verify.py`); anything that fails is dropped and logged under "Period texts dropped".

| field | notes |
|---|---|
| title, author, date | the text and who wrote it when, e.g. `"Letter to Josephine"`, `"Napoleon Bonaparte"`, `"1796"` |
| attribution | `documented` \| `attributed` \| `legendary`; anything but documented must be said in `intro` (e.g. "attributed to", "the legend as told by") and shows a badge |
| paragraphs | string[]; the excerpt, **verbatim** from `source_url` (30–320 words). `…` and `[editorial brackets]` split passages; each passage must appear in the fetched source |
| intro | spoken by the docent before the reading (after "In their own words."): what this is, who wrote it, how sure the attribution is, why it belongs here. Its names and years must be in the source or `context_sources` |
| why | optional one line shown under the heading |
| translator, published | translator (if any) and the year this wording was published (needed for public domain: 96+ years ago, i.e. 1930 or earlier in 2026) |
| license, license_url | `Public domain`, or `CC0` / `CC BY` / `CC BY-SA` with a URL. NC/ND or unknown → dropped |
| source_url, source_title | the fetched page that carries this wording (cache/pages) |
| context_sources | optional URLs (fetched) that support the intro, gallery opening only; an artwork uses its own `sources` |
| voice, lang | optional reader voice for this text (Kokoro voice id, e.g. `bf_emma`) |
| hedged | optional tokens the intro deliberately hedges |

Verified copies: artworks keep it as `period_text` (with `words`) and get a track `text`;
the gallery opening is written to `content/galleries/<n>/opening.json` (`{intro, period_text, tracks}`; tracks
`intro` and `text`, audio `audio/<n>/_gallery-intro.mp3` and `_gallery-text.mp3`).

## objects.json (from LACMA, one per gallery)

`{number, name, building, fetched, objects: [Object]}`; each Object:

| field | notes |
|---|---|
| lacma_id | LACMA object ID (`collections.lacma.org/object/<id>`) |
| accession_number | e.g. `M.2011.1` |
| title, artist, artist_bio, date, place_made, medium, dimensions, credit_line, classification, department | copied from the object page |
| curatorial_notes, provenance, bibliography | copied from the object page (used as sources) |
| on_view_building, on_view_gallery | the "On view" location LACMA's page shows |
| location_verified | date (UTC) the on-view location was read from LACMA |
| collection_url | object page URL |
| image | `{url, thumbnail, public_domain, rights, caption}` from LACMA. Only `public_domain: true` images are used |

## artworks/<slug>.json (authored draft)

| field | type | notes |
|---|---|---|
| slug | string | kebab-case, unique across galleries |
| lacma_id | int | must exist in this gallery's `objects.json` (else the artwork is dropped) |
| title | string | short display title |
| confidence | `"well-sourced"` \| `"lightly sourced"` | author's call; verify downgrades to lightly sourced if any fact-check flag remains |
| narration | `{text, image}`[] | paragraphs, 400–650 words total; `image` is an image `id` shown while that paragraph plays |
| look_for | string[] | things to look for up close |
| images | Image[] | 3–6 supporting images (see below) |
| videos | `{title, url, provider, duration?, why}`[] | 0–3 links (YouTube/Vimeo/other); checked, never downloaded; `why` = one-sentence relevance (See more) |
| period_text | PeriodText | optional "In their own words": a primary text by the maker or subject, or a contemporary's account |
| prelude | `{text, image?}`[] | optional "Step back in time", 130–240 words, second person; imagined details framed as such |
| reflection | `{kind, text, image?}`[] | 280–600 words; `kind` ∈ `eye` (Connoisseur's eye), `fact`, `interpretation`, `analysis` |
| listening | `{file, archive?, title, why, start?, max_seconds?, channels?, bitrate?}` | optional; openly licensed audio, transcoded to MP3 (iOS 16 has no Ogg). Commons: `file` = `File:...`. Internet Archive: `archive` = item identifier, `file` = file name in the item; license read from the item's `licenseurl` (PD, CC0, CC BY, CC BY-SA only). Musopen recordings via their Commons or Archive copies |
| theorists, themes | string[] | logged to `journal/generated-log.md` (for continuity, not avoidance) |
| lenses | string[] | 1–2 lenses this object's commentary leans on, from the standard list in `pipeline/journal.py` `LENSES` (form, iconography, materials and making, condition and conservation, provenance, curation and display, …); logged so `journal.py context` can show which lenses have gone unused lately |
| journal_links | string[] | earlier-visit connections used (for the log) |
| sources | string[] | URLs of pages **fetched in this run** (cache/pages); others are dropped |
| hedged | string[] | tokens the author has deliberately hedged in the text (exempt from fact-check flags) |
| related_in_room | `{slug?, title, why}`[] | other works in the same gallery |
| nearby | `{gallery, title, url, why}`[] | works in nearby galleries (LACMA URLs) |

### Image (draft)

`{id, kind, caption, paragraph, ...}` where `kind` is one of:

- `lacma` + `lacma_id`: LACMA image, used only if LACMA marks it public domain
- `commons` + `file` (`File:...`): Wikimedia Commons; license read from Commons' extmetadata; kept only if public domain, CC0, CC BY or CC BY-SA
- `met` + `object_id`: The Met Open Access (isPublicDomain must be true)
- `aic` + `object_id`: Art Institute of Chicago (is_public_domain must be true)

`paragraph` is the index of the narration paragraph the image belongs to. v2 adds `short` (noun phrase:
spoken as "If you look at your screen, you'll see <short>" and shown as **Look: <short>**; default is the
caption up to the first comma) and `why` (one sentence for See more).

Authored module files `content/galleries/<n>/v2-modules*.json` are merged with
`pipeline/merge_modules.py`: `{slug: {sources_add[], prelude[], period_text{}, reflection[], listening{}, theorists[],
themes[], journal_links[], hedged[], images: {id: [short, why]}, videos: {url: why}}}`.

## verified/<slug>.json (what the app reads)

Draft fields, plus:

| field | notes |
|---|---|
| gallery | gallery number |
| lacma | the LACMA object record subset (title, artist, date, medium, dimensions, accession_number, credit_line, collection_url, on_view_gallery, location_verified …) |
| images[] | `{id, src, thumb, caption, paragraph, remote_url, source_url, license, license_url, attribution}`; `src` is a local path |
| sources[] | `{url, title, fetched}` |
| fact_check_flags | tokens (years, names) not found in any cited source |
| words | narration word count |
| audio | `{src, duration, paragraph_starts[], hash, voice}` (narration track, kept for v1 compatibility) |
| narration[i].look | `{image, label}` when the image changes at paragraph *i* (chime + Look line) |
| prelude / reflection | as drafted, with `look` added the same way |
| listening | `{src, duration, title, why, license, license_url, attribution, source_url, recorded, excerpt}` |
| curator_note | format 3 only: `{paragraphs: [{text}], author, year, further_reading, words, source: "LACMA curatorial note", url}`, LACMA's note verbatim (author line, year and Further reading split off and shown separately); null if LACMA has none |
| format | 2 (Gallery 15: narration only) or 3 (curators' note + Beyond the note); from `gallery.json` `format`, default 3 |
| reflection.paragraphs[i].cite | format 3: URL of the fetched source behind an `interpretation` paragraph |
| tracks | `[{id: prelude\|text\|note\|narration\|reflection, label, src, duration, paragraph_starts[], cues: [{t, para, image, label}], hash, voice}]` (voice.py); the app appends listening as a last track |

## Journal files (`journal/`)

- `journal.md`: the user's journal (private, gitignored). Read by every generation run; facts in it are unverified.
- `generated-log.md` (private, gitignored): one `## Generated: Gallery N, Name (date)` entry per run (works, themes, theorists, moves).
- `app-history.json`: merged app exports (private): `{visited: {slug: {title, gallery, at}}, bookmarks[], notes: {slug: {text, updated, title, gallery}}}`.

## Export JSON (app → "Export my history")

`{app: "sunday-at-the-museum", version: 2, exported, visited: [{slug, title, gallery, at}], bookmarks: [slug], notes: {slug: {text, updated, title, gallery}}}`

## site/data/index.json (built)

`{generated, galleries: [{number, name, building, intro, opening: {period_text, tracks}|null, artworks: [{slug, title, maker, date, thumb, confidence, lacma_id}], also: [{title, maker, date, accession, url}], nearby: [{number, name, objects: [...]}]}]}`

## authored.json (optional shortcut)

`content/galleries/<n>/authored.json`: `{gallery: {display_name?, intro?, dont_miss?, period_text?}, artworks: {slug: draft}}`.
`python3 pipeline/write_drafts.py <n> content/galleries/<n>/authored.json` writes each `artworks/<slug>.json`
and sets `gallery.json` `order` (in file order), `published`, `display_name`, `intro` and `dont_miss`.
In a draft, `prelude` is `{paragraphs: [{text, image?}]}`.
