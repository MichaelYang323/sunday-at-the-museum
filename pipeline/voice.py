"""Generate module MP3s locally (free, offline, no API key).

Engines: Kokoro (default for new galleries; voice af_heart) or Piper (Gallery 15). A gallery can pin its
engine in gallery.json: "tts": {"engine": "piper"} or {"engine": "kokoro", "voice": "af_heart", "speed": 0.92}.
Override for a run with TTS_ENGINE=piper|kokoro.

Usage: python3 pipeline/voice.py <gallery-number> [slug ...]

Each paragraph is synthesised separately so exact paragraph start times can be
stored (the app uses them to change images and highlight the transcript).
Falls back to macOS `say` if Piper is not installed. Skips unchanged text.
"""
import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
import wave

sys.path.insert(0, os.path.dirname(__file__))
from common import CONTENT, ROOT, load, log, save  # noqa: E402

VOICE = os.environ.get("PIPER_VOICE", os.path.join(ROOT, "tools", "voices", "en_US-lessac-high.onnx"))
KOKORO_DIR = os.environ.get("KOKORO_DIR", os.path.join(ROOT, "tools", "voices"))
TTS = {"engine": os.environ.get("TTS_ENGINE", "kokoro"), "voice": "af_heart", "speed": 0.92, "lang": "en-us"}
_kokoro = None
GAP = 0.8  # seconds of silence between paragraphs
LENGTH_SCALE = os.environ.get("PIPER_LENGTH_SCALE", "1.1")  # >1 = slower, calmer docent pace


def speakable(t):
    # Help the TTS with a few common forms
    rep = {"c. ": "circa ", "ca. ": "circa ", "r. ": "reigned ", "—": ", ", "–": " to ", "St. ": "Saint ",
           "17th": "seventeenth", "16th": "sixteenth", "18th": "eighteenth", "19th": "nineteenth"}
    for a, b in rep.items():
        t = t.replace(a, b)
    return t


def kokoro_ready():
    try:
        import kokoro_onnx, soundfile  # noqa: F401
    except ImportError:
        return False
    return all(os.path.exists(os.path.join(KOKORO_DIR, f)) for f in ("kokoro-v1.0.onnx", "voices-v1.0.bin"))


def synth(text, out_wav):
    global _kokoro
    if TTS["engine"] == "kokoro":
        import soundfile as sf
        if _kokoro is None:
            from kokoro_onnx import Kokoro
            _kokoro = Kokoro(os.path.join(KOKORO_DIR, "kokoro-v1.0.onnx"), os.path.join(KOKORO_DIR, "voices-v1.0.bin"))
        samples, sr = _kokoro.create(text, voice=TTS["voice"], speed=float(TTS["speed"]), lang=TTS.get("lang", "en-us"))
        sf.write(out_wav, samples, sr, subtype="PCM_16")
        return
    if shutil.which("piper") and os.path.exists(VOICE):
        subprocess.run(["piper", "-m", VOICE, "-f", out_wav, "--sentence-silence", "0.4", "--length-scale", LENGTH_SCALE],
                       input=text.encode(), check=True, capture_output=True)
    elif shutil.which("say"):
        aiff = out_wav + ".aiff"
        subprocess.run(["say", "-o", aiff, text], check=True)
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", aiff, "-ar", "22050", "-ac", "1", out_wav], check=True)
    else:
        raise RuntimeError("No local TTS found (install piper-tts or run on macOS)")


CHIME = os.path.join(ROOT, "content", "audio", "chime.wav")


def chime_path(rate):
    return CHIME if rate == 22050 else CHIME.replace(".wav", f"-{rate}.wav")


def engine_rate():
    return 24000 if TTS["engine"] == "kokoro" else 22050


def ensure_chime(rate):
    """A soft two-partial bell (C6 + G6, exponential decay), quiet relative to speech."""
    path = chime_path(rate)
    if os.path.exists(path):
        return path
    os.makedirs(os.path.dirname(path), exist_ok=True)
    expr = "0.16*exp(-4.5*t)*sin(2*PI*1046.5*t)+0.08*exp(-6*t)*sin(2*PI*1568*t)"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "lavfi", "-i", f"aevalsrc={expr}:s={rate}:d=0.9",
                    "-ac", "1", "-c:a", "pcm_s16le", path], check=True)
    return path


def look_line(label):
    return f"If you look at your screen, you'll see {label}."


