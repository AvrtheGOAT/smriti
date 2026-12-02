"""Generate realistic event streams for fake elders.

Profiles:
  healthy  - stable over the whole period
  decline  - slow, steady worsening that starts at a chosen week, in 2-4 of the 4 signals
  bad_week - healthy, except one calendar week of across-the-board worse days
             (a cold, a festival, a family visit). Must NOT be flagged.
  noisy    - healthy, but with noisy sensors: jittery and outlier gait bouts,
             days the band was not worn, noisy night readings

Every elder gets their own normal levels, which is why Smriti compares each
person with their own first month instead of with fixed thresholds.
"""

import math
import random

from model import events as ev
from model.features import WEEK_SECONDS
from simulator.prompts import DEFAULT_REMINDERS, run_prompt

DAY = 24 * 3600
PROFILES = ("healthy", "decline", "bad_week", "noisy")
SIGNAL_NAMES = ("routine", "voice", "movement", "night")


def _hhmm(text):
    h, m = text.split(":")
    return int(h) * 3600 + int(m) * 60


class Elder:
    """One simulated person: their own normal levels plus a profile."""

    def __init__(self, elder_id, profile, seed, weeks, onset_week=None, bad_week=None):
        if profile not in PROFILES:
            raise ValueError("unknown profile " + profile)
        self.elder_id = elder_id
        self.profile = profile
        self.weeks = weeks
        self.seed = seed
        rng = random.Random(seed)
        self.rng = rng
        # personal normal levels
        self.p_miss = rng.uniform(0.01, 0.06)
        self.p_first = rng.uniform(0.80, 0.94)
        self.answer_median_s = rng.uniform(15, 60)
        self.voice_delay = rng.uniform(1.5, 3.5)
        self.hesitation = rng.uniform(0.3, 1.0)
        self.gait_speed = rng.uniform(0.70, 1.20)
        self.gait_cv = rng.uniform(0.025, 0.050)
        self.bouts_per_day = rng.uniform(6, 14)
        self.night_active = rng.uniform(10, 35)
        self.bed_exits = rng.uniform(0.4, 1.5)
        self.steps = rng.uniform(2500, 6000)
        self.button_share = rng.uniform(0.5, 0.85)
        self.language = rng.choice(["en", "hi"])
        # profile settings
        self.onset_week = None
        self.decline_rate = 0.0
        self.affected = ()
        self.bad_week = None
        if profile == "decline":
            self.onset_week = onset_week if onset_week is not None else rng.randint(8, max(9, weeks - 10))
            self.decline_rate = rng.uniform(0.08, 0.16)  # severity added per week
            k = rng.randint(2, 4)
            first = rng.choice(["routine", "voice"])
            others = [s for s in SIGNAL_NAMES if s != first]
            rng.shuffle(others)
            self.affected = tuple([first] + others[: k - 1])
        if profile == "bad_week":
            self.bad_week = bad_week if bad_week is not None else rng.randint(6, max(7, weeks - 4))
        self.noisy = profile == "noisy"

    def severity(self, day_index):
        """How strongly each signal is affected on a given day: {signal: s} (0 = normal)."""
        week = day_index // 7
        s = {name: 0.0 for name in SIGNAL_NAMES}
        if self.profile == "decline" and week >= self.onset_week:
            level = self.decline_rate * ((day_index - self.onset_week * 7) / 7.0 + 0.5)
            for name in self.affected:
                s[name] = level
        if self.profile == "bad_week" and week == self.bad_week:
            for name in SIGNAL_NAMES:
                s[name] = 1.2
        return s

    def label(self, week):
        """Ground truth for training: 1 once decline is under way (2+ weeks after onset)."""
        return int(self.profile == "decline" and week >= self.onset_week + 2)


def _responder(elder, sev, kind, rng):
    """Build the responder used by run_prompt for one reminder."""
    r = sev["routine"]
    v = sev["voice"]
    p_miss = min(0.9, elder.p_miss + 0.12 * r)
    p_first = max(0.2, elder.p_first - 0.25 * r)
    never = rng.random() < p_miss

    def respond(showing):
        if never:
            return None
        if showing == 0 and rng.random() > p_first:
            return None
        use_voice = kind == "checkin" or rng.random() > elder.button_share
        if use_voice:
            mean = elder.voice_delay * (1 + 0.35 * v)
            after = max(0.6, rng.gauss(mean, 0.25 * mean))
            hes = max(0.1, rng.gauss(elder.hesitation * (1 + 0.5 * v), 0.25 * elder.hesitation))
            answer = "yes" if rng.random() < 0.92 else "no"
            keyword = answer if elder.language == "en" else ("haan" if answer == "yes" else "nahi")
            return {"after_s": after, "method": "voice", "answer": answer,
                    "keyword": keyword, "hesitation_s": hes}
        median = elder.answer_median_s * (1 + 0.5 * r)
        after = min(299.0, rng.lognormvariate(math.log(median), 0.6))
        return {"after_s": after, "method": "button",
                "answer": "yes" if rng.random() < 0.95 else "no"}

    return respond


