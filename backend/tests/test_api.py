"""API tests against a local MongoDB (database: smriti_test, dropped before the run)."""

import os

os.environ["MONGODB_DB"] = "smriti_test"
os.environ.setdefault("JWT_SECRET", "test-jwt-secret-0123456789abcdef0123456789")
os.environ.setdefault("DEVICE_KEY_SECRET", "test-device-secret-0123456789abcdef012345")
os.environ["GEMINI_API_KEY"] = ""

import pymongo  # noqa: E402
import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.config import settings  # noqa: E402
from app.main import app  # noqa: E402
from app.security import hash_password  # noqa: E402

PASSWORD = "test-password-1"


@pytest.fixture(scope="module")
def client():
    sync = pymongo.MongoClient(settings.mongodb_uri, serverSelectionTimeoutMS=3000)
    try:
        sync.admin.command("ping")
    except Exception:
        pytest.skip("MongoDB is not running")
    sync.drop_database("smriti_test")
    db = sync["smriti_test"]
    for uid, role in (("u-fam", "family"), ("u-doc", "doctor"), ("u-out", "family")):
        db.users.insert_one({"_id": uid, "email": uid + "@test.local", "name": uid, "role": role,
                             "phone": "+910000000000", "password_hash": hash_password(PASSWORD)})
    with TestClient(app) as c:
        yield c
    sync.drop_database("smriti_test")


def login(client, uid):
    r = client.post("/auth/login", json={"email": uid + "@test.local", "password": PASSWORD})
    assert r.status_code == 200, r.text
    return {"Authorization": "Bearer " + r.json()["access_token"]}


def scored(week, changed, flagged, overall=0.5):
    return {"week_index": week, "week_start": 1_700_000_000 + week * 604800, "status": "scored",
            "signals": {"routine": overall, "voice": 0.1, "movement": None, "night": 0.0},
            "overall": overall, "changed": changed, "flagged": flagged,
            "reasons": [{"feature": "voice_delay_s", "z": 2.4, "text": "taking longer to reply in check-ins"}] if changed else [],
            "method": "rule", "probability": None}


