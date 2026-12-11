# Sunday at the Museum

A private audio guide (installable web app) for solo visits to LACMA's David Geffen Galleries.

**Version 2: an intellectual companion.** Each artwork page offers, in order:

1. **Step back in time** (optional prelude, 60–90 s): second person, set in the object's original world.
2. **Narration**: the docent tour. A soft chime and a bold **Look:** line mark the moment an image
   becomes relevant, and the voice says "If you look at your screen, you'll see…".
3. **Reflection** (2–4 min): one or two theoretical frameworks, connections to earlier visits, a
   Connoisseur's eye paragraph, each paragraph labeled Documented / Scholarship / Original analysis.
4. **See more**: every image and video, each with a one-sentence reason it matters, plus license.
5. **Listening** (optional): an openly licensed recording, only where it genuinely helps.

Each module is its own audio track. **Play all** runs straight through; ⏭ or the lock-screen
next-track button skips a module. Also: synced transcript, notes box (typing or iOS dictation),
bookmarks, history, **Export my history**, search, dark mode, offline caching.

Everything is static: no accounts, no server, no API keys, no running cost. Works on iPhone X (iOS 16).

Live site: https://michaelyang323.github.io/sunday-at-the-museum/

## Setup (once)

```bash
python3 -m pip install kokoro-onnx soundfile piper-tts pillow numpy
```

Narration voice for new galleries is Kokoro "Heart" (free, open source, runs offline):

```bash
mkdir -p tools/voices && cd tools/voices && for f in kokoro-v1.0.onnx voices-v1.0.bin; do curl -L -o $f "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/$f"; done
```

Gallery 15 keeps its Piper voice (pinned with `"tts": {"engine": "piper"}` in its `gallery.json`), so
Piper is still needed to re-voice it:

```bash
mkdir -p tools/voices && cd tools/voices && for f in en_US-lessac-high.onnx en_US-lessac-high.onnx.json; do curl -L -o $f "https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/lessac/high/$f"; done
```

`ffmpeg` must be installed. If Kokoro is missing, `voice.py` falls back to Piper and logs it; on a Mac
without Piper it falls back to `say`. To change the voice for one gallery, add e.g.
`"tts": {"engine": "kokoro", "voice": "af_heart", "speed": 0.92}` to its `gallery.json`.

## The journal (long-term memory)

`journal/journal.md` is your cumulative museum journal and the docent specification. The pipeline
reads it before writing any gallery (`--stage journal`). `journal/generated-log.md` records what
each generated gallery used (works, themes, theorists, moves) so later galleries can build on earlier ones.
`journal/app-history.json` holds your imported app history.

Privacy: `journal.md`, `generated-log.md` and `app-history.json` are **not committed** (see `.gitignore`), because the
GitHub repo is public. Keep your own copy of the journal; if this project is opened in a fresh
environment, start with "Update journal" or paste the full journal again.

## Page structure (from Gallery 16 on)

Step back in time (optional) → **Curators' note** (LACMA's own text, read verbatim) → **Beyond the note**
(what one to three outside sources add, and where to look) → Reflection (about 2 minutes; scholars
quoted where possible, the guide's own analysis labeled) → See more → Listening. Objects without a
LACMA note get a full narration instead. Gallery 15 keeps its original structure.

## The three commands (say them to Claude Code in this project)

### "Generate gallery: <number> <name>"

> Generate gallery: 16 Textiles of the Andes

Claude follows `CLAUDE.md`: fetches what LACMA lists as on view, reads the journal, picks highlights,
researches and fetches sources, writes narration, prelude, reflection, image notes and listening,
verifies media, licenses, citations and facts, voices the MP3s, rebuilds `site/`, tests it in
WebKit at iPhone X size, logs the gallery in `journal/generated-log.md`, deploys, and records
problems in `logs/run.md`.

### "Update journal" (then paste new visit notes)

Claude saves the pasted notes to a file and runs:

```bash
python3 pipeline/journal.py update /path/to/notes.md
```

The notes are appended with a dated marker. Existing text is never rewritten (a backup is kept in
`journal/.backups/`). To replace the whole journal with a new full version:

```bash
python3 pipeline/journal.py save /path/to/full-journal.md
```

### "Import history" (then paste the JSON from Export my history)

In the app: ☆ → **Export my history** copies your visits, bookmarks, and notes as JSON. Paste it to
Claude, which saves it to a file and runs:

```bash
python3 pipeline/journal.py import-history /path/to/export.json
```

This merges into `journal/app-history.json` (newest note per artwork wins) and appends notable notes
(five words or more, not already present) to `journal.md` under a dated "Notes from the app" heading.

## Manual pipeline stages

```bash
python3 pipeline/generate.py 16 "Textiles of the Andes" --stage data
```

```bash
python3 pipeline/generate.py 16 "Textiles of the Andes" --stage journal
```

```bash
python3 pipeline/merge_modules.py 16 content/galleries/16/v2-modules.json
```

```bash
python3 pipeline/generate.py 16 "Textiles of the Andes" --stage verify
```

```bash
python3 pipeline/generate.py 16 "Textiles of the Andes" --stage voice
```

```bash
python3 pipeline/generate.py 16 "Textiles of the Andes" --stage build
```

```bash
python3 scripts/compat_check.py
```

```bash
node scripts/test_ios16.js
```

(With no URL it serves `site/` itself and also tests offline mode; give the live URL to test the deployed site.)

```bash
python3 pipeline/generate.py 16 "Textiles of the Andes" --stage log
```

```bash
bash scripts/deploy.sh
```

The WebKit test needs Playwright's WebKit browser and its system libraries (`playwright install
webkit` and `playwright install-deps webkit`). Playwright's WebKit is a current engine, so
`compat_check.py` separately rejects JavaScript and CSS features newer than Safari 16.

## Deploy to GitHub Pages

`scripts/deploy.sh` pushes `site/` to the `gh-pages` branch of `origin`. Pages must be set once to
**Settings → Pages → Deploy from a branch → gh-pages / (root)**.

## On the iPhone

1. Open https://michaelyang323.github.io/sunday-at-the-museum/ in **Safari**.
2. Tap **Share → Add to Home Screen**.
3. On Wi-Fi, open the gallery and tap **Save gallery for offline**.
4. In the museum: tap an artwork, then **Play all**, or tap ▶ next to any section. Audio keeps
   playing when the screen locks; the lock-screen next-track button skips to the next section.
   Tap any transcript paragraph to jump there.
5. If audio stops when the screen locks while using the Home Screen icon, use the site in a normal
   Safari tab instead.

## Layout

See `CLAUDE.md` (conventions) and `docs/schema.md` (content schema).
