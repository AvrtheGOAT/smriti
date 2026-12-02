"""Reminder log, vitals, profile and medical records (local MongoDB, database smriti_test)."""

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
T0 = 1_764_000_000


@pytest.fixture(scope="module")
def client():
    sync = pymongo.MongoClient(settings.mongodb_uri, serverSelectionTimeoutMS=3000)
    try:
        sync.admin.command("ping")
    except Exception:
        pytest.skip("MongoDB is not running")
    sync.drop_database("smriti_test")
    db = sync["smriti_test"]
    for uid, role in (("d-fam", "family"), ("d-doc", "doctor"), ("d-out", "family")):
        db.users.insert_one({"_id": uid, "email": uid + "@test.local", "name": uid, "role": role,
                             "phone": None, "password_hash": hash_password(PASSWORD)})
    with TestClient(app) as c:
        yield c
    sync.drop_database("smriti_test")


def login(client, uid):
    r = client.post("/auth/login", json={"email": uid + "@test.local", "password": PASSWORD})
    return {"Authorization": "Bearer " + r.json()["access_token"]}


def setup_elder(client, fam):
    eid = client.post("/elders", json={"name": "Daily Elder", "age": 80}, headers=fam).json()["id"]
    # the doctor joins the circle (normally through an invite)
    sync = pymongo.MongoClient(settings.mongodb_uri)
    sync["smriti_test"].elders.update_one({"_id": eid}, {"$push": {"members": {"user_id": "d-doc", "role": "doctor"}}})
    sync.close()
    devs = {}
    for kind in ("home", "band"):
        # one device per elder: a device id can't be paired to two elders
        device_id = "%s-daily-%s" % (kind, eid[-6:])
        r = client.post("/device/register", json={"device_id": device_id, "kind": kind, "elder_id": eid}, headers=fam)
        assert r.status_code == 200, r.text
        devs[kind] = {"X-Device-Id": device_id, "X-Device-Key": r.json()["device_key"]}
    return eid, devs


ENTRY = {"reminder_id": "med-am", "label": "Morning medicine", "kind": "medicine", "due": T0,
         "status": "late", "reply_s": 340.0, "method": "voice", "answer": "yes", "repeats": 1}


def test_reminder_log_and_vitals(client):
    fam, doc, out = login(client, "d-fam"), login(client, "d-doc"), login(client, "d-out")
    eid, devs = setup_elder(client, fam)

    # nothing is accepted before consent
    assert client.post("/device/reminder-log", json={"entries": [ENTRY]}, headers=devs["home"]).status_code == 403
    client.put("/elders/%s/consent" % eid, json={"given": True, "given_by_name": "Self", "relationship": "self"}, headers=fam)

    # only the home unit sends the log; no extra (raw) fields allowed
    assert client.post("/device/reminder-log", json={"entries": [ENTRY]}, headers=devs["band"]).status_code == 403
    raw = dict(ENTRY, audio="base64...")
    assert client.post("/device/reminder-log", json={"entries": [raw]}, headers=devs["home"]).status_code == 422
    missed = dict(ENTRY, reminder_id="lunch", label="Lunch", kind="meal", due=T0 + 3600, status="missed",
                  reply_s=None, method=None, answer=None, repeats=2)
    assert client.post("/device/reminder-log", json={"entries": [ENTRY, missed]}, headers=devs["home"]).json()["stored"] == 2
    # uploading the same day again replaces, it doesn't duplicate
    client.post("/device/reminder-log", json={"entries": [ENTRY]}, headers=devs["home"])
    log = client.get("/elders/%s/reminder-log?start=%d&end=%d" % (eid, T0 - 10, T0 + 86400), headers=doc).json()
    assert [x["status"] for x in log] == ["late", "missed"]
    assert client.get("/elders/%s/reminder-log?start=%d&end=%d" % (eid, T0, T0 + 86400), headers=out).status_code == 404  # outsiders can't tell the person exists
    assert client.get("/elders/%s/reminder-log?start=%d&end=%d" % (eid, T0, T0 + 200 * 86400), headers=fam).status_code == 422

    readings = [{"time": T0 + i * 600, "hr": 70 + i, "spo2": 97} for i in range(6)]
    assert client.post("/device/vitals", json={"readings": readings}, headers=devs["band"]).json()["stored"] == 6
    assert client.post("/device/vitals", json={"readings": [{"time": T0, "hr": 400}]}, headers=devs["band"]).status_code == 422
    got = client.get("/elders/%s/vitals?start=%d&end=%d" % (eid, T0, T0 + 3600), headers=fam).json()
    assert len(got) == 6 and got[0]["hr"] == 70


def test_profile_me_and_records(client):
    fam, doc = login(client, "d-fam"), login(client, "d-doc")
    eid, _ = setup_elder(client, fam)

    r = client.patch("/elders/%s/profile" % eid, json={"city": "Pune", "doctor_name": "Dr. K"}, headers=fam)
    assert r.status_code == 200 and r.json()["city"] == "Pune"
    assert client.patch("/elders/%s/profile" % eid, json={"city": ""}, headers=fam).json()["city"] is None
    assert client.patch("/elders/%s/profile" % eid, json={"city": "X"}, headers=doc).status_code == 403
    assert client.patch("/elders/%s/profile" % eid, json={"ssn": "1"}, headers=fam).status_code == 422

    me = client.patch("/auth/me", json={"phone": "+91 98765 43210"}, headers=fam)
    assert me.status_code == 200 and me.json()["phone"] == "+91 98765 43210"
    assert client.patch("/auth/me", json={"phone": "call me"}, headers=fam).status_code == 422

    pdf = b"%PDF-1.4\n% test\n"
    form = {"title": "Blood test", "report_date": "2026-10-01", "kind": "lab"}
    up = client.post("/elders/%s/records" % eid, data=form, files={"file": ("lab.pdf", pdf, "application/pdf")}, headers=fam)
    assert up.status_code == 200, up.text
    rid = up.json()["id"]
    # a file that only claims to be a PDF is refused
    fake = client.post("/elders/%s/records" % eid, data=form, files={"file": ("x.pdf", b"MZ\x90", "application/pdf")}, headers=fam)
    assert fake.status_code == 415
    assert client.post("/elders/%s/records" % eid, data=form, files={"file": ("lab.pdf", pdf, "application/pdf")},
                       headers=doc).status_code == 403
    listed = client.get("/elders/%s/records" % eid, headers=doc).json()
    assert [x["title"] for x in listed] == ["Blood test"]
    f = client.get("/records/%s/file" % rid, headers=doc)
    assert f.status_code == 200 and f.content == pdf
    assert client.delete("/records/%s" % rid, headers=doc).status_code == 403
    assert client.delete("/records/%s" % rid, headers=fam).status_code == 200
    assert client.get("/elders/%s/records" % eid, headers=fam).json() == []
