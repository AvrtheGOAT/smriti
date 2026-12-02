from app.voice.schedule import CLIP_TEXT, default_reminders, device_config, validate_reminders
from simulator.prompts import DEFAULT_REMINDERS, KEYWORDS, band_text


def test_default_reminders_are_valid_and_copied():
    r = default_reminders()
    assert validate_reminders(r) == []
    r[0]["time"] = "00:00"
    assert DEFAULT_REMINDERS[0]["time"] != "00:00"


def test_duplicate_times_and_ids_rejected():
    r = default_reminders()
    r[1]["time"] = r[0]["time"]
    assert validate_reminders(r)
    r = default_reminders()
    r[1]["id"] = r[0]["id"]
    assert validate_reminders(r)


def test_disabled_reminder_may_share_a_time():
    r = default_reminders()
    r[1]["time"] = r[0]["time"]
    r[1]["enabled"] = False
    assert validate_reminders(r) == []


def test_device_config_has_clip_for_every_reminder_and_no_audio_storage():
    cfg = device_config({"_id": "x", "language": "hi", "reminders": default_reminders()})
    assert cfg["prompt"]["store_audio"] is False
    assert cfg["upload"]["raw_events"] is False
    names = {"%s_%s.mp3" % k for k in CLIP_TEXT}
    for r in cfg["reminders"]:
        assert r["clip"] in names and r["band_text"]
    assert [r["time"] for r in cfg["reminders"]] == sorted(r["time"] for r in cfg["reminders"])


def test_keywords_and_band_text():
    assert set(KEYWORDS) == {"yes", "no", "haan", "nahi"}
    assert band_text("medicine", "Morning medicine", "en") == "Medicine?"
    assert band_text("meal", "Lunch", "en") == "Lunch?"
