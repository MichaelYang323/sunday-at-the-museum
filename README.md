# Sunday at the Museum

A private audio guide (installable web app) for solo visits to LACMA's David Geffen Galleries.
Gallery list → artwork thumbnails → artwork page with narrated audio (keeps playing with the
screen locked), synced transcript and images, "Look closely" notes, related works in the room
and nearby galleries, search, bookmarks, history, dark mode, and offline caching.

Everything is static: no accounts, no server, no API keys, no running cost.

## Setup (once)

```bash
python3 -m pip install piper-tts pillow
```

```bash
mkdir -p tools/voices && cd tools/voices && for f in en_US-lessac-high.onnx en_US-lessac-high.onnx.json; do curl -L -o $f "https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/lessac/high/$f"; done
```

`ffmpeg` must be installed. On a Mac without Piper, `voice.py` falls back to `say`.

Deployment needs a GitHub repo with `origin` set and the `gh` CLI logged in (see below).

## Every week: "Generate gallery"

Open the project in Claude Code and say:

> Generate gallery: 16 Textiles of the Andes

Claude follows `CLAUDE.md`. It fetches the objects LACMA lists as on view in that gallery, picks
highlights, researches and fetches sources, writes the narrations, verifies media, licenses,
citations and facts, voices the MP3s, rebuilds `site/`, deploys, and records any problems in
`logs/run.md`.

The mechanical stages can also be run by hand:

```bash
python3 pipeline/generate.py 16 "Textiles of the Andes" --stage data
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
bash scripts/deploy.sh
```

Preview locally:

```bash
cd site && python3 -m http.server 8000
```

## Deploy to GitHub Pages (first time)

```bash
gh repo create sunday-at-the-museum --private --source . --push
```

```bash
bash scripts/deploy.sh
```

Note: GitHub Pages on a **private** repo requires a paid GitHub plan. On a free account, make the
repo public (the content holds nothing personal) or keep the code private and deploy `site/` to
a separate public repo. The script pushes `site/` to the `gh-pages` branch and enables Pages.
The site is then at `https://<your-user>.github.io/sunday-at-the-museum/`.

## On the iPhone

1. Open the site URL in **Safari**.
2. Tap **Share → Add to Home Screen**.
3. Open the app from the Home Screen, open the gallery and tap **Save gallery for offline**,
   or open each artwork once and press Listen, so audio and images are cached.
4. In the museum: tap an artwork, then **Listen**. Audio keeps playing when the screen locks; use the
   lock-screen controls or the in-app ↺15 / speed buttons. Tap any transcript paragraph to jump there.

## Layout

See `CLAUDE.md` (conventions) and `docs/schema.md` (content schema).
