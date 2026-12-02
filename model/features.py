"""Raw events -> weekly features.

Written as plain, loop-based Python on purpose: no pandas, no numpy, no comprehension
tricks. Every function here maps line-for-line to C for the STM32 port
(counters + running sums only; see export_notes.md).

Nine features in four signal groups:
  routine : routine_miss_rate, routine_late_rate, routine_repeat_rate
  voice   : voice_delay_s, voice_hesitation_s
  movement: gait_speed, gait_cv
  night   : night_active_min, night_bed_exits
"""

from model import events as ev

WEEK_SECONDS = 7 * 24 * 3600

# A prompt answered more than this many seconds after it first appeared counts as late.
# Equals the repeat interval: "late" means it needed at least one repeat.
LATE_AFTER_SECONDS = 300

FEATURES = (
    "routine_miss_rate",
    "routine_late_rate",
    "routine_repeat_rate",
    "voice_delay_s",
    "voice_hesitation_s",
    "gait_speed",
    "gait_cv",
    "night_active_min",
    "night_bed_exits",
)

SIGNALS = {
    "routine": ("routine_miss_rate", "routine_late_rate", "routine_repeat_rate"),
    "voice": ("voice_delay_s", "voice_hesitation_s"),
    "movement": ("gait_speed", "gait_cv"),
    "night": ("night_active_min", "night_bed_exits"),
}

# Minimum samples in a week before a feature is trusted. Below this it is None (missing).
MIN_PROMPTS = 5
MIN_VOICE = 3
MIN_GAIT_BOUTS = 5
MIN_NIGHTS = 3


def week_index(time_s, start_s):
    """Which week (0, 1, 2 ...) a timestamp falls in, counting from start_s."""
    if time_s < start_s:
        return -1
    return (time_s - start_s) // WEEK_SECONDS


def split_by_week(events, start_s):
    """Group events into {week_index: [events]}. Events before start_s are dropped."""
    weeks = {}
    for e in events:
        w = week_index(e["time"], start_s)
        if w < 0:
            continue
        if w not in weeks:
            weeks[w] = []
        weeks[w].append(e)
    return weeks


def weekly_features(week_events):
    """Turn one week of events into a dict of the nine features (None when too few samples)."""
    prompts_first = 0      # prompts shown for the first time
    prompts_repeated = 0   # repeat showings
    answered = 0
    answered_late = 0
    missed = 0

    voice_n = 0
    voice_sum = 0.0
    hes_n = 0
    hes_sum = 0.0

    gait_n = 0
    gait_speed_sum = 0.0
    cv_n = 0
    cv_sum = 0.0

    nights = 0
    night_min_sum = 0.0
    bed_exits = 0

    for e in week_events:
        t = e["type"]
        v = e["value"]
        if t == ev.PROMPT_SENT:
            if v == 0:
                prompts_first += 1
            else:
                prompts_repeated += 1
        elif t == ev.PROMPT_ANSWERED:
            answered += 1
            if v > LATE_AFTER_SECONDS:
                answered_late += 1
        elif t == ev.PROMPT_MISSED:
            missed += 1
        elif t == ev.VOICE_REPLY:
            voice_n += 1
            voice_sum += v
        elif t == ev.VOICE_HESITATION:
            hes_n += 1
            hes_sum += v
        elif t == ev.GAIT_SPEED:
            gait_n += 1
            gait_speed_sum += v
        elif t == ev.GAIT_CV:
            cv_n += 1
            cv_sum += v
        elif t == ev.NIGHT_ACTIVE:
            nights += 1
            night_min_sum += v
        elif t == ev.BED_EXIT:
            bed_exits += 1

    out = {}
    for name in FEATURES:
        out[name] = None

    if prompts_first >= MIN_PROMPTS:
        out["routine_miss_rate"] = missed / prompts_first
        out["routine_late_rate"] = answered_late / prompts_first
        out["routine_repeat_rate"] = prompts_repeated / prompts_first
    if voice_n >= MIN_VOICE:
        out["voice_delay_s"] = voice_sum / voice_n
    if hes_n >= MIN_VOICE:
        out["voice_hesitation_s"] = hes_sum / hes_n
    if gait_n >= MIN_GAIT_BOUTS:
        out["gait_speed"] = gait_speed_sum / gait_n
    if cv_n >= MIN_GAIT_BOUTS:
        out["gait_cv"] = cv_sum / cv_n
    if nights >= MIN_NIGHTS:
        out["night_active_min"] = night_min_sum / nights
        out["night_bed_exits"] = bed_exits / nights
    return out


def features_by_week(events, start_s):
    """All weeks for one elder: list of (week_index, features) in week order."""
    weeks = split_by_week(events, start_s)
    keys = sorted(weeks.keys())
    result = []
    for w in keys:
        result.append((w, weekly_features(weeks[w])))
    return result
