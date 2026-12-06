# Run log: Gallery 15, "Spanish America at the Center of the World"

Run date: 2026-12-06 (Pacific). Locations verified against collections.lacma.org on 2026-12-06.

## Summary
- LACMA lists **38 objects** on view under this gallery name (all in the section
  "Lacquer and Shells in Asia and Latin America"). That is at least 8, so Galleries 16 and 18 were not needed as
  substitutes. They are included as "Nearby galleries" (8 and 25 objects on view, metadata and links only).
- **10 guided artworks** fully done: narration, verification, images, and MP3. The other 28 objects
  appear in the app as "Also on view" with LACMA links (several are also discussed inside the Morlete Ruiz,
  Guatemalan furniture, batea, and nautilus entries).

| Artwork | Accession | Confidence | Words | Images | Videos | Sources | Audio |
|---|---|---|---|---|---|---|---|
| Noble Woman with Her Black Slave | M.2014.89.1 | well-sourced | 543 | 3 | 0 | 6 | 3.5 min |
| Batea (Tray) with Arachne and Athena | M.2010.6 | well-sourced | 445 | 3 | 0 | 5 | 2.9 min |
| Folding Screen with Indian Wedding, Mitote, and Flying Pole | M.2005.54a-d | well-sourced | 501 | 3 | 1 | 3 | 3.3 min |
| From Spaniard and Morisca, Albino Girl | M.2014.223 | well-sourced | 602 | 4 | 0 | 5 | 3.8 min |
| Shell and Tortoiseshell Furniture from Guatemala | M.2009.121a-b | lightly sourced | 485 | 4 | 0 | 9 | 3.1 min |
| Three Casta Paintings by Juan Patricio Morlete Ruiz | M.2011.20.2 | well-sourced | 505 | 4 | 0 | 6 | 3.4 min |
| Nautilus Cup | M.2001.57a-b | well-sourced | 488 | 4 | 0 | 7 | 3.2 min |
| Chest (Cofre) in Barniz de Pasto | M.2008.34 | lightly sourced | 406 | 3 | 1 | 6 | 2.6 min |
| The Imposition of the Chasuble on Saint Ildephonsus | M.2017.85 | well-sourced | 527 | 5 | 0 | 7 | 3.4 min |
| The Virgin of Guadalupe | M.2011.1 | well-sourced | 646 | 5 | 0 | 7 | 4.2 min |

All narrations passed the automated fact-check with **0 unresolved flags** after revision. Flags fixed during
writing included unsupported phrases that were cut or hedged ("Atlantic fleets", "the old prayer that
praises Mary as a mirror, a tower, a star", "more than a century after the fall of his capital", "few
images of the dance are as old as this screen", a dealer "in Mexico", Litany wording, and others). Per-artwork
reports: `content/galleries/15/reports/`.

## Objects without a public-domain LACMA image (shown without an image)
- Footed Tray with Figures in a Landscape and Symbols of Seven Immortals (M.80.109.2)
- Receptacle for Incense Ashes (M.79.174.3)
- Chest (M.90.71.6)
- Cabinet (Contador) (M.2024.98a-c)
- incensario urn (M.2010.115.577)
- Desk (M.2024.155.1)
- Dish (Pan) with Scholars in a Landscape (AC1996.117.1)

## Automated pipeline log (latest verify run)
### Dropped images (unreachable or not open)
- batea-arachne-athena: {"id": "spider", "kind": "commons", "file": "File:Gustave Dor\u00e9 - Dante Alighieri - Purgatorio - Plate 37 (Canto XII - Arachne).jpg", "paragraph": 0}
- biombo-indian-wedding: https://upload.wikimedia.org/wikipedia/commons/thumb/1/13/Danza_de_los_voladores.jpg/500px-Danza_de_los_voladores.jpg failed to download/decode
- pasto-chest: {"id": "pasto", "kind": "commons", "file": "File:Barniz de Pasto.jpg", "paragraph": 1}

## Dropped during this run (earlier verification passes)
- Wikimedia Commons images dropped after rate limiting (HTTP 429) or a non-standard thumbnail size (HTTP 400):
  Gustave Doré's *Arachne* (batea), a Danza de los Voladores photo (second image, biombo),
  *Barniz de Pasto.jpg* (Pasto chest; the file name could not be confirmed).
  Cabrera's *15. Coyote* (Commons) survived and appears only in the image list, not in the narration slideshow.
- Citations dropped because the site refused automated fetches: smarthistory.org (HTTP 403), metmuseum.org
  web pages (HTTP 429), slam.org (connection failed). None of these are cited.
- Video search found no verifiable LACMA video for these works. Two official UNESCO videos (Voladores; Pasto
  varnish) were verified with YouTube oEmbed and linked.

## Limitations found (data, rights, audio, deployment)

**Data**
- LACMA's collection site has no public API documentation. The pipeline uses the same JSON search
  endpoint the collections.lacma.org search page uses (`/api/search`, with `onView` and the `gallery`
  filter), plus one fetch per object page. If LACMA changes that endpoint, `pipeline/lacma.py` needs updating.
- LACMA's pages give gallery *names*, not numbers. The number (15) comes from you; the name
  "Spanish America at the Center of the World" matched 38 on-view objects, and every one of them is
  listed under the sub-section "Lacquer and Shells in Asia and Latin America".
- "On view" is read from LACMA's website on the date shown in each record. Rotations (works on
  paper, textiles) can change without notice.
