"""Device pairing: a device belongs to one elder at a time (local MongoDB, database smriti_test)."""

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
    sync["smriti_test"].users.insert_one({"_id": "p-fam", "email": "p-fam@test.local", "name": "p-fam", "role": "family",
                                          "phone": None, "password_hash": hash_password(PASSWORD)})
    with TestClient(app) as c:
        yield c
    sync.drop_database("smriti_test")


@pytest.fixture()
def fam(client):
    r = client.post("/auth/login", json={"email": "p-fam@test.local", "password": PASSWORD})
    return {"Authorization": "Bearer " + r.json()["access_token"]}


def new_elder(client, fam, name):
    return client.post("/elders", json={"name": name, "age": 80}, headers=fam).json()["id"]


def pair(client, fam, device_id, elder_id, kind="band"):
    return client.post("/device/register", json={"device_id": device_id, "kind": kind, "elder_id": elder_id}, headers=fam)


def beat(client, device_id, key):
    return client.post("/device/heartbeat", json={"battery": 50}, headers={"X-Device-Id": device_id, "X-Device-Key": key})


def test_device_paired_to_another_elder_is_refused(client, fam):
    a, b = new_elder(client, fam, "Elder A"), new_elder(client, fam, "Elder B")
    first = pair(client, fam, "band-shared", a)
    assert first.status_code == 200

    taken = pair(client, fam, "band-shared", b)
    assert taken.status_code == 409
    assert taken.json()["detail"] == "Device already paired to someone else"

    # nothing changed: the device still belongs to A and its original key still works
    assert beat(client, "band-shared", first.json()["device_key"]).status_code == 200
    a_devices = [d["device_id"] for d in client.get("/elders/%s" % a, headers=fam).json()["devices"]]
    b_devices = [d["device_id"] for d in client.get("/elders/%s" % b, headers=fam).json()["devices"]]
    assert "band-shared" in a_devices and "band-shared" not in b_devices


def test_repairing_to_the_same_elder_rotates_the_key(client, fam):
    a = new_elder(client, fam, "Elder C")
    old = pair(client, fam, "home-rotate", a, kind="home")
    new = pair(client, fam, "home-rotate", a, kind="home")
    assert old.status_code == 200 and new.status_code == 200
    old_key, new_key = old.json()["device_key"], new.json()["device_key"]
    assert old_key != new_key

    # the old key stops working, the new one works
    assert beat(client, "home-rotate", old_key).status_code == 401
    assert beat(client, "home-rotate", new_key).status_code == 200
    devices = [d["device_id"] for d in client.get("/elders/%s" % a, headers=fam).json()["devices"]]
    assert devices.count("home-rotate") == 1