def generate_elder(elder, start_s, reminders=None, days=None):
    """All events for one elder over elder.weeks weeks (or `days` days), sorted by time.

    start_s: unix time of local midnight on day 0 (a Monday is a good choice).
    """
    out = []
    for day in range(days if days is not None else elder.weeks * 7):
        out.extend(generate_day(elder, day, start_s, reminders))
    out.sort(key=lambda e: e["time"])
    return out


def generate_day(elder, day, start_s, reminders=None):
    """Events for one day. Each day has its own random stream, so the live home unit
    and the CSV export produce the same day even when reminder times change later."""
    rng = random.Random(elder.seed * 100003 + day)
    reminders = [r for r in (reminders or DEFAULT_REMINDERS) if r.get("enabled", True)]
    band = "band-" + elder.elder_id
    home = "home-" + elder.elder_id
    out = []
    if True:  # one day (kept as a block so the body reads like the per-day firmware loop)
        day_start = start_s + day * DAY
        sev = elder.severity(day)
        worn = not (elder.noisy and rng.random() < 0.15)

        # reminders and check-ins (home unit + band screen)
        for rem in reminders:
            t0 = day_start + _hhmm(rem["time"]) + rng.randint(0, 20)
            out.extend(run_prompt(t0, rem, _responder(elder, sev, rem["kind"], rng), band, home))

        # walking bouts (band)
        if worn:
            m = sev["movement"]
            speed_mean = elder.gait_speed * (1 - 0.10 * m)
            cv_mean = elder.gait_cv * (1 + 0.35 * m)
            jitter = 2.5 if elder.noisy else 1.0
            n_bouts = max(0, int(round(rng.gauss(elder.bouts_per_day * (1 - 0.1 * m), 2))))
            for _ in range(n_bouts):
                t = day_start + rng.randint(7 * 3600, 20 * 3600)
                speed = rng.gauss(speed_mean, 0.07 * jitter)
                cv = rng.gauss(cv_mean, 0.006 * jitter)
                if elder.noisy and rng.random() < 0.08:
                    speed *= rng.choice([0.5, 1.6])
                out.append({"device": band, "time": t, "type": ev.GAIT_SPEED, "value": round(max(0.1, speed), 3)})
                out.append({"device": band, "time": t, "type": ev.GAIT_CV, "value": round(max(0.005, cv), 4)})
            out.append({"device": band, "time": day_start + 23 * 3600, "type": ev.STEPS,
                        "value": int(max(0, rng.gauss(elder.steps * (1 - 0.15 * m), 600)))})

        # night (22:00 -> 06:00), reported at 06:00 of the next morning
        if worn:
            n = sev["night"]
            noise = 3.0 if elder.noisy else 1.0
            active = max(0.0, rng.gauss(elder.night_active * (1 + 0.6 * n), 6 * noise))
            night_end = day_start + DAY + 6 * 3600
            out.append({"device": band, "time": night_end, "type": ev.NIGHT_ACTIVE, "value": round(active, 1)})
            lam = elder.bed_exits * (1 + 0.8 * n)
            exits = 0
            limit = math.exp(-lam)
            p = rng.random()
            while p > limit:  # Poisson draw
                exits += 1
                p *= rng.random()
            for _ in range(exits):
                t = day_start + 23 * 3600 + rng.randint(0, 6 * 3600)
                out.append({"device": band, "time": t, "type": ev.BED_EXIT, "value": 1})

        # rare falls and SOS presses
        decline_level = max(sev.values())
        if rng.random() < 0.003 + 0.004 * decline_level:
            out.append({"device": band, "time": day_start + rng.randint(6 * 3600, 22 * 3600),
                        "type": ev.FALL, "value": 1})
        if rng.random() < 0.002:
            out.append({"device": band, "time": day_start + rng.randint(0, DAY - 1),
                        "type": ev.SOS, "value": 1})

    out.sort(key=lambda e: e["time"])
    return out


def make_cohort(n, weeks, seed=1, mix=(0.35, 0.35, 0.15, 0.15)):
    """n elders with a profile mix (healthy, decline, bad_week, noisy)."""
    rng = random.Random(seed)
    elders = []
    counts = [int(round(n * share)) for share in mix]
    counts[0] += n - sum(counts)
    index = 0
    for profile, count in zip(PROFILES, counts):
        for _ in range(count):
            index += 1
            elders.append(Elder("e%03d" % index, profile, rng.randint(0, 2**31), weeks))
    return elders


def weeks_between(start_s, end_s):
    return (end_s - start_s) // WEEK_SECONDS
