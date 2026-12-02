"""Train the flagging model.

    python -m model.train                       # uses simulator/output/weekly.csv
    python -m model.train --data path/to.csv    # any dataset in the same format

Dataset format (one row per elder per week), loaded only through load_dataset():
    elder_id, week, <the nine FEATURES>, label
    label = 1 when that week belongs to a period of real decline, else 0.
    Optional columns: profile, onset_week (used only for the report).

Missing feature values may be blank. The first BASELINE_WEEKS rows of each elder
build the baseline and are not used as training rows.

Evaluation is per elder, on elders the model never saw:
  - catch rate: declining elders flagged at or after onset
  - weeks to flag: weeks from onset to the first flag
  - false alarms: non-declining elders flagged at least once
The same report is produced for the rule-based fallback for comparison.
"""

import argparse
import json
import math
import os
import random
from datetime import datetime, timezone

import joblib
import numpy as np
import pandas as pd
from sklearn.ensemble import GradientBoostingClassifier

from model.baseline import BASELINE_WEEKS, build_baseline
from model.features import FEATURES
from model.pipeline import run_weeks
from model.score import DEFAULT_MODEL_PATH, Scorer, feature_vector, z_scores

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_DATA = os.path.join(ROOT, "simulator", "output", "weekly.csv")


def load_dataset(path):
    """Load a weekly dataset (CSV). The one entry point for simulated and real data."""
    df = pd.read_csv(path)
    needed = ["elder_id", "week", "label"] + list(FEATURES)
    missing = [c for c in needed if c not in df.columns]
    if missing:
        raise ValueError("dataset is missing columns: " + ", ".join(missing))
    df["elder_id"] = df["elder_id"].astype(str)
    df["week"] = df["week"].astype(int)
    df["label"] = df["label"].astype(int)
    return df.sort_values(["elder_id", "week"]).reset_index(drop=True)


def _week_dicts(elder_df):
    rows = []
    for _, r in elder_df.iterrows():
        feats = {}
        for name in FEATURES:
            v = r[name]
            feats[name] = None if (v is None or (isinstance(v, float) and math.isnan(v))) else float(v)
        rows.append((int(r["week"]), feats))
    return rows


def make_xy(df):
    """Turn the weekly table into model rows: z-score vectors vs each elder's own baseline."""
    X, y, groups = [], [], []
    for elder_id, g in df.groupby("elder_id", sort=True):
        weekly = _week_dicts(g)
        if len(weekly) <= BASELINE_WEEKS:
            continue
        baseline = build_baseline([f for _, f in weekly[:BASELINE_WEEKS]])
        labels = list(g["label"])
        for i in range(BASELINE_WEEKS, len(weekly)):
            X.append(feature_vector(z_scores(weekly[i][1], baseline)))
            y.append(labels[i])
            groups.append(elder_id)
    return np.array(X, dtype=float), np.array(y, dtype=int), np.array(groups)


def split_elders(df, test_fraction=0.3, seed=7):
    """Split by elder (never by week) so test elders are completely unseen."""
    elders = sorted(df["elder_id"].unique())
    rng = random.Random(seed)
    rng.shuffle(elders)
    n_test = max(1, int(round(len(elders) * test_fraction)))
    test = set(elders[:n_test])
    return df[~df["elder_id"].isin(test)], df[df["elder_id"].isin(test)]


def evaluate_elders(df, scorer):
    """Run the full weekly pipeline (incl. 2-week rule) per elder and summarise."""
    per_profile = {}
    declining = caught = 0
    delays = []
    stable = false_alarms = 0
    early_flags = 0
    for elder_id, g in df.groupby("elder_id", sort=True):
        weekly = _week_dicts(g)
        results, _ = run_weeks(weekly, scorer)
        flag_weeks = [r["week_index"] for r in results if r["flagged"]]
        is_decline = int(g["label"].max()) == 1
        profile = str(g["profile"].iloc[0]) if "profile" in g.columns else ("decline" if is_decline else "stable")
        p = per_profile.setdefault(profile, {"elders": 0, "flagged": 0})
        p["elders"] += 1
        if is_decline:
            declining += 1
            if "onset_week" in g.columns and not pd.isna(g["onset_week"].iloc[0]):
                onset = int(g["onset_week"].iloc[0])
            else:
                onset = int(g.loc[g["label"] == 1, "week"].min())
            after = [w for w in flag_weeks if w >= onset]
            if any(w < onset for w in flag_weeks):
                early_flags += 1
            if after:
                caught += 1
                p["flagged"] += 1
                delays.append(after[0] - onset)
        else:
            stable += 1
            if flag_weeks:
                false_alarms += 1
                p["flagged"] += 1
    return {
        "declining_elders": declining,
        "caught": caught,
        "catch_rate": round(caught / declining, 3) if declining else None,
        "median_weeks_to_flag": float(np.median(delays)) if delays else None,
        "flagged_before_onset": early_flags,
        "non_declining_elders": stable,
        "false_alarm_elders": false_alarms,
        "false_alarm_rate": round(false_alarms / stable, 3) if stable else None,
        "by_profile": per_profile,
    }


def train(df, seed=7):
    X, y, _ = make_xy(df)
    if len(set(y.tolist())) < 2:
        raise ValueError("training data needs both label 0 and label 1 weeks")
    clf = GradientBoostingClassifier(
        n_estimators=150, max_depth=3, learning_rate=0.05, subsample=0.8, random_state=seed
    )
    clf.fit(X, y)
    return clf


def main(argv=None):
    ap = argparse.ArgumentParser(description="Train the Smriti flagging model")
    ap.add_argument("--data", default=DEFAULT_DATA)
    ap.add_argument("--out", default=DEFAULT_MODEL_PATH)
    ap.add_argument("--threshold", type=float, default=0.5)
    ap.add_argument("--seed", type=int, default=7)
    args = ap.parse_args(argv)

    df = load_dataset(args.data)
    train_df, test_df = split_elders(df, seed=args.seed)
    clf = train(train_df, seed=args.seed)

    model_report = evaluate_elders(test_df, Scorer(model=clf, threshold=args.threshold))
    rule_report = evaluate_elders(test_df, Scorer(use_model=False))

    info = {
        "trained_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "data_file": os.path.basename(args.data),
        "data_note": "simulated data" if "simulator" in os.path.abspath(args.data) else "external data",
        "train_elders": int(train_df["elder_id"].nunique()),
        "test_elders": int(test_df["elder_id"].nunique()),
        "threshold": args.threshold,
        "features": list(FEATURES),
        "test_model": model_report,
        "test_rule_fallback": rule_report,
    }
    os.makedirs(os.path.dirname(args.out), exist_ok=True)
    joblib.dump({"model": clf, "features": list(FEATURES), "threshold": args.threshold, "info": info}, args.out)
    with open(os.path.splitext(args.out)[0] + "_info.json", "w", encoding="utf-8") as f:
        json.dump(info, f, indent=2)

    print(json.dumps({"model": model_report, "rule_fallback": rule_report}, indent=2))
    print("saved", args.out)
    return info


if __name__ == "__main__":
    main()
