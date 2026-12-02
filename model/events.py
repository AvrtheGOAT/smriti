"""Shared event format, used by the band, Wear OS, Health Connect and the home unit.

Every event is a flat record:  {"device": str, "time": int, "type": str, "value": float}
  device : device id, e.g. "band-e01" or "home-e01"
  time   : unix time in whole seconds (UTC)
  type   : one of the EVENT_TYPES below
  value  : one number; its meaning depends on the type (see comments)

An optional "meta" dict may ride along (e.g. which reminder, which answer method).
The feature code never reads "meta", so the on-device C port can drop it.

No audio, no transcript and no free text is ever part of an event.
"""

# --- routine (reminder prompts) -------------------------------------------
PROMPT_SENT = "prompt_sent"          # value: repeat number (0 = first time shown)
PROMPT_ANSWERED = "prompt_answered"  # value: seconds from first prompt to answer
PROMPT_MISSED = "prompt_missed"      # value: number of repeats played before giving up

# --- voice (press-to-talk replies; timing only) ----------------------------
VOICE_REPLY = "voice_reply"            # value: seconds from prompt to recognised keyword
VOICE_HESITATION = "voice_hesitation"  # value: seconds from talk-button press to keyword

# --- movement (band) -------------------------------------------------------
GAIT_SPEED = "gait_speed"  # value: metres/second for one walking bout
GAIT_CV = "gait_cv"        # value: stride-time coefficient of variation for one bout
STEPS = "steps"            # value: steps in one day (context only, not a decline feature)

# --- night (22:00-06:00) ---------------------------------------------------
NIGHT_ACTIVE = "night_active_min"  # value: active minutes in one night
BED_EXIT = "bed_exit"              # value: 1 per time the person got out of bed

# --- immediate alerts (skip the 2-week rule) --------------------------------
FALL = "fall"  # value: 1
SOS = "sos"    # value: 1

# --- housekeeping ----------------------------------------------------------
HEARTBEAT = "heartbeat"  # value: battery percent

IMMEDIATE_TYPES = (FALL, SOS)

EVENT_TYPES = (
    PROMPT_SENT, PROMPT_ANSWERED, PROMPT_MISSED,
    VOICE_REPLY, VOICE_HESITATION,
    GAIT_SPEED, GAIT_CV, STEPS,
    NIGHT_ACTIVE, BED_EXIT,
    FALL, SOS, HEARTBEAT,
)

REQUIRED_FIELDS = ("device", "time", "type", "value")


def validate_event(event):
    """Return a list of problems with one event (empty list = valid)."""
    problems = []
    for field in REQUIRED_FIELDS:
        if field not in event:
            problems.append("missing field: " + field)
    if problems:
        return problems
    if not isinstance(event["device"], str) or not event["device"]:
        problems.append("device must be a non-empty string")
    if isinstance(event["time"], bool) or not isinstance(event["time"], int) or event["time"] < 0:
        problems.append("time must be a non-negative integer (unix seconds)")
    if event["type"] not in EVENT_TYPES:
        problems.append("unknown type: " + str(event["type"]))
    if isinstance(event["value"], bool) or not isinstance(event["value"], (int, float)):
        problems.append("value must be a number")
    return problems
