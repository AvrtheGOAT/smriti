import pytest

from model import events as ev
from model.baseline import MIN_SPREAD, build_baseline
from model.features import FEATURES, WEEK_SECONDS, features_by_week, split_by_week, weekly_features
from model.flag import FlagTracker, apply_flag_rule, immediate_alert, is_immediate
from model.pipeline import run_weeks
from model.score import RULE_Z_THRESHOLD, Scorer, overall_score, signal_scores, z_scores


def e(t, typ, value, device="band-t"):
    return {"device": device, "time": t, "type": typ, "value": value}


def healthy_week(start=0, voice=2.0, gait=1.0, missed=0, late=0):
    """10 prompts, 5 voice replies, 6 gait bouts, 7 nights."""
    out = []
    for i in range(10):
        out.append(e(start + i, ev.PROMPT_SENT, 0))
        if i < missed:
            out.append(e(start + i, ev.PROMPT_SENT, 1))
            out.append(e(start + i, ev.PROMPT_MISSED, 1))
        elif i < missed + late:
            out.append(e(start + i, ev.PROMPT_SENT, 1))
            out.append(e(start + i, ev.PROMPT_ANSWERED, 400))
        else:
            out.append(e(start + i, ev.PROMPT_ANSWERED, 30))
    for i in range(5):
        out.append(e(start + 100 + i, ev.VOICE_REPLY, voice))
        out.append(e(start + 100 + i, ev.VOICE_HESITATION, 0.5))
    for i in range(6):
        out.append(e(start + 200 + i, ev.GAIT_SPEED, gait))
        out.append(e(start + 200 + i, ev.GAIT_CV, 0.04))
    for i in range(7):
        out.append(e(start + 300 + i, ev.NIGHT_ACTIVE, 20))
    out.append(e(start + 400, ev.BED_EXIT, 1))
    return out


# --- events ------------------------------------------------------------------

def test_validate_event_accepts_good_and_rejects_bad():
    assert ev.validate_event(e(10, ev.FALL, 1)) == []
    assert ev.validate_event({"device": "x", "time": 1, "type": "nope", "value": 1})
    assert ev.validate_event({"device": "x", "time": 1.5, "type": ev.FALL, "value": 1})
    assert ev.validate_event({"device": "x", "time": 1, "type": ev.FALL})


# --- features ----------------------------------------------------------------

def test_weekly_features_routine_rates():
    f = weekly_features(healthy_week(missed=2, late=3))
    assert f["routine_miss_rate"] == pytest.approx(0.2)
    assert f["routine_late_rate"] == pytest.approx(0.3)
    assert f["routine_repeat_rate"] == pytest.approx(0.5)


def test_weekly_features_means():
    f = weekly_features(healthy_week(voice=3.0, gait=0.9))
    assert f["voice_delay_s"] == pytest.approx(3.0)
    assert f["voice_hesitation_s"] == pytest.approx(0.5)
    assert f["gait_speed"] == pytest.approx(0.9)
    assert f["gait_cv"] == pytest.approx(0.04)
    assert f["night_active_min"] == pytest.approx(20)
    assert f["night_bed_exits"] == pytest.approx(1 / 7)


def test_weekly_features_missing_when_too_few_samples():
    f = weekly_features([e(1, ev.GAIT_SPEED, 1.0), e(2, ev.PROMPT_SENT, 0)])
    for name in FEATURES:
        assert f[name] is None


def test_split_by_week_and_order():
    events = healthy_week(0) + healthy_week(2 * WEEK_SECONDS)
    weeks = split_by_week(events, 0)
    assert sorted(weeks) == [0, 2]
    assert [w for w, _ in features_by_week(events, 0)] == [0, 2]
    assert split_by_week([e(5, ev.FALL, 1)], 10) == {}


# --- baseline ----------------------------------------------------------------

