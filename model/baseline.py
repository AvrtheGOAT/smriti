"""Personal baseline: mean and spread of each feature over the elder's first 4 weeks.

Loop-based like features.py (ported to C; the baseline is stored in flash).

Spread is the sample standard deviation, with two floors so that a very steady
first month does not make every tiny wobble look like a big change:
  - an absolute floor per feature (MIN_SPREAD)
  - a relative floor: 10% of the baseline mean
"""

from model.features import FEATURES

BASELINE_WEEKS = 4
MIN_WEEKS_PER_FEATURE = 2   # need at least this many valid weeks to trust a feature
RELATIVE_SPREAD_FLOOR = 0.10

MIN_SPREAD = {
    "routine_miss_rate": 0.03,
    "routine_late_rate": 0.03,
    "routine_repeat_rate": 0.05,
    "voice_delay_s": 0.30,
    "voice_hesitation_s": 0.15,
    "gait_speed": 0.03,
    "gait_cv": 0.005,
    "night_active_min": 4.0,
    "night_bed_exits": 0.20,
}


def build_baseline(weekly):
    """Build a baseline from a list of weekly feature dicts (the first BASELINE_WEEKS are used).

    Returns {"weeks": int, "features": {name: {"mean", "spread", "n"} or None}}.
    A feature is None when it had fewer than MIN_WEEKS_PER_FEATURE valid weeks.
    """
    use = weekly[:BASELINE_WEEKS]
    feats = {}
    for name in FEATURES:
        n = 0
        total = 0.0
        for week in use:
            v = week.get(name)
            if v is not None:
                n += 1
                total += v
        if n < MIN_WEEKS_PER_FEATURE:
            feats[name] = None
            continue
        mean = total / n
        sq = 0.0
        for week in use:
            v = week.get(name)
            if v is not None:
                sq += (v - mean) * (v - mean)
        std = (sq / (n - 1)) ** 0.5
        spread = std
        if spread < MIN_SPREAD[name]:
            spread = MIN_SPREAD[name]
        rel = RELATIVE_SPREAD_FLOOR * abs(mean)
        if spread < rel:
            spread = rel
        feats[name] = {"mean": mean, "spread": spread, "n": n}
    return {"weeks": len(use), "features": feats}


def baseline_ready(weekly):
    """True once enough weeks exist to build a baseline."""
    return len(weekly) >= BASELINE_WEEKS