- LACMA's page for the batea with Arachne shows "M.2010" in its Medium field (a data error on their
  side), so the medium is left blank there.
- Smarthistory, The Met's website and slam.org refused automated fetches (HTTP 403, 429, or
  connection failure), so they are not cited even where search results pointed to them. The Met's
  open-access API worked. The Met's old `/v1/search` endpoint was retired on 2026-10-01; only
  object lookups by ID are used.
- The fact-check is mechanical: every year and capitalised name in a narration must appear in a cited,
  fetched source. It catches invented names and dates. It cannot catch a wrong relationship
  between true facts. Narrations were also checked by hand against the source text while writing.
- The `lightly sourced` marker means the narration rests mainly on LACMA's own record, with few
  independent sources.

**Rights**
- Only images LACMA marks as public domain are used; 7 of the 38 Gallery 15 objects have no
  public-domain image and appear without one (text link to LACMA only).
- Wikimedia Commons images are used only when Commons reports Public domain, CC0, CC BY or CC BY-SA.
  Attribution and license links are shown under each artwork. Commons rate-limited this session
  (HTTP 429), so several chosen Commons images were dropped rather than retried indefinitely.
- Videos are links to official UNESCO uploads on YouTube, checked with YouTube's oEmbed endpoint; nothing is
  downloaded or embedded.

**Audio**
- macOS `say` is not available in a Linux cloud container, so narration uses Piper (free, offline,
  open-source neural TTS; voice "lessac", high quality). Some Spanish and Nahuatl names
  (Motecuzoma, Zumárraga, Ildephonsus) are pronounced with an English accent.
- Audio is 64 kbps mono MP3 (about 1.5 MB per artwork).
- iOS: audio keeps playing with the screen locked and shows lock-screen controls (Media Session).
  The service worker answers byte-range requests so Safari can play cached audio offline.

**Deployment**
- GitHub was not reachable from this session (the GitHub token was invalid and no repository was
  connected), so the site could not be pushed to GitHub Pages here. Everything is committed locally
  and `scripts/deploy.sh` does the push once a repo exists (see README). A private claude.ai page
  was published as a stopgap preview. It plays audio but cannot install to the Home Screen or work
  offline, because service workers are blocked in that viewer.
- GitHub Pages on a private repository needs a paid plan. A public repo is fine: it contains
  only museum content and code, nothing personal.

## Stopgap preview
- Published 2026-12-06T19:36:58Z as a private claude.ai page: https://claude.ai/artifact/JWczwdtQ2mSR3qdeMYbjm5 (online only; that viewer blocks service workers, so no offline mode or Home Screen install).
