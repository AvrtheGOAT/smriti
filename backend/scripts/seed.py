"""Load demo users and simulated elders so the dashboard shows data on first run.

    .venv\\Scripts\\python backend\\scripts\\seed.py            # wipes and reloads the demo database

What it does (all data is simulated; the people are fictional):
  - demo logins (family, caregiver, doctor), password DEMO_PASSWORD below (local dev only)
  - four elders (healthy, slow decline, one bad week, noisy sensors) with consent recorded
  - 26 weeks of history per elder, scored by the same on-device pipeline the home unit runs
    (trained model if model/artifacts/flag_model.joblib exists, else the rule fallback)
  - alerts for simulated falls/SOS and for each new 2-week flag
  - a home unit + band per elder; device keys go to simulator/output/demo_state.json
    so `python -m simulator.live` can act as the home units
"""

import io
import json
import os
import secrets
import shutil
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, ROOT)
sys.path.insert(0, os.path.join(ROOT, "backend"))

import pymongo  # noqa: E402

from app.config import settings  # noqa: E402
from app.security import hash_device_key, hash_password, new_id  # noqa: E402
from app.voice.schedule import default_reminders  # noqa: E402
from model import events as ev  # noqa: E402
from model.pipeline import run_elder  # noqa: E402
from model.score import Scorer  # noqa: E402
from simulator.demo import DEMO_ELDERS, HISTORY_WEEKS, STATE_PATH, demo_elder  # noqa: E402
from simulator.export import default_start  # noqa: E402
from simulator.generate import generate_day, generate_elder  # noqa: E402
from simulator.uploads import reminder_log, vitals_day  # noqa: E402
from app.routes.daily import UPLOAD_DIR  # noqa: E402

DEMO_PASSWORD = "smriti-demo-123"  # local demo only
DEMO_USERS = [
    {"email": "family@smriti.demo", "name": "Asha Iyer", "role": "family", "phone": "+910000000001"},
    {"email": "caregiver@smriti.demo", "name": "Sunita (caregiver)", "role": "caregiver", "phone": "+910000000002"},
    {"email": "doctor@smriti.demo", "name": "Dr. Mehta", "role": "doctor", "phone": None},
]


def main():
    client = pymongo.MongoClient(settings.mongodb_uri, serverSelectionTimeoutMS=5000)
    client.admin.command("ping")
    db = client[settings.mongodb_db]
    for name in ("users", "elders", "devices", "weekly_results", "alerts", "invites", "reminder_log", "vitals", "records"):
        db[name].delete_many({})
    shutil.rmtree(UPLOAD_DIR, ignore_errors=True)

    now = int(time.time())
    users = []
    for u in DEMO_USERS:
        doc = dict(u, _id=new_id(), password_hash=hash_password(DEMO_PASSWORD), created_at=now)
        db.users.insert_one(doc)
        users.append(doc)
    members = [{"user_id": u["_id"], "role": u["role"]} for u in users]

    scorer = Scorer()
    start_s = default_start(HISTORY_WEEKS)
    state = {"start_s": start_s, "history_weeks": HISTORY_WEEKS, "api": "http://localhost:8000", "elders": []}

    for spec in DEMO_ELDERS:
        elder_id = new_id()
        db.elders.insert_one({
            "_id": elder_id, "name": spec["name"], "age": spec["age"], "language": spec["language"],
            **PROFILES.get(spec["key"], {}),
            "members": members, "reminders": default_reminders(), "created_at": start_s,
            "consent": {"given": True, "given_by_name": spec["name"], "relationship": "self",
                        "recorded_by": users[0]["_id"], "at": start_s, "text_version": "2026-12-v1"},
        })
        keys = {}
        for kind in ("home", "band"):
            device_id = "%s-%s" % (kind, spec["key"])
            keys[kind] = secrets.token_urlsafe(24)
            db.devices.insert_one({"device_id": device_id, "kind": kind, "elder_id": elder_id,
                                   "key_hash": hash_device_key(keys[kind]), "registered_by": users[0]["_id"],
                                   "registered_at": start_s, "last_seen": now, "battery": 80})

        person = demo_elder(spec)
        history_end = start_s + HISTORY_WEEKS * 7 * 86400
        events = [e for e in generate_elder(person, start_s, days=HISTORY_WEEKS * 7) if e["time"] < history_end]
        results, _ = run_elder(events, start_s, scorer)
        prev_flag = False
        for r in results:
            db.weekly_results.insert_one(dict(r, elder_id=elder_id, received_at=r["week_start"] + 7 * 86400))
            if r["flagged"] and not prev_flag:
                reasons = ", ".join(x["text"] for x in r["reasons"][:2])
                db.alerts.insert_one(_alert(elder_id, "change", r["week_start"] + 7 * 86400,
                                            "Change noticed for 2+ weeks" + (": " + reasons if reasons else ""),
                                            now, week_index=r["week_index"]))
            prev_flag = r["flagged"]
        for e in events:
            if e["type"] in ev.IMMEDIATE_TYPES:
                text = "Possible fall detected" if e["type"] == ev.FALL else "SOS button pressed"
                db.alerts.insert_one(_alert(elder_id, e["type"], e["time"], text, now, device_id="band-" + spec["key"]))

        if spec.get("recent_fall_hours_ago"):
            db.alerts.insert_one(_alert(elder_id, "fall", now - spec["recent_fall_hours_ago"] * 3600,
                                        "Possible fall detected", now, device_id="band-" + spec["key"]))

        # daily uploads: reminder log from day 0 up to now, band vitals for the last 14 days
        days_total = (now - start_s) // 86400 + 1
        recent = [e for d in range(HISTORY_WEEKS * 7, days_total) for e in generate_day(person, d, start_s) if e["time"] < now]
        log_entries = [dict(x, elder_id=elder_id, received_at=now)
                       for x in reminder_log(events + recent, default_reminders()) if x["due"] < now]
        if log_entries:
            db.reminder_log.insert_many(log_entries)
        readings = [dict(v, elder_id=elder_id, device_id="band-" + spec["key"])
                    for d in range(max(0, days_total - 14), days_total) for v in vitals_day(person, d, start_s) if v["time"] < now]
        if readings:
            db.vitals.insert_many(readings)
        if spec["key"] in SAMPLE_RECORDS:
            _sample_record(db, elder_id, spec, users[0], now)

        flagged = sum(1 for r in results if r["flagged"])
        print("%-15s %-9s weeks=%d flagged_weeks=%d reminders=%d vitals=%d method=%s" % (
            spec["name"], spec["profile"], len(results), flagged, len(log_entries), len(readings), scorer.method))
        state["elders"].append({"key": spec["key"], "elder_id": elder_id, "name": spec["name"],
                                "home_device": "home-" + spec["key"], "home_key": keys["home"],
                                "band_device": "band-" + spec["key"], "band_key": keys["band"]})

    os.makedirs(os.path.dirname(STATE_PATH), exist_ok=True)
    with open(STATE_PATH, "w", encoding="utf-8") as f:
        json.dump(state, f, indent=2)
    print("\nDemo logins (password: %s):" % DEMO_PASSWORD)
    for u in DEMO_USERS:
        print("  %-10s %s" % (u["role"], u["email"]))
    print("Device keys for the live simulator saved to", os.path.relpath(STATE_PATH, ROOT))


