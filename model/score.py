"""Compare one week with the personal baseline and give a change score.

Two methods, same output shape:
  - "model": a trained GradientBoostingClassifier (model/artifacts/flag_model.joblib)
             gives the probability that this week reflects sustained change.
  - "rule" : fallback used until a model is trained. A week counts as changed when
             any signal's average z-score reaches RULE_Z_THRESHOLD.

z-scores are signed so that a POSITIVE number always means "worse than usual"
(e.g. slower walking gives a positive gait_speed z).

The core maths (z_scores, signal_scores, overall_score) is loop-based for the C port.
"""

import os

from model.features import FEATURES, SIGNALS

DEFAULT_MODEL_PATH = os.path.join(os.path.dirname(__file__), "artifacts", "flag_model.joblib")

# +1: higher value = worse.  -1: lower value = worse.
DIRECTION = {
    "routine_miss_rate": 1,
    "routine_late_rate": 1,
    "routine_repeat_rate": 1,
    "voice_delay_s": 1,
    "voice_hesitation_s": 1,
    "gait_speed": -1,
    "gait_cv": 1,
    "night_active_min": 1,
    "night_bed_exits": 1,
}

RULE_Z_THRESHOLD = 2.0
Z_CLIP = 10.0
REASON_MIN_Z = 1.5
MAX_REASONS = 3

REASON_TEXT = {
    "routine_miss_rate": "missing more reminders than usual",
    "routine_late_rate": "answering reminders later than usual",
    "routine_repeat_rate": "reminders needing to be repeated more often",
    "voice_delay_s": "taking longer to reply in check-ins",
    "voice_hesitation_s": "more hesitation before answering",
    "gait_speed": "walking more slowly",
    "gait_cv": "less steady walking rhythm",
    "night_active_min": "more activity at night",
    "night_bed_exits": "getting up more often at night",
}


def z_scores(week, baseline):
    """Signed z-score per feature (None when the week or the baseline lacks it)."""
    out = {}
    bfeats = baseline["features"]
    for name in FEATURES:
        v = week.get(name)
        b = bfeats.get(name)
        if v is None or b is None:
            out[name] = None
            continue
        z = DIRECTION[name] * (v - b["mean"]) / b["spread"]
        if z > Z_CLIP:
            z = Z_CLIP
        if z < -Z_CLIP:
            z = -Z_CLIP
        out[name] = z
    return out


def signal_scores(z):
    """Average z per signal group (None when no feature in the group is available)."""
    out = {}
    for signal in SIGNALS:
        n = 0
        total = 0.0
        for name in SIGNALS[signal]:
            if z[name] is not None:
                n += 1
                total += z[name]
        out[signal] = total / n if n > 0 else None
    return out


def overall_score(signals):
    """Overall change score: the worst (highest) signal score, never below 0."""
    best = 0.0
    for signal in signals:
        s = signals[signal]
        if s is not None and s > best:
            best = s
    return best


def reasons(z):
    """Plain-language reasons: the features that moved most in the worse direction."""
    picked = []
    for name in FEATURES:
        if z[name] is not None and z[name] >= REASON_MIN_Z:
            picked.append((z[name], name))
    picked.sort(reverse=True)
    out = []
    for value, name in picked[:MAX_REASONS]:
        out.append({"feature": name, "z": round(value, 2), "text": REASON_TEXT[name]})
    return out


def feature_vector(z):
    """Model input: z-scores in FEATURES order, missing -> 0.0 (= 'as usual')."""
    vec = []
    for name in FEATURES:
        vec.append(z[name] if z[name] is not None else 0.0)
    return vec


class Scorer:
    """Scores weeks with the trained model if present, otherwise with the z-score rule."""

    def __init__(self, model_path=DEFAULT_MODEL_PATH, use_model=True, model=None, threshold=0.5):
        self.model = model
        self.threshold = threshold
        self.model_info = None
        if model is None and use_model and model_path and os.path.exists(model_path):
            import joblib  # only needed on the laptop, not on the device

            bundle = joblib.load(model_path)
            if list(bundle.get("features", [])) == list(FEATURES):
                self.model = bundle["model"]
                self.threshold = bundle.get("threshold", 0.5)
                self.model_info = bundle.get("info")

    @property
    def method(self):
        return "model" if self.model is not None else "rule"

    def score_week(self, week, baseline):
        z = z_scores(week, baseline)
        signals = signal_scores(z)
        overall = overall_score(signals)
        result = {
            "z": z,
            "signals": signals,
            "overall": overall,
            "reasons": reasons(z),
            "method": self.method,
            "probability": None,
        }
        if self.model is not None:
            prob = float(self.model.predict_proba([feature_vector(z)])[0][1])
            result["probability"] = prob
            result["changed"] = prob >= self.threshold
        else:
            result["changed"] = overall >= RULE_Z_THRESHOLD
        return result
