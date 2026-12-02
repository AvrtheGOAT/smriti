"""What the home unit sends up each day besides the weekly result.

reminder_log(): one line per reminder, built from the prompt events the home unit already keeps
                (answer, answer method and timing only; never audio, never words)
vitals_day():   simulated heart-rate / SpO2 readings from the band, every 10 minutes while worn

Both are deterministic per elder and day, so the seed script and the live home unit agree.
"""

import math
import random

from model import events as ev
from simulator.generate import DAY
from simulator.prompts import MAX_REPEATS, REPEAT_AFTER_S

VITALS_STEP_S = 600


def reminder_log(events, reminders):
    """Prompt events -> reminder log entries (see app.schemas.ReminderLogEntry)."""
    by_id = {r["id"]: r for r in reminders}
    out = []
    for e in events:
        meta = e.get("meta") or {}
        rid = meta.get("reminder_id")
        if not rid or e["type"] not in (ev.PROMPT_ANSWERED, ev.PROMPT_MISSED):
            continue
        rem = by_id.get(rid, {})
        entry = {"reminder_id": rid, "label": rem.get("label", rid)[:40], "kind": meta.get("kind", rem.get("kind", "checkin"))}
        if e["type"] == ev.PROMPT_ANSWERED:
            delay = float(e["value"])
            entry.update(due=int(e["time"] - round(delay)), status="on_time" if delay < REPEAT_AFTER_S else "late",
                         reply_s=round(delay, 1), method=meta.get("method"), answer=meta.get("answer"),
                         repeats=min(MAX_REPEATS, int(delay // REPEAT_AFTER_S)))
        else:
            entry.update(due=int(e["time"] - (MAX_REPEATS + 1) * REPEAT_AFTER_S), status="missed",
                         reply_s=None, method=None, answer=None, repeats=MAX_REPEATS)
        out.append(entry)
    out.sort(key=lambda x: x["due"])
    return out


def vitals_day(elder, day, start_s):
    """Band readings for one day: [{time, hr, spo2}]. Empty on days the band was not worn."""
    rng = random.Random(elder.seed * 7919 + day * 31 + 17)
    if elder.noisy and rng.random() < 0.15:
        return []
    hr_rest = 58 + (elder.seed * 7) % 17          # each person has their own resting rate
    spo2_base = 96.2 + ((elder.seed * 13) % 10) / 10.0
    day_start = start_s + day * DAY
    out = []
    walk = 0.0
    for i in range(DAY // VITALS_STEP_S):
        t = day_start + i * VITALS_STEP_S
        hour = (i * VITALS_STEP_S) / 3600.0
        asleep = hour < 6 or hour >= 22.5
        # daily rhythm: lower asleep, higher in the late morning and early evening
        rhythm = -6 if asleep else 6 + 4 * math.sin((hour - 9) / 12 * math.pi)
        walk = 0.8 * walk + rng.gauss(0, 2.2)
        active = (not asleep) and rng.random() < 0.06
        hr = hr_rest + rhythm + walk + (rng.uniform(12, 28) if active else 0) + rng.gauss(0, 2)
        spo2 = spo2_base - (0.8 if asleep else 0) + rng.gauss(0, 0.6)
        if asleep and rng.random() < 0.01:
            spo2 -= rng.uniform(2, 4)  # brief dip at night
        out.append({"time": t, "hr": int(round(min(170, max(42, hr)))), "spo2": int(round(min(100, max(88, spo2))))})
    return out