# Fictional profile details for the demo elders
PROFILES = {
    "kamala": {"city": "Chennai", "doctor_name": "Dr. R. Menon", "doctor_phone": "+91 00000 00011", "notes": "Takes thyroid tablets in the morning."},
    "ramesh": {"city": "Pune", "doctor_name": "Dr. S. Kulkarni", "doctor_phone": "+91 00000 00012", "notes": "Diabetic. Walks with a stick on stairs."},
    "farida": {"city": "Mumbai", "doctor_name": "Dr. A. Khan", "doctor_phone": "+91 00000 00013"},
    "joseph": {"city": "Goa", "doctor_name": "Dr. P. Fernandes", "doctor_phone": "+91 00000 00014"},
}
SAMPLE_RECORDS = {"kamala": 150, "ramesh": 120}  # days before today of a sample checkup report


def _sample_record(db, elder_id, spec, user, now):
    """A one-page placeholder checkup PDF, clearly marked as simulated."""
    from reportlab.lib.pagesizes import A4
    from reportlab.pdfgen import canvas
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    c.setFont("Helvetica-Bold", 16)
    c.drawString(60, 780, "Sample checkup report (simulated)")
    c.setFont("Helvetica", 11)
    c.drawString(60, 755, "For: %s. This is demo data for the Smriti prototype, not a real medical record." % spec["name"])
    c.save()
    data = buf.getvalue()
    rid = new_id()
    os.makedirs(os.path.join(UPLOAD_DIR, elder_id), exist_ok=True)
    with open(os.path.join(UPLOAD_DIR, elder_id, rid + ".pdf"), "wb") as f:
        f.write(data)
    day = time.strftime("%Y-%m-%d", time.localtime(now - SAMPLE_RECORDS[spec["key"]] * 86400))
    db.records.insert_one({"_id": rid, "elder_id": elder_id, "title": "Full-body checkup (sample)", "kind": "checkup",
                           "report_date": day, "notes": "Simulated demo record.", "filename": "sample-checkup.pdf",
                           "content_type": "application/pdf", "size": len(data), "path": os.path.join(elder_id, rid + ".pdf"),
                           "uploaded_by": user["name"], "uploaded_by_id": user["_id"], "uploaded_at": now})


def _alert(elder_id, kind, at, text, now, device_id=None, week_index=None):
    old = at < now - 14 * 86400
    return {"_id": new_id(), "elder_id": elder_id, "kind": kind, "time": int(at), "text": text,
            "urgent": kind in ("fall", "sos"), "status": "resolved" if old else "open",
            "device_id": device_id, "week_index": week_index, "created_at": int(at),
            "handled_by": "Asha Iyer" if old else None, "handled_at": int(at) + 1800 if old else None,
            "delivery": {"push": "stub"}}


if __name__ == "__main__":
    main()
