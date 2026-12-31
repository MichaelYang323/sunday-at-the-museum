# Run log

## Galleries 17 and 61 (2026-12-31)

Generated: 17 "Japan: Living Landscapes, Flowing Waters" (7 works; 8 records on view, two of them the same Sekka
album) and 61 "Responses to Industrialization" (8 of 100 works on view). Both have a spoken gallery opening and an
"In their own words" text. Voice: Kokoro af_heart 0.92; period texts in bm_george. Fact-check: 0 unresolved flags;
no Beyond the note repeats its note. Don't miss: 17 Kakurei's wave screens, Sekka's under-kimono; 61 Mackintosh
poster, Sullivan elevator screen. Shared thread: Sekka's 1901 visit to Glasgow and Mackintosh's debt to Japan.

**Period texts (all public domain)**
- 17 opening: Kamo no Chomei, Hojoki (1212), tr. Aston (1899). 17 Great Wave: Hokusai's postscript, from Ficke (1915).
- 61 opening: Ruskin, "The Nature of Gothic" (1853). 61 Chaucer: Morris on founding the Kelmscott Press (1902 edition).
- Skipped: Sullivan, "Ornament in Architecture" (no open copy found on an allowed host); Loos, "Ornament and Crime"
  (no public-domain English translation found).

**Data**
- `pipeline/lacma.py` read the "Collections" breadcrumb as the gallery name and dropped about 20 objects that are on
  view in 61; fixed. It now confirms all 100. It also reads "Designed by" and "Architect" as the maker (68 works in 61
  had none).
- Mocha cup (119919): LACMA's Medium field holds an accession-like code, so medium is left blank (not a guided work).
- LACMA's note calls the Sullivan screen "cast-bronze"; its materials line says copper-plated cast iron and wrought
  iron. The guide says so.
- Flowers of One Hundred Worlds: we could not confirm which spread is open; the guide asks the listener to check.

- Wikimedia rate-limited this container's shared address (HTTP 429) for about 40 minutes; all pictures were fetched in
  the end. `verify.py` now falls back to a smaller Wikimedia thumbnail.
- Blacker armchair: LACMA lists the brothers separately, so the page shows only Henry Greene as maker; the title names both.

