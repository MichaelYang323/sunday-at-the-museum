"""Generate narration MP3s locally with Piper TTS (free, offline, no API key).

Usage: python3 pipeline/voice.py <gallery-number> [slug ...]

Each paragraph is synthesised separately so exact paragraph start times can be
stored (the app uses them to change images and highlight the transcript).
Falls back to macOS `say` if Piper is not installed. Skips unchanged text.
"""
import hashlib
import os
import shutil
import subprocess
import sys
import tempfile
import wave

sys.path.insert(0, os.path.dirname(__file__))
from common import CONTENT, ROOT, load, log, save  # noqa: E402

VOICE = os.environ.get("PIPER_VOICE", os.path.join(ROOT, "tools", "voices", "en_US-lessac-high.onnx"))
GAP = 0.8  # seconds of silence between paragraphs
LENGTH_SCALE = os.environ.get("PIPER_LENGTH_SCALE", "1.1")  # >1 = slower, calmer docent pace


def speakable(t):
    # Help the TTS with a few common forms
    rep = {"c. ": "circa ", "ca. ": "circa ", "r. ": "reigned ", "—": ", ", "–": " to ", "St. ": "Saint ",
           "17th": "seventeenth", "16th": "sixteenth", "18th": "eighteenth", "19th": "nineteenth"}
    for a, b in rep.items():
        t = t.replace(a, b)
    return t


def synth(text, out_wav):
    if shutil.which("piper") and os.path.exists(VOICE):
        subprocess.run(["piper", "-m", VOICE, "-f", out_wav, "--sentence-silence", "0.4", "--length-scale", LENGTH_SCALE],
                       input=text.encode(), check=True, capture_output=True)
    elif shutil.which("say"):
        aiff = out_wav + ".aiff"
        subprocess.run(["say", "-o", aiff, text], check=True)
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", aiff, "-ar", "22050", "-ac", "1", out_wav], check=True)
    else:
        raise RuntimeError("No local TTS found (install piper-tts or run on macOS)")


def run(gallery, slug):
    vp = os.path.join(CONTENT, "galleries", str(gallery), "verified", slug + ".json")
    art = load(vp)
    if not art:
        return
    paras = [speakable(p["text"]) for p in art["narration"]]
    intro = f"{art['title']}."
    h = hashlib.sha1(("\n".join([intro] + paras) + VOICE + LENGTH_SCALE).encode()).hexdigest()[:12]
    rel = f"audio/{gallery}/{slug}.mp3"
    mp3 = os.path.join(ROOT, "content", rel)
    if art.get("audio", {}).get("hash") == h and os.path.exists(mp3):
        print(f"{slug}: audio up to date")
        return
    with tempfile.TemporaryDirectory() as td:
        frames, starts, rate, t = [], [], None, 0.0
        for i, text in enumerate([intro] + paras):
            w = os.path.join(td, f"{i}.wav")
            synth(text, w)
            with wave.open(w) as f:
                rate = f.getframerate()
                params = f.getparams()
                data = f.readframes(f.getnframes())
            if i > 0:
                starts.append(round(t, 2))
            frames.append(data)
            t += len(data) / (2 * rate)
            gap = b"\x00\x00" * int(rate * GAP)
            frames.append(gap)
            t += GAP
        allw = os.path.join(td, "all.wav")
        with wave.open(allw, "wb") as f:
            f.setparams(params)
            for fr in frames:
                f.writeframes(fr)
        os.makedirs(os.path.dirname(mp3), exist_ok=True)
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", allw, "-ac", "1", "-b:a", "64k",
                        "-af", "loudnorm=I=-18:TP=-2", mp3], check=True)
    art["audio"] = {"src": rel, "duration": round(t, 1), "paragraph_starts": starts, "hash": h,
                    "voice": os.path.basename(VOICE)}
    save(vp, art)
    print(f"{slug}: {rel} {t / 60:.1f} min")


if __name__ == "__main__":
    g = sys.argv[1]
    vdir = os.path.join(CONTENT, "galleries", g, "verified")
    slugs = sys.argv[2:] or [f[:-5] for f in sorted(os.listdir(vdir)) if f.endswith(".json")]
    for s in slugs:
        try:
            run(g, s)
        except Exception as e:  # keep going; log
            log("Audio failures", f"{s}: {e}")
            print(f"{s}: audio FAILED {e}")
