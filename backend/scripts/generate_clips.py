"""Pre-generate the reminder voice clips with ElevenLabs (run once; clips are stored on the home unit).

    .venv\\Scripts\\python backend\\scripts\\generate_clips.py
    .venv\\Scripts\\python backend\\scripts\\generate_clips.py --force     # regenerate existing files

Skipped (exit 0) when ELEVENLABS_API_KEY is not set. ElevenLabs is a paid service beyond
its free tier: check your plan's character quota first (about 1,000 characters in total here).

Clips are generic per kind and language (medicine_en.mp3, meal_hi.mp3, checkin_en.mp3,
repeat_hi.mp3 ...), so changing reminder times on the dashboard never needs new audio.
Output: backend/audio/
"""

import argparse
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.join(ROOT, "backend"))

import httpx  # noqa: E402

from app.config import settings  # noqa: E402
from app.voice.schedule import CLIP_TEXT, clip_name  # noqa: E402

OUT_DIR = os.path.join(ROOT, "backend", "audio")
DEFAULT_VOICE_ID = "21m00Tcm4TlvDq8ikWAM"  # an ElevenLabs premade voice; set ELEVENLABS_VOICE_ID to change


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--force", action="store_true")
    args = ap.parse_args(argv)

    if not settings.elevenlabs_api_key:
        print("ELEVENLABS_API_KEY not set: skipping clip generation (the simulator does not need audio).")
        print("Clips that would be generated:")
        for (kind, lang), text in CLIP_TEXT.items():
            print("  %-16s %s" % (clip_name(kind, lang), text))
        return 0

    voice_id = os.getenv("ELEVENLABS_VOICE_ID") or DEFAULT_VOICE_ID
    os.makedirs(OUT_DIR, exist_ok=True)
    url = "https://api.elevenlabs.io/v1/text-to-speech/" + voice_id
    with httpx.Client(timeout=60) as client:
        for (kind, lang), text in CLIP_TEXT.items():
            path = os.path.join(OUT_DIR, clip_name(kind, lang))
            if os.path.exists(path) and not args.force:
                print("exists ", os.path.basename(path))
                continue
            resp = client.post(url, headers={"xi-api-key": settings.elevenlabs_api_key, "accept": "audio/mpeg"},
                               json={"text": text, "model_id": "eleven_multilingual_v2"})
            if resp.status_code != 200:
                print("failed ", os.path.basename(path), resp.status_code)
                continue
            with open(path, "wb") as f:
                f.write(resp.content)
            print("wrote  ", os.path.basename(path))
    return 0


if __name__ == "__main__":
    sys.exit(main())
