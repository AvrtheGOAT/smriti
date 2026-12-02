"""Prompt logic of the home unit: show a reminder, wait, repeat, then count it as missed.

Shared by the CSV generator and the live home unit so both behave the same.

Flow for one reminder (e.g. "Medicine?"):
  1. Band screen shows the prompt; home unit plays the pre-recorded Hindi/English clip.
  2. Elder answers with the yes/no buttons, or holds press-to-talk and says
     yes / no / haan / nahi (small on-device keyword model; audio never stored or sent).
  3. No answer within REPEAT_AFTER_S -> show and play again (up to MAX_REPEATS times).
  4. Still no answer -> prompt_missed.

Only the answer, the answer method and the reply delay are kept.
"""

from model import events as ev

REPEAT_AFTER_S = 300   # 5 minutes between showings (matches features.LATE_AFTER_SECONDS)
MAX_REPEATS = 2

DEFAULT_REMINDERS = [
    {"id": "med-am", "kind": "medicine", "label": "Morning medicine", "time": "08:00", "enabled": True},
    {"id": "breakfast", "kind": "meal", "label": "Breakfast", "time": "08:30", "enabled": True},
    {"id": "checkin-am", "kind": "checkin", "label": "Morning check-in", "time": "10:00", "enabled": True},
    {"id": "lunch", "kind": "meal", "label": "Lunch", "time": "13:00", "enabled": True},
    {"id": "med-pm", "kind": "medicine", "label": "Afternoon medicine", "time": "14:00", "enabled": True},
    {"id": "checkin-pm", "kind": "checkin", "label": "Evening check-in", "time": "18:00", "enabled": True},
    {"id": "dinner", "kind": "meal", "label": "Dinner", "time": "20:00", "enabled": True},
    {"id": "med-night", "kind": "medicine", "label": "Night medicine", "time": "21:00", "enabled": True},
]

KEYWORDS = {"yes": "yes", "haan": "yes", "no": "no", "nahi": "no"}

PROMPT_TEXT = {
    "medicine": {"en": "Medicine?", "hi": "Dawai li?"},
    "meal": {"en": "{label}?", "hi": "Khana khaya?"},
    "checkin": {"en": "How are you?", "hi": "Aap theek hain?"},
}


def band_text(kind, label, language="en"):
    """Short text for the band screen."""
    template = PROMPT_TEXT.get(kind, {}).get(language) or (label + "?")
    return template.replace("{label}", label)


def run_prompt(t0, reminder, responder, band_device, home_device):
    """Simulate one reminder from first showing to answer/miss. Returns a list of events.

    responder(showing_index) -> None (no answer this showing) or a dict:
        {"after_s": seconds after this showing, "method": "button"|"voice",
         "answer": "yes"|"no", "keyword": e.g. "haan", "hesitation_s": float}
    """
    out = []
    meta_base = {"reminder_id": reminder["id"], "kind": reminder["kind"]}
    for showing in range(MAX_REPEATS + 1):
        shown_at = t0 + showing * REPEAT_AFTER_S
        out.append({"device": home_device, "time": shown_at, "type": ev.PROMPT_SENT,
                    "value": showing, "meta": dict(meta_base)})
        reply = responder(showing)
        if reply is None or reply["after_s"] >= REPEAT_AFTER_S:
            continue
        answered_at = shown_at + int(round(reply["after_s"]))
        delay = answered_at - t0
        meta = dict(meta_base, answer=reply["answer"], method=reply["method"])
        if reply["method"] == "voice":
            meta["keyword"] = reply.get("keyword", reply["answer"])
            out.append({"device": home_device, "time": answered_at, "type": ev.VOICE_REPLY,
                        "value": round(reply["after_s"], 2)})
            out.append({"device": home_device, "time": answered_at, "type": ev.VOICE_HESITATION,
                        "value": round(reply["hesitation_s"], 2)})
            device = home_device
        else:
            device = band_device
        out.append({"device": device, "time": answered_at, "type": ev.PROMPT_ANSWERED,
                    "value": delay, "meta": meta})
        return out
    out.append({"device": home_device, "time": t0 + (MAX_REPEATS + 1) * REPEAT_AFTER_S,
                "type": ev.PROMPT_MISSED, "value": MAX_REPEATS, "meta": dict(meta_base)})
    return out
