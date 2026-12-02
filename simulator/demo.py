"""Demo elders shared by the seed script and the live home-unit simulator.

These are fictional people. Their data is fully simulated.
"""

import os

from simulator.generate import Elder

HISTORY_WEEKS = 26
STATE_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "output", "demo_state.json")

DEMO_ELDERS = [
    {"key": "kamala", "name": "Kamala Iyer", "age": 79, "language": "en", "profile": "healthy", "seed": 11},
    # recent_fall_hours_ago: adds one open fall alert so the alert flow can be tried on first run
    {"key": "ramesh", "name": "Ramesh Patil", "age": 82, "language": "hi", "profile": "decline", "seed": 22, "onset_week": 15,
     "recent_fall_hours_ago": 3},
    {"key": "farida", "name": "Farida Shaikh", "age": 75, "language": "hi", "profile": "bad_week", "seed": 33, "bad_week": 19},
    {"key": "joseph", "name": "Joseph D'Souza", "age": 81, "language": "en", "profile": "noisy", "seed": 44},
]


def demo_elder(spec):
    """Build the simulated person for a demo spec (deterministic)."""
    e = Elder(spec["key"], spec["profile"], spec["seed"], weeks=HISTORY_WEEKS + 52,
              onset_week=spec.get("onset_week"), bad_week=spec.get("bad_week"))
    e.language = spec["language"]
    return e
