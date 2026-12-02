"""Full on-device pipeline for one elder: weekly features -> baseline -> score -> 2-week flag.

This is exactly what the home unit runs once a week. Only the returned weekly
results (scores, flag, reasons) leave the home from this pipeline; the raw events it reads never do.
"""

from model.baseline import BASELINE_WEEKS, build_baseline
from model.features import WEEK_SECONDS, features_by_week
from model.flag import FlagTracker


def round_or_none(x, digits=3):
    return None if x is None else round(x, digits)


def run_weeks(weekly, scorer, start_s=0):
    """weekly: list of (week_index, features) in order. Returns one result dict per week."""
    results = []
    baseline = None
    tracker = FlagTracker()
    for position, (week, feats) in enumerate(weekly):
        item = {
            "week_index": int(week),
            "week_start": int(start_s + week * WEEK_SECONDS),
        }
        if position < BASELINE_WEEKS:
            item.update({
                "status": "baseline",
                "signals": None,
                "overall": None,
                "changed": False,
                "flagged": False,
                "reasons": [],
                "method": None,
                "probability": None,
            })
            results.append(item)
            if position == BASELINE_WEEKS - 1:
                baseline = build_baseline([f for _, f in weekly[:BASELINE_WEEKS]])
            continue
        scored = scorer.score_week(feats, baseline)
        flagged = tracker.update(scored["changed"])
        signals = {}
        for name, value in scored["signals"].items():
            signals[name] = round_or_none(value)
        item.update({
            "status": "scored",
            "signals": signals,
            "overall": round(scored["overall"], 3),
            "changed": bool(scored["changed"]),
            "flagged": bool(flagged),
            "reasons": scored["reasons"],
            "method": scored["method"],
            "probability": round_or_none(scored["probability"]),
        })
        results.append(item)
    return results, baseline


def run_elder(events, start_s, scorer):
    """Convenience: raw events for one elder -> (weekly results, baseline)."""
    return run_weeks(features_by_week(events, start_s), scorer, start_s)
