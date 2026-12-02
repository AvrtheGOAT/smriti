from model import events as ev
from model.features import features_by_week
from model.pipeline import run_elder
from model.score import Scorer
from simulator.generate import Elder, generate_elder
from simulator.prompts import MAX_REPEATS, REPEAT_AFTER_S, run_prompt

START = 1_700_000_000


def test_events_are_valid_and_sorted():
    events = generate_elder(Elder("t1", "healthy", 3, weeks=2), START)
    assert events
    for e in events:
        assert ev.validate_event({k: e[k] for k in ("device", "time", "type", "value")}) == []
    times = [e["time"] for e in events]
    assert times == sorted(times)


def test_generation_is_deterministic():
    a = generate_elder(Elder("t1", "decline", 5, weeks=3, onset_week=1), START)
    b = generate_elder(Elder("t1", "decline", 5, weeks=3, onset_week=1), START)
    assert a == b


def test_no_audio_or_text_in_events():
    allowed_meta = {"reminder_id", "kind", "answer", "method", "keyword"}
    for e in generate_elder(Elder("t2", "healthy", 9, weeks=1), START):
        assert set(e) <= {"device", "time", "type", "value", "meta"}
        assert set(e.get("meta", {})) <= allowed_meta


def test_unanswered_prompt_repeats_then_missed():
    rem = {"id": "x", "kind": "medicine", "label": "Medicine"}
    out = run_prompt(100, rem, lambda showing: None, "band", "home")
    sent = [e for e in out if e["type"] == ev.PROMPT_SENT]
    assert [e["value"] for e in sent] == list(range(MAX_REPEATS + 1))
    assert sent[1]["time"] - sent[0]["time"] == REPEAT_AFTER_S
    assert out[-1]["type"] == ev.PROMPT_MISSED


def test_answer_on_second_showing_is_late():
    rem = {"id": "x", "kind": "medicine", "label": "Medicine"}
    reply = {"after_s": 30, "method": "button", "answer": "yes"}
    out = run_prompt(0, rem, lambda s: None if s == 0 else reply, "band", "home")
    ans = [e for e in out if e["type"] == ev.PROMPT_ANSWERED][0]
    assert ans["value"] == REPEAT_AFTER_S + 30
    assert ans["meta"]["method"] == "button"


def test_bad_week_is_not_flagged_but_decline_is():
    scorer = Scorer(use_model=False)
    flagged_bad = 0
    for seed in range(6):
        e = Elder("b%d" % seed, "bad_week", seed, weeks=16, bad_week=8)
        results, _ = run_elder(generate_elder(e, START), START, scorer)
        flagged_bad += any(r["flagged"] for r in results)
    assert flagged_bad == 0

    caught = 0
    for seed in range(6):
        e = Elder("d%d" % seed, "decline", 100 + seed, weeks=22, onset_week=6)
        results, _ = run_elder(generate_elder(e, START), START, scorer)
        caught += any(r["flagged"] and r["week_index"] >= 6 for r in results)
    assert caught >= 4


def test_weekly_features_present_for_healthy_elder():
    weeks = features_by_week(generate_elder(Elder("h", "healthy", 1, weeks=3), START), START)
    assert len(weeks) >= 3
    feats = weeks[0][1]
    assert all(v is not None for v in feats.values())
