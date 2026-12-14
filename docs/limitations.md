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
- From Gallery 16 on, narration uses Kokoro (voice "Heart"), which sounds clearly more natural than Piper.
  Gallery 15 keeps its Piper audio. Rendering takes about real time (a gallery is roughly an hour).
- macOS `say` is not available in a Linux cloud container, so narration uses Piper (free, offline,
  open-source neural TTS; voice "lessac", high quality). Some Spanish and Nahuatl names
  (Motecuzoma, Zumárraga, Ildephonsus) are pronounced with an English accent.
- Audio is 64 kbps mono MP3 (about 1.5 MB per artwork).
- iOS: audio keeps playing with the screen locked and shows lock-screen controls (Media Session).
  The service worker answers byte-range requests so Safari can play cached audio offline.

**Deployment**
- Deployed from the public repo `MichaelYang323/sunday-at-the-museum` (`gh-pages` branch) to
  GitHub Pages. The repo contains only museum content and code. The journal and app history are
  gitignored because they are personal.

**Version 2 (modules, journal, history)**
- Prelude, narration, reflection and listening are separate MP3 tracks. Play all auto-advances on
  `ended`. With the screen locked, iOS 16 may not start the next track by itself. If it stops, ⏭ on
  the lock screen (Media Session nexttrack) or the app's ⏭ continues.
- The look chime is baked into the narration MP3, so it plays wherever the narration plays.
- Listening draws on Wikimedia Commons and the Internet Archive (Musopen via their copies there). Archive items need an open license field; many have none, and those are skipped. archive.org must be on the network allowlist.
  Recordings are transcoded to MP3 because iOS 16 Safari cannot play Ogg/Opus.
- Tests run in Playwright WebKit with an iOS 16 user agent at iPhone X size. That is a modern WebKit,
  not Safari 16 itself, so `scripts/compat_check.py` also blocks syntax newer than Safari 16.
- Notes live in the phone's localStorage. Clearing Safari website data erases them, so export them now and then.
