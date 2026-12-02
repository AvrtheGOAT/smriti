from model import events as ev
from simulator.generate import Elder, generate_day
from simulator.prompts import DEFAULT_REMINDERS, REPEAT_AFTER_S
from simulator.uploads import reminder_log, vitals_day

START = 1_764_000_000


def test_reminder_log_has_one_line_per_reminder_and_no_audio():
    elder = Elder("t1", "healthy", 5, weeks=4)
    events = generate_day(elder, 3, START)
    log = reminder_log(events, DEFAULT_REMINDERS)
    assert len(log) == len(DEFAULT_REMINDERS)
    assert {x["reminder_id"] for x in log} == {r["id"] for r in DEFAULT_REMINDERS}
    allowed = {"reminder_id", "label", "kind", "due", "status", "reply_s", "method", "answer", "repeats"}
    for x in log:
        assert set(x) == allowed
        if x["status"] == "missed":
            assert x["reply_s"] is None and x["method"] is None
        else:
            assert (x["reply_s"] < REPEAT_AFTER_S) == (x["status"] == "on_time")


def test_reminder_log_due_time_matches_first_prompt():
    elder = Elder("t2", "decline", 9, weeks=30, onset_week=1)
    events = generate_day(elder, 40, START)
    first_shown = {e["meta"]["reminder_id"]: e["time"] for e in events if e["type"] == ev.PROMPT_SENT and e["value"] == 0}
    for x in reminder_log(events, DEFAULT_REMINDERS):
        assert x["due"] == first_shown[x["reminder_id"]]


def test_vitals_are_deterministic_and_in_range():
    elder = Elder("t3", "healthy", 7, weeks=4)
    a, b = vitals_day(elder, 2, START), vitals_day(elder, 2, START)
    assert a == b and len(a) == 144
    assert all(40 <= v["hr"] <= 170 and 88 <= v["spo2"] <= 100 for v in a)