**No open image of the work itself (comparison pictures and a LACMA link instead)**
- 17: Kogyo, Mountains in Early Spring. 61: Kelmscott Chaucer (LACMA's copy; another copy is shown), Blacker House
  armchair, Kandinsky's Mirror, Loos clock, Hoffmann tea set.
- For the armchair, print, clock and tea set the text relies on LACMA's note, materials and dimensions, and words
  uncertain details as things to look for.

**Sources skipped (not on the network allowlist); candidates to approve later**
- livrepository.liverpool.ac.uk (Neil Jackson, "Found in Translation: Mackintosh, Muthesius and Japan");
  smithsonianmag.com (Greene & Greene); theses.gla.ac.uk; vam.ac.uk; plato.stanford.edu; quod.lib.umich.edu;
  digi.ub.uni-heidelberg.de; ndl.go.jp; artscape.jp; mlit.go.jp; depts.washington.edu. metmuseum.org returned HTTP 429.

**Listening**
- None this run (Debussy's La Mer is an obvious candidate for the Great Wave; an open recording was not looked for).

**Still untested on iOS**
- Playwright's WebKit is not installed in the cloud container, so `scripts/test_ios16.js` was run in Chromium with the
  iPhone X profile and iOS 16 user agent (44 of 44 checks passed). Not tested on a real iPhone.

## Galleries 74 and 43 (2026-12-18), first run with gallery openings and period texts

Generated: 74 "The Power of Objects in West and Central Africa" (8 works, 19 on view) and 43 "Life and Afterlife:
Imagery of Early Egypt" (8 works, 29 on view). Both have a spoken gallery opening and an "In their own words" text.
Voice: Kokoro af_heart 0.92; period texts in bm_george. Fact-check: 0 unresolved flags in all 16 works; no Beyond the
note repeats a 7-word run from its note (reflection "fact" paragraphs that echoed notes were rewritten too).
Don't miss: 74 Gwan mother and child (c. 1279–1395), Kongo ivory scepter; 43 yellow coffin, Fayum portrait.

**Period texts (all public domain)**
- 74 opening: Mungo Park, Travels in the Interior Districts of Africa (1799), the "Mumbo Jumbo" masquerade at Kolor,
  from the 1893 Cassell edition on Project Gutenberg. The intro names it as an outsider's, biased account.
- 43 opening: the Harper's Song "from the tomb of King Antuf" (attributed; Budge, 1914): a song that doubts the afterlife.
- 43 coffin: Book of the Dead ch. 125, declaration of innocence (Budge, 1920). 43 heart scarab: ch. 30B (Budge, 1920).
- No open text found for the shabti spell (ch. 6), Ifa verses, or a Luba or Kongo voice; skipped.

**Data**
- `pipeline/lacma.py` crashed printing an object with no accession number (Halsey's 2026 relief); fixed.
- Gallery 74 includes El Anatsui's Fading Scroll (2007), on view in this room.

**No open image (shown with a LACMA link instead)**
- 74: Fading Scroll, the Kalebwe kifwebe, the Owo horse and rider (and the Luba staff's LACMA photo; a Brooklyn
  Museum staff from Commons is shown instead). 43: Lauren Halsey, Untitled (2026).

**Sources skipped (not on the network allowlist); candidates to approve later**
- direct.mit.edu (African Arts: Hersak on kifwebe; Mary Nooter Roberts, "The King is a Woman").
- escholarship.org (Cooney and Arbuckle MacLeod on 21st Dynasty coffin reuse); repository.upenn.edu (review of
  McNaughton, Secret Sculptures of Komo); journals.openedition.org (Colleyn on Bamana art); ir.library.louisville.edu
  (Reintjes on installing Anatsui); dx.doi.org / mdpi.com (Mainieri on yellow coffins).
  Cooney's coffin argument and Roberts's memory argument are therefore cited through quotations on Wikipedia.
- Allowed and used: Wikipedia, Project Gutenberg, the Art Institute of Chicago (Emily Teeter on shabtis, PDF).

**Unverified or thin**
- Gwan mother and child and the Komo boli: marked "lightly sourced" (Wikipedia only; no Komo or boli article).
- Ifa as "binary": stated only as Wikipedia's wording, framed as an analogy, not a claim about mathematics.

**Listening**
- None this run. No openly licensed recording on Commons or the Internet Archive that clearly fits a Luba, Songye,
  Kongo or Yoruba object; nothing authentic exists for ancient Egypt. Commons has "Ise ifa.webm" (CC BY-SA, Yoruba
  Wikimedians), a video on Ifa divination, not yet reviewed.

**Audio and iOS 16 (iPhone X)**
- `scripts/compat_check.py`: no JS/CSS newer than Safari 16.0.
- `scripts/test_ios16.js` could not run here: Playwright's WebKit is not installed in this container. Ran the same
  script in Chromium with the iPhone X profile and iOS 16 user agent: 30/30 pass. Every page of galleries 74 and 43
  opened with no JavaScript errors; both openings show In their own words. Re-run in WebKit on a Mac when convenient.

## Galleries 38, 57, 58, 78 (2026-12-09), first format-3 run

Generated: 38 "Oceans" (shown as "Andreas Gursky: Oceans", 2 works), 57 "Drawn to Devotion: Piety in Practice"
(6), 58 "Grandeur in Sacred Spaces" (5), 78 "Stonework from Mesoamerica and the Caribbean Coast" (6).
Each work: LACMA's curatorial note read verbatim, then Beyond the note (150–300 words), then a Reflection
(200–330 words). Preludes for 3 works (reliquary bust, Shiva bronze, eccentric flint). Voice: Kokoro af_heart.
Fact-check: 0 unresolved flags in all 19 works. No narration repeats a 7-word run from its note.
Don't miss: 57 La Tour, Fontana; 58 Shiva, Buonafede Nativity; 78 eccentric flint, Akan Suutz' vase;
38 none (only two works, both from one series).

**Data**
- Gallery 38: LACMA's filter name is "Oceans", not the map name; found from object 155863.
  Only 2 objects are confirmed on view there (Gursky's Ocean I and IV).
- Gallery 57: dropped "Virginia da Vezzo, the Artist's Wife, as the Magdalen" (45923); its page lists
  no gallery (lists: Collections).
- Pipeline fix: the default nearby-gallery fallback was Gallery 15's neighbors (16, 18) and was applied to
  every gallery. It is now empty; nearby galleries are added only when asked.

**No open image (shown with a LACMA link instead)**
- Gursky, Ocean I and Ocean IV (in copyright); Lavinia Fontana, Holy Family with Saint Catherine (157849);
  Shiva with Uma and Skanda (30048). The guide tells you to look at the real thing instead.

**Sources skipped (not on the network allowlist, or blocked); candidates to approve later**
- metmuseum.org (Heilbrunn Timeline) returns HTTP 429 to the pipeline, so no Met essays were used.
- philpapers.org: Nánay, "The Macro and the Micro: Andreas Gursky's Aesthetics" (Ocean prints).
- journals.ed.ac.uk: Stemp et al. on Maya eccentrics (CC BY) (eccentric flint).
- bulletin.rijksmuseum.nl: a horse aquamanile article (aquamanile).
- czasopisma.marszalek.com.pl: on Chola bronzes (Shiva).
- degruyter.com: Gunti (Chola bronzes).
  Outside research is therefore mostly Wikipedia, plus LACMA object pages for comparisons in the room.
- Wikipedia "Indo-Portuguese art" and "K'awiil" pages could not be fetched; the Goa ivory is marked
  "partly sourced" and avoids claims about who carved it.

**Unverified or contested**
- Paleotti's Discorso: LACMA's note dates it 1592; Wikipedia gives 1582 (Italian) and 1594 (Latin).
  The guide states Wikipedia's dates as Wikipedia's.
- La Tour's other candlelit Magdalens: Wikipedia contradicts itself on which is in Washington and which in
  New York, so the guide names the cities without assigning them.
- Akan Suutz' vase: only one outside source (Tikal); marked "partly sourced".

**Audio and iOS 16 (iPhone X)**
- Track lengths: curators' notes 1.0–2.3 min, Beyond the note 1.2–1.9 min, reflections 1.3–1.7 min,
  preludes 0.8–0.9 min. A full artwork is about 4–6 minutes.
- `scripts/compat_check.py`: no JS/CSS newer than Safari 16.0. `scripts/test_ios16.js`: 23/23 locally.
  New-gallery check in WebKit (iPhone X): Don't miss stars on 57, 58, 78; note author line and Further
  reading; no-image message on Gursky and Shiva pages; no JavaScript errors.
- Privacy: two reflection sentences that referred to a personal stance from the journal were rewritten
  in neutral terms before commit.

**Fact-check stop list**: added common sentence-opening words (Whether, Keep, Finding, Ignore, Molten,
Stop, Signed, Does, Spend, Crouch, Usually) that were flagged as unsourced names.

## Gallery 15, "Spanish America at the Center of the World"

Run date: 2026-12-06 (Pacific). Locations verified against collections.lacma.org on 2026-12-06.

## Version 2 update (2026-12-09)

Added (nothing in v1 was removed): the journal (`journal/`), and for each artwork a prelude ("Step back in
time"), a reflection with Connoisseur's eye, a Listening track, Look cues with a chime, See more, notes,
and Export my history. There are also three commands: Generate gallery, Update journal and Import history.
All 10 v1 narrations passed verification again and were kept word for word.

**Gallery 15 retrofit**
- Preludes for 6 of 10 works: biombo, Guadalupe, Ildephonsus, batea, Guatemalan furniture, nautilus cup.
  Skipped for the two casta entries, the Albán portrait and the Pasto chest. For those, a "you are there"
  scene would either invent a viewer the sources don't support, or ask you to imagine yourself into a
  racial classification system. The reflection handles them better.
- Reflections for all 10, with each paragraph labeled Connoisseur's eye, Documented, Scholarship or
  Original analysis. Frameworks used are listed in `journal/generated-log.md`.
- Fact-check: 0 unresolved flags in every module (narration, prelude, reflection, image captions, listening).
- Listening: 1 of 10. The biombo has a CC BY-SA 4.0 Commons field recording of Chapultepec
  (Luis Alvaz, 2019), transcoded to MP3.

**Dropped**
- Images: Doré's *Arachne* (batea) and *Barniz de Pasto.jpg* (Pasto chest). Both failed to download from
  Commons (rate limiting, and a file name that could not be confirmed).
- Listening candidates: Internet Archive colonial-music items (no license stated), and a Commons
  recording of a Cristóbal de Morales piece that turned out to be a synthetic "virtual singer" (rejected as filler).
  No suitable licensed recording was found for the other 9 works, so they have no Listening track.
- Claims cut because no fetched source supported them: Quijano described by nationality; Hacking's
  "making up people" phrase; specific content of Kubler's book (rephrased with a hedge); "raised gesso"
  on the Guadalupe (not in LACMA's record); Qing sumptuary details; Antonello Gerbi (no fetchable page).

**Unverified**
- Listening (biombo): the Commons description mentions music in the park, but I could not confirm which
  minutes of the 16-minute recording carry it. The track is labeled as a soundscape, not as music, and it
  adds 16 minutes to Play all for that artwork (skip it with ⏭).
- Journal facts are treated as unverified. Earlier-visit connections in the reflections either rest on
  LACMA pages fetched in this run (tiger-motif trunk 151297, Ryukyu dish 33889, chaopao 226849,
  palledar 284429, Ardabil carpet 15378) or are framed as your own observation.
- Guatemalan furniture and Pasto chest remain "lightly sourced" (author's call, unchanged from v1).

**iOS 16 (iPhone X)**
- `scripts/compat_check.py`: no JS/CSS newer than Safari 16.0.
- `scripts/test_ios16.js` (Playwright WebKit, iPhone X viewport, iOS 16 user agent) passed locally and
  against the live GitHub Pages site on 2026-12-09: 23/23 checks passed locally (including offline
  playback with a byte-range 206 response), and 22/22 passed on https://michaelyang323.github.io/sunday-at-the-museum/
  (the offline check needs a server it can stop, so it runs locally only). No JavaScript errors.
- Playwright's simulated offline mode makes every service-worker response fail in WebKit, even cached
  ones. The test therefore stops a real server instead; offline mode itself works.
- Track lengths: preludes 0.9–1.2 min, narrations 2.6–4.6 min, reflections 2.2–2.9 min.
- Not testable here: real Safari 16; automatic advance to the next track while the screen is locked
  (iOS may pause between tracks; ⏭ on the lock screen continues); iOS dictation in the notes box
  (it is a plain textarea, so the keyboard microphone should work).

**Privacy**
- `journal/journal.md` and `journal/app-history.json` are gitignored because the repository is public.
  They exist only in this session's working copy. Keep your own copy of the journal: a new session will
  need it pasted again ("Update journal" or a full journal paste). `journal/generated-log.md` is also kept local, because it quotes the journal.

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
- Live at https://michaelyang323.github.io/sunday-at-the-museum/ (public repo
  MichaelYang323/sunday-at-the-museum, `gh-pages` branch). The repo holds only museum content and code.

## Artworks with fewer than 3 supporting images
- fontana-holy-family: 0 images survived verification
- goa-ivory-madonna: 2 images survived verification
- la-tour-magdalen: 1 images survived verification
- reliquary-bust: 1 images survived verification
- st-lucy-triptych: 1 images survived verification
- virgin-on-the-moon: 2 images survived verification
- buonafede-nativity: 2 images survived verification
- knight-effigy: 2 images survived verification
- lion-aquamanile: 1 images survived verification
- robbia-gabriel: 2 images survived verification
- shiva-somaskanda: 0 images survived verification

## Fact-check flags (review before trusting)
- la-tour-magdalen: reflection3:Explaining
- la-tour-magdalen: reflection3:Knowing

## 2026-12-21: fixes after the Dec 20 visit
- Curators' notes: LACMA's appended Provenance/Publications lists are now dropped by `verify.split_note` (not shown or voiced). Re-voiced 7 note tracks in galleries 43 and 74 (fayum-portrait, heart-scarab, hekaemsaef-shabti, opening-of-mouth, komo-boli, luba-kibango, owo-elesin). Verified JSON patched directly (cache/ is empty in this container, so a full verify re-run was not done).
- Fading Scroll (74): the guide missed two Unframed posts (unframed.lacma.org/node/102, /node/3843); the 2008 one says the work uses bottle tops "and other discarded material". Not yet worked into the narration: do it at the next rebuild of gallery 74. antiquesandthearts.com is blocked by the network policy.

## Journal
- could not pull the private journal repo: There is no tracking information for the current branch.
Please specify which branch you want to merge with.
See git-pull(1) for details.

    git pull <remote> <branch>

If you wish to set tracking i
