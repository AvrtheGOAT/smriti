"""Development stand-in for the on-device model (the real one runs on the home unit)."""

import json
import os

from fastapi import APIRouter, Depends, HTTPException

from app.schemas import BaselineIn, ScoreIn
from app.security import current_user
from model.baseline import BASELINE_WEEKS, build_baseline
from model.features import FEATURES, SIGNALS
from model.score import DEFAULT_MODEL_PATH, Scorer

router = APIRouter(prefix="/model", tags=["model (dev stand-in)"])
_scorer = None


def scorer():
    global _scorer
    if _scorer is None:
        _scorer = Scorer()
    return _scorer


@router.post("/baseline")
async def baseline(body: BaselineIn, user=Depends(current_user)):
    if len(body.weeks) < BASELINE_WEEKS:
        raise HTTPException(422, "Need %d weeks of features to build a baseline" % BASELINE_WEEKS)
    return build_baseline(body.weeks)


@router.post("/score")
async def score(body: ScoreIn, user=Depends(current_user)):
    if "features" not in body.baseline:
        raise HTTPException(422, "baseline must be the object returned by /model/baseline")
    return scorer().score_week(body.week, body.baseline)


@router.get("/info")
async def info(user=Depends(current_user)):
    s = scorer()
    info_path = os.path.splitext(DEFAULT_MODEL_PATH)[0] + "_info.json"
    details = None
    if s.method == "model" and os.path.exists(info_path):
        with open(info_path, encoding="utf-8") as f:
            details = json.load(f)
    return {"method": s.method, "threshold": s.threshold, "features": list(FEATURES),
            "signals": {k: list(v) for k, v in SIGNALS.items()}, "baseline_weeks": BASELINE_WEEKS,
            "flag_rule": "2 consecutive changed weeks", "training": details}
