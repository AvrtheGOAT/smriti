"""Smriti memory-flagging model.

Pipeline: raw events -> weekly features (features.py) -> personal baseline
(baseline.py) -> change score vs baseline (score.py) -> 2-week flag rule (flag.py).

Smriti never diagnoses. It only flags sustained change from a person's own baseline.
"""
