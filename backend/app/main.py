"""Smriti backend (FastAPI). Run from the repo root:

    .venv\\Scripts\\python -m uvicorn app.main:app --app-dir backend --reload

API docs at http://localhost:8000/docs
"""

import logging
import os
import sys
from contextlib import asynccontextmanager

# make the repo root importable (model/, simulator/)
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from fastapi import FastAPI  # noqa: E402
from fastapi.middleware.cors import CORSMiddleware  # noqa: E402

from app import db  # noqa: E402
from app.config import settings  # noqa: E402
from app.routes import auth, daily, device, model_dev, people  # noqa: E402

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")


@asynccontextmanager
async def lifespan(app):
    db.connect()
    await db.ensure_indexes()
    logging.getLogger("smriti").info("services: %s", settings.services())
    yield
    db.close()


app = FastAPI(
    title="Smriti API",
    version="0.1.0",
    description="Passive early-warning system for cognitive decline. Smriti never diagnoses; "
                "it flags sustained change from a person's own baseline. Devices upload weekly results, a daily "
                "reminder log (answer and timing only) and band heart-rate/SpO2 readings; raw motion, night and "
                "voice events stay on the home unit, and audio is never recorded or uploaded.",
    lifespan=lifespan,
)
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins, allow_credentials=True,
                   allow_methods=["*"], allow_headers=["*"])

for r in (auth.router, people.router, daily.router, device.router, model_dev.router):
    app.include_router(r)


@app.get("/health", tags=["meta"])
async def health():
    await db.get_db().command("ping")
    return {"ok": True, "services": settings.services()}
