"""Flag rule: a flag is raised only when change lasts MIN_CONSECUTIVE_WEEKS or more weeks in a row.

One bad week (a cold, a festival, a family visit) never raises a flag on its own.
Falls and SOS presses never wait: they alert at once.
"""

from model import events as ev

MIN_CONSECUTIVE_WEEKS = 2


def apply_flag_rule(changed_weeks, min_weeks=MIN_CONSECUTIVE_WEEKS):
    """Given a list of booleans (week changed or not), return a list of booleans (flag raised)."""
    flags = []
    streak = 0
    for changed in changed_weeks:
        if changed:
            streak += 1
        else:
            streak = 0
        flags.append(streak >= min_weeks)
    return flags


class FlagTracker:
    """Streaming version of the rule, as it runs on the home unit (one update per week)."""

    def __init__(self, min_weeks=MIN_CONSECUTIVE_WEEKS, streak=0):
        self.min_weeks = min_weeks
        self.streak = streak

    def update(self, changed):
        self.streak = self.streak + 1 if changed else 0
        return self.streak >= self.min_weeks


def is_immediate(event):
    """True for events that skip the 2-week rule (fall, SOS)."""
    return event.get("type") in ev.IMMEDIATE_TYPES


def immediate_alert(event):
    """Build the alert sent straight away for a fall or SOS event (None for other events)."""
    if not is_immediate(event):
        return None
    kind = event["type"]
    text = "Possible fall detected" if kind == ev.FALL else "SOS button pressed"
    return {"kind": kind, "time": event["time"], "device": event["device"], "text": text}
