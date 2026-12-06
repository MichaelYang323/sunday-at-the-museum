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
| videos | `{title, url, provider, duration?}`[] | 0–3 links (YouTube/Vimeo/other); checked, never downloaded |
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

`paragraph` is the index of the narration paragraph the image belongs to.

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
| audio | `{src, duration, paragraph_starts[], hash, voice}` (added by voice.py); `paragraph_starts[i]` is the second at which paragraph *i* starts in the MP3 |

## site/data/index.json (built)

`{generated, galleries: [{number, name, building, intro, artworks: [{slug, title, maker, date, thumb, confidence, lacma_id}], also: [{title, maker, date, accession, url}], nearby: [{number, name, objects: [...]}]}]}`
