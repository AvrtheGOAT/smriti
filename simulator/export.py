"""Write simulated cohorts to CSV.

    python -m simulator.export --elders 150 --weeks 26 --out simulator/output
    python -m simulator.export --elders 8 --weeks 26 --events      # also write raw events.csv

weekly.csv : one row per elder per week (features computed by model/features.py,
             the same code the home unit runs) + label, profile, onset_week.
events.csv : every raw event (device, time, type, value, meta). Optional, large.
"""

import argparse
import csv
import json
import os
from datetime import datetime, timedelta, timezone

from model.features import FEATURES, features_by_week
from simulator.generate import generate_elder, make_cohort

IST = timezone(timedelta(hours=5, minutes=30))


def default_start(weeks):
    """Local (IST) midnight on the Monday `weeks` weeks before this week's Monday."""
    now = datetime.now(IST)
    monday = (now - timedelta(days=now.weekday())).replace(hour=0, minute=0, second=0, microsecond=0)
    return int((monday - timedelta(weeks=weeks)).timestamp())


def write_cohort(elders, start_s, out_dir, with_events=False):
    os.makedirs(out_dir, exist_ok=True)
    weekly_path = os.path.join(out_dir, "weekly.csv")
    events_path = os.path.join(out_dir, "events.csv")
    ev_file = open(events_path, "w", newline="", encoding="utf-8") if with_events else None
    ev_writer = csv.writer(ev_file) if ev_file else None
    if ev_writer:
        ev_writer.writerow(["elder_id", "device", "time", "type", "value", "meta"])
    with open(weekly_path, "w", newline="", encoding="utf-8") as wf:
        w = csv.writer(wf)
        w.writerow(["elder_id", "profile", "week", "week_start"] + list(FEATURES) + ["label", "onset_week"])
        for elder in elders:
            events = generate_elder(elder, start_s)
            if ev_writer:
                for e in events:
                    meta = json.dumps(e["meta"]) if "meta" in e else ""
                    ev_writer.writerow([elder.elder_id, e["device"], e["time"], e["type"], e["value"], meta])
            for week, feats in features_by_week(events, start_s):
                if week >= elder.weeks:
                    continue
                row = [elder.elder_id, elder.profile, week, start_s + week * 604800]
                for name in FEATURES:
                    v = feats[name]
                    row.append("" if v is None else round(v, 5))
                row.append(elder.label(week))
                row.append("" if elder.onset_week is None else elder.onset_week)
                w.writerow(row)
    if ev_file:
        ev_file.close()
    return weekly_path, (events_path if with_events else None)


def main(argv=None):
    ap = argparse.ArgumentParser(description="Generate simulated Smriti data as CSV")
    ap.add_argument("--elders", type=int, default=150)
    ap.add_argument("--weeks", type=int, default=26)
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--out", default=os.path.join("simulator", "output"))
    ap.add_argument("--events", action="store_true", help="also write raw events.csv")
    args = ap.parse_args(argv)
    elders = make_cohort(args.elders, args.weeks, seed=args.seed)
    start_s = default_start(args.weeks)
    weekly, events = write_cohort(elders, start_s, args.out, with_events=args.events)
    print("wrote", weekly)
    if events:
        print("wrote", events)


if __name__ == "__main__":
    main()
