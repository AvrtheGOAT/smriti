"""Reminder schedule and prompt settings sent to the home unit.

The home unit stores this config and runs the prompts offline:
  - band screen text per reminder (e.g. "Medicine?")
  - which pre-recorded clip to play (generic per kind + language, so editing a
    time on the dashboard never needs new audio)
  - repeat interval, number of repeats, and the keyword list for press-to-talk
"""

import copy

from simulator.prompts import (DEFAULT_REMINDERS, KEYWORDS, MAX_REPEATS, REPEAT_AFTER_S,
                               band_text)

CLIP_TEXT = {
    ("medicine", "en"): "It is time for your medicine. Press yes, or say yes, when you have taken it.",
    ("medicine", "hi"): "Dawai ka samay ho gaya hai. Dawai lene ke baad haan dabaiye ya haan boliye.",
    ("meal", "en"): "It is time to eat. Press yes, or say yes, once you have had your meal.",
    ("meal", "hi"): "Khane ka samay ho gaya hai. Khana khane ke baad haan dabaiye ya haan boliye.",
    ("checkin", "en"): "Hello! Are you feeling alright today? Hold the talk button and say yes or no.",
    ("checkin", "hi"): "Namaste! Kya aap aaj theek hain? Baat karne ka button dabakar haan ya nahi boliye.",
    ("repeat", "en"): "Just checking again.",
    ("repeat", "hi"): "Ek baar phir puchh rahe hain.",
}


def clip_name(kind, language):
    return "%s_%s.mp3" % (kind, language)


def default_reminders():
    return copy.deepcopy(DEFAULT_REMINDERS)


def validate_reminders(reminders):
    """Return a list of problems (duplicate ids, two reminders at the same minute)."""
    problems = []
    ids, times = set(), set()
    for r in reminders:
        if r["id"] in ids:
            problems.append("duplicate reminder id: " + r["id"])
        ids.add(r["id"])
        if r.get("enabled", True):
            if r["time"] in times:
                problems.append("two reminders at " + r["time"])
            times.add(r["time"])
    return problems


def device_config(elder):
    language = elder.get("language", "en")
    reminders = []
    for r in sorted(elder.get("reminders") or default_reminders(), key=lambda x: x["time"]):
        reminders.append(dict(r, band_text=band_text(r["kind"], r["label"], language),
                              clip=clip_name(r["kind"], language)))
    return {
        "elder_id": elder["_id"],
        "language": language,
        "timezone": "Asia/Kolkata",
        "reminders": reminders,
        "prompt": {
            "repeat_after_s": REPEAT_AFTER_S,
            "max_repeats": MAX_REPEATS,
            "repeat_clip": clip_name("repeat", language),
            "answer_methods": ["button", "voice"],
            "keywords": KEYWORDS,
            "store_audio": False,
        },
        "upload": {"weekly_results_only": True, "raw_events": False},
    }