def test_full_flow(client):
    fam = login(client, "u-fam")
    assert client.post("/auth/login", json={"email": "u-fam@test.local", "password": "nope"}).status_code == 401
    assert client.get("/elders").status_code == 401

    elder = client.post("/elders", json={"name": "Test Elder", "age": 78, "language": "hi"}, headers=fam).json()
    eid = elder["id"]

    # pair a home unit
    reg = client.post("/device/register", json={"device_id": "home-test", "kind": "home", "elder_id": eid}, headers=fam)
    assert reg.status_code == 200
    dev = {"X-Device-Id": "home-test", "X-Device-Key": reg.json()["device_key"]}
    assert client.post("/device/heartbeat", json={"battery": 90}, headers={**dev, "X-Device-Key": "wrong"}).status_code == 401
    assert client.post("/device/heartbeat", json={"battery": 90}, headers=dev).status_code == 200

    cfg = client.get("/device/config", headers=dev).json()
    assert cfg["language"] == "hi" and cfg["prompt"]["store_audio"] is False
    assert cfg["reminders"][0]["clip"].endswith("_hi.mp3")

    # no consent yet -> results refused
    upload = {"results": [scored(4, False, False)]}
    assert client.post("/device/results", json=upload, headers=dev).status_code == 403
    consent = client.put("/elders/%s/consent" % eid, json={"given": True, "given_by_name": "Self", "relationship": "self"}, headers=fam)
    assert consent.status_code == 200

    # raw data is rejected (extra fields forbidden)
    raw = {"results": [dict(scored(4, False, False), events=[{"type": "voice_reply", "value": 2}])]}
    assert client.post("/device/results", json=raw, headers=dev).status_code == 422

    # two changed weeks -> one flag -> one 'change' alert
    up = client.post("/device/results", json={"results": [scored(4, False, False), scored(5, True, False, 2.5),
                                                          scored(6, True, True, 2.8), scored(7, True, True, 3.0)]}, headers=dev)
    assert up.status_code == 200 and up.json()["new_flags"] == 1
    assert len(client.get("/elders/%s/flags" % eid, headers=fam).json()) == 2
    detail = client.get("/elders/%s" % eid, headers=fam).json()
    assert detail["status"]["level"] == "flag"

    # fall alert goes straight through
    fall = client.post("/device/alert", json={"kind": "fall", "time": 1_700_100_000}, headers=dev)
    assert fall.status_code == 200 and fall.json()["delivery"]["sms"] == "stub"
    alerts = client.get("/elders/%s/alerts" % eid, headers=fam).json()
    assert {a["kind"] for a in alerts} == {"fall", "change"}
    fall_id = [a for a in alerts if a["kind"] == "fall"][0]["id"]
    ack = client.post("/alerts/%s/ack" % fall_id, json={}, headers=fam)
    assert ack.status_code == 200 and ack.json()["status"] == "handling"

    # summary uses the template without a Gemini key
    s = client.get("/elders/%s/summary" % eid, headers=fam).json()
    assert s["source"] == "template" and "Test Elder" not in s["text"]

    # reminders: edit and validate
    rem = client.get("/elders/%s/reminders" % eid, headers=fam).json()["reminders"]
    rem[0]["time"] = "07:45"
    assert client.put("/elders/%s/reminders" % eid, json={"reminders": rem}, headers=fam).status_code == 200
    rem[1]["time"] = "07:45"
    assert client.put("/elders/%s/reminders" % eid, json={"reminders": rem}, headers=fam).status_code == 422
    rem[0]["time"] = "25:00"
    assert client.put("/elders/%s/reminders" % eid, json={"reminders": rem}, headers=fam).status_code == 422

    # invite a doctor, who can read but not edit reminders or ack alerts
    inv = client.post("/elders/%s/invites" % eid, json={"email": "new.doc@test.local", "role": "doctor"}, headers=fam).json()
    joined = client.post("/auth/accept-invite", json={"token": inv["token"], "name": "Dr New", "password": "doctor-pass-1"})
    assert joined.status_code == 200
    doc = {"Authorization": "Bearer " + joined.json()["access_token"]}
    assert client.get("/elders/%s/results" % eid, headers=doc).status_code == 200
    assert client.put("/elders/%s/reminders" % eid, json={"reminders": [dict(rem[0], time="06:30")]}, headers=doc).status_code == 403
    assert client.post("/alerts/%s/ack" % fall_id, json={}, headers=doc).status_code == 403
    pdf = client.get("/elders/%s/report.pdf?month=2023-11" % eid, headers=doc)
    assert pdf.status_code == 200 and pdf.content[:4] == b"%PDF"

    # outsiders see nothing
    out = login(client, "u-out")
    assert client.get("/elders/%s" % eid, headers=out).status_code == 404
    assert client.get("/elders", headers=out).json() == []
    # doctors cannot create elders
    assert client.post("/elders", json={"name": "X"}, headers=login(client, "u-doc")).status_code == 403


def test_model_dev_routes(client):
    fam = login(client, "u-fam")
    week = {"routine_miss_rate": 0.05, "routine_late_rate": 0.1, "routine_repeat_rate": 0.15, "voice_delay_s": 2.0,
            "voice_hesitation_s": 0.5, "gait_speed": 1.0, "gait_cv": 0.04, "night_active_min": 20, "night_bed_exits": 1.0}
    base = client.post("/model/baseline", json={"weeks": [week] * 4}, headers=fam)
    assert base.status_code == 200
    worse = dict(week, voice_delay_s=4.0, voice_hesitation_s=1.5)
    s = client.post("/model/score", json={"week": worse, "baseline": base.json()}, headers=fam).json()
    assert s["changed"] is True and s["reasons"]
    assert client.get("/model/info", headers=fam).json()["flag_rule"] == "2 consecutive changed weeks"