def render(segments, mp3):
    """segments: list of (kind, value) where kind is 'text' (paragraph start), 'say', 'chime'.
    Returns (duration, paragraph_starts, cue_times)."""
    with tempfile.TemporaryDirectory() as td:
        frames, starts, cues, rate, params, t = [], [], [], None, None, 0.0
        for n, seg in enumerate(segments):
            kind, val = seg[0], seg[1]
            if kind == "para":          # marks the start of a paragraph (before its chime/look line)
                starts.append(round(t, 2))
                continue
            if kind == "cue":
                cues.append(round(t, 2))
                continue
            if kind == "chime":
                w = ensure_chime(rate or engine_rate())
            else:
                w = os.path.join(td, f"{n}.wav")
                synth(speakable(val), w)
            with wave.open(w) as f:
                rate = rate or f.getframerate()
                params = params or f.getparams()
                data = f.readframes(f.getnframes())
            frames.append(data)
            t += len(data) / (2 * rate)
            gap = GAP if kind == "text" else (0.25 if kind == "chime" else 0.35)
            frames.append(b"\x00\x00" * int(rate * gap))
            t += gap
        allw = os.path.join(td, "all.wav")
        with wave.open(allw, "wb") as f:
            f.setparams(params)
            for fr in frames:
                f.writeframes(fr)
        os.makedirs(os.path.dirname(mp3), exist_ok=True)
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", allw, "-ac", "1", "-b:a", "64k",
                        "-af", "loudnorm=I=-18:TP=-2", mp3], check=True)
    return round(t, 1), starts, cues


def voice_name():
    return os.path.basename(VOICE) if TTS["engine"] == "piper" else f"kokoro:{TTS['voice']}"


LABELS = {"prelude": "Step back in time", "note": "Curators’ note", "narration": "Narration",
          "reflection": "Reflection"}
KEY = {"note": "curator_note"}  # module id -> field in the verified record


def label(mod, art):
    return "Beyond the note" if mod == "narration" and art.get("curator_note") else LABELS[mod]


def track_segments(mod, art):
    segs = []
    if mod == "note":
        by = art["curator_note"].get("author")
        segs.append(("text", f"{art['title']}. The curators’ note, from LACMA" + (f", by {by}." if by else ".")))
        paras = art["curator_note"]["paragraphs"]
    elif mod == "narration":
        segs.append(("text", "Beyond the note." if art.get("curator_note") else f"{art['title']}."))
        paras = art["narration"]
    else:
        paras = art[mod]["paragraphs"]
    for p in paras:
        segs.append(("para", None))
        if p.get("look"):
            segs += [("cue", None), ("chime", None), ("say", look_line(p["look"]["label"]))]
        segs.append(("text", p["text"]))
    return segs


def run(gallery, slug):
    vp = os.path.join(CONTENT, "galleries", str(gallery), "verified", slug + ".json")
    art = load(vp)
    if not art:
        return
    old = {t["id"]: t for t in art.get("tracks", [])}
    tracks = []
    for mod in ("prelude", "note", "narration", "reflection"):
        if mod != "narration" and not art.get(KEY.get(mod, mod)):
            continue
        segs = track_segments(mod, art)
        voice_key = (VOICE + LENGTH_SCALE) if TTS["engine"] == "piper" else \
            f"kokoro:{TTS['voice']}:{TTS['speed']}"
        h = hashlib.sha1((json.dumps(segs) + voice_key + "chime1").encode()).hexdigest()[:12]
        rel = f"audio/{gallery}/{slug}.mp3" if mod == "narration" else f"audio/{gallery}/{slug}-{mod}.mp3"
        mp3 = os.path.join(ROOT, "content", rel)
        if old.get(mod, {}).get("hash") == h and os.path.exists(mp3):
            tracks.append(old[mod])
            print(f"{slug} {mod}: up to date")
            continue
        dur, starts, cue_t = render(segs, mp3)
        paras = art["narration"] if mod == "narration" else art[KEY.get(mod, mod)]["paragraphs"]
        cues, k = [], 0
        for i, p in enumerate(paras):
            if p.get("look"):
                cues.append({"t": cue_t[k], "para": i, "image": p["look"]["image"], "label": p["look"]["label"]})
                k += 1
        tracks.append({"id": mod, "label": label(mod, art), "src": rel, "duration": dur, "paragraph_starts": starts,
                       "cues": cues, "hash": h, "voice": voice_name()})
        print(f"{slug} {mod}: {rel} {dur / 60:.1f} min, {len(cues)} look cues")
    art["tracks"] = tracks
    n = next(t for t in tracks if t["id"] == "narration")
    art["audio"] = {k: n[k] for k in ("src", "duration", "paragraph_starts", "hash", "voice")}  # v1 compatibility
    save(vp, art)


if __name__ == "__main__":
    g = sys.argv[1]
    gj = load(os.path.join(CONTENT, "galleries", g, "gallery.json")) or {}
    if "TTS_ENGINE" not in os.environ:
        TTS.update(gj.get("tts", {}))
    if TTS["engine"] == "kokoro" and not kokoro_ready():
        log("Audio", f"Gallery {g}: Kokoro not installed (see README); fell back to Piper for this run")
        print("Kokoro not installed; falling back to Piper")
        TTS["engine"] = "piper"
    print(f"Voice: {voice_name()}")
    vdir = os.path.join(CONTENT, "galleries", g, "verified")
    slugs = sys.argv[2:] or [f[:-5] for f in sorted(os.listdir(vdir)) if f.endswith(".json")]
    for s in slugs:
        try:
            run(g, s)
        except Exception as e:  # keep going; log
            log("Audio failures", f"{s}: {e}")
            print(f"{s}: audio FAILED {e}")
