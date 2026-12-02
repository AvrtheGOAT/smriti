"""Settings from environment variables (and the repo-root .env file, if present).

Every outside service is optional: when its key is missing the matching service runs
as a stub (logs instead of sending, template text instead of an LLM call, ...).
"""

import logging
import os
import secrets

from dotenv import load_dotenv

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
load_dotenv(os.path.join(ROOT, ".env"))

log = logging.getLogger("smriti")


def _env(name, default=None):
    value = os.getenv(name)
    return value if value not in (None, "") else default


def _secret(name):
    value = _env(name)
    if value:
        return value
    log.warning("%s is not set; using a random value for this run (tokens/keys will not survive a restart)", name)
    return secrets.token_urlsafe(32)


class Settings:
    def __init__(self):
        self.mongodb_uri = _env("MONGODB_URI", "mongodb://localhost:27017")
        self.mongodb_db = _env("MONGODB_DB", "smriti")
        self.jwt_secret = _secret("JWT_SECRET")
        self.jwt_hours = int(_env("JWT_HOURS", "12"))
        self.device_key_secret = _secret("DEVICE_KEY_SECRET")
        self.gemini_api_key = _env("GEMINI_API_KEY")
        self.gemini_model = _env("GEMINI_MODEL", "gemini-2.5-flash")
        self.elevenlabs_api_key = _env("ELEVENLABS_API_KEY")
        self.firebase_credentials = _env("FIREBASE_CREDENTIALS")
        self.sms_api_key = _env("SMS_API_KEY")
        self.cors_origins = _env("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")

    def services(self):
        """Which optional services are live vs stubbed (never exposes the keys)."""
        return {
            "llm_summary": "gemini" if self.gemini_api_key else "template stub",
            "voice_clips": "elevenlabs" if self.elevenlabs_api_key else "stub (no clips generated)",
            "push": "firebase" if self.firebase_credentials else "stub (logged)",
            "sms": "configured" if self.sms_api_key else "stub (logged)",
        }


settings = Settings()