def test_baseline_mean_and_spread_floor():
    weeks = [weekly_features(healthy_week()) for _ in range(4)]
    b = build_baseline(weeks)
    g = b["features"]["gait_speed"]
    assert g["mean"] == pytest.approx(1.0)
    # identical weeks have std 0 -> spread uses the floors
    assert g["spread"] == pytest.approx(max(MIN_SPREAD["gait_speed"], 0.1 * 1.0))
    assert g["n"] == 4


def test_baseline_uses_only_first_four_weeks():
    weeks = [weekly_features(healthy_week(gait=1.0)) for _ in range(4)]
    weeks.append(weekly_features(healthy_week(gait=0.1)))
    assert build_baseline(weeks)["features"]["gait_speed"]["mean"] == pytest.approx(1.0)


def test_baseline_feature_none_with_too_few_weeks():
    weeks = [weekly_features(healthy_week())] + [{name: None for name in FEATURES}] * 3
    assert build_baseline(weeks)["features"]["gait_speed"] is None


# --- score -------------------------------------------------------------------

def test_z_scores_are_signed_worse_is_positive():
    base = build_baseline([weekly_features(healthy_week()) for _ in range(4)])
    z = z_scores(weekly_features(healthy_week(voice=4.0, gait=0.7)), base)
    assert z["voice_delay_s"] > 0
    assert z["gait_speed"] > 0  # slower walking is worse -> positive
    s = signal_scores(z)
    assert overall_score(s) == max(v for v in s.values() if v is not None)


def test_fallback_rule_used_without_model(tmp_path):
    scorer = Scorer(model_path=str(tmp_path / "missing.joblib"))
    assert scorer.method == "rule"
    base = build_baseline([weekly_features(healthy_week()) for _ in range(4)])
    same = scorer.score_week(weekly_features(healthy_week()), base)
    assert same["changed"] is False and same["overall"] < RULE_Z_THRESHOLD
    worse = scorer.score_week(weekly_features(healthy_week(voice=5.0, missed=4)), base)
    assert worse["changed"] is True
    assert worse["reasons"] and worse["reasons"][0]["text"]


def test_scoring_is_deterministic():
    base = build_baseline([weekly_features(healthy_week()) for _ in range(4)])
    week = weekly_features(healthy_week(voice=3.3, gait=0.85))
    a = Scorer(use_model=False).score_week(week, base)
    b = Scorer(use_model=False).score_week(week, base)
    assert a == b


# --- flag rule ---------------------------------------------------------------

def test_one_bad_week_is_not_flagged():
    assert apply_flag_rule([False, True, False, False]) == [False, False, False, False]


def test_two_consecutive_weeks_flag():
    assert apply_flag_rule([False, True, True, True, False]) == [False, False, True, True, False]


def test_flag_tracker_matches_batch_rule():
    seq = [True, False, True, True, False, True, True, True]
    t = FlagTracker()
    assert [t.update(c) for c in seq] == apply_flag_rule(seq)


def test_falls_and_sos_are_immediate():
    assert is_immediate(e(1, ev.FALL, 1)) and is_immediate(e(1, ev.SOS, 1))
    assert not is_immediate(e(1, ev.GAIT_SPEED, 1.0))
    alert = immediate_alert(e(99, ev.SOS, 1))
    assert alert["kind"] == "sos" and alert["time"] == 99
    assert immediate_alert(e(1, ev.BED_EXIT, 1)) is None


# --- pipeline ----------------------------------------------------------------

def test_pipeline_bad_week_vs_sustained_change():
    healthy = [(w, weekly_features(healthy_week())) for w in range(4)]
    bad = weekly_features(healthy_week(voice=6.0, missed=5))
    ok = weekly_features(healthy_week())
    one_bad = healthy + [(4, ok), (5, bad), (6, ok), (7, ok)]
    sustained = healthy + [(4, ok), (5, bad), (6, bad), (7, bad)]
    scorer = Scorer(use_model=False)
    r1, _ = run_weeks(one_bad, scorer)
    r2, _ = run_weeks(sustained, scorer)
    assert [r["status"] for r in r1[:4]] == ["baseline"] * 4
    assert not any(r["flagged"] for r in r1)
    assert [r["flagged"] for r in r2[4:]] == [False, False, True, True]
