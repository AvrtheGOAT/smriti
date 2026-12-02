"""Alert delivery: push (Firebase) and SMS.

Both are stubs until keys are set: they log what would have been sent and return
"stub". No SMS provider is chosen yet (that is a paid service: decide before wiring one).
"""

import logging
import time

from app.config import settings
from app.db import get_db
from app.security import new_id

log = logging.getLogger("smriti.alerts")

URGENT = ("fall", "sos")


async def send_push(user_ids, title, body):
    if not settings.firebase_credentials:
        log.info("[push stub] to %d user(s): %s - %s", len(user_ids), title, body)
        return "stub"
    try:
        import firebase_admin  # noqa: F401  (optional dependency)
    except ImportError:
        log.warning("FIREBASE_CREDENTIALS set but firebase-admin is not installed; push skipped")
        return "stub"
    log.info("[push] firebase delivery not wired yet; %s", title)
    return "stub"


async def send_sms(phones, text):
    if not settings.sms_api_key:
        log.info("[sms stub] to %d number(s): %s", len(phones), text)
        return "stub"
    log.warning("SMS_API_KEY set but no SMS provider is wired yet; SMS skipped")
    return "stub"


async def create_alert(elder, kind, at, text, device_id=None, week_index=None):
    """Store an alert and notify the elder's family and caregivers."""
    db = get_db()
    alert = {
        "_id": new_id(),
        "elder_id": elder["_id"],
        "kind": kind,
        "time": int(at),
        "text": text,
        "urgent": kind in URGENT,
        "status": "open",
        "device_id": device_id,
        "week_index": week_index,
        "created_at": int(time.time()),
        "handled_by": None,
        "handled_at": None,
    }
    await db.alerts.insert_one(alert)
    member_ids = [m["user_id"] for m in elder.get("members", []) if m["role"] in ("family", "caregiver")]
    users = await db.users.find({"_id": {"$in": member_ids}}, {"phone": 1}).to_list(None)
    alert["delivery"] = {"push": await send_push(member_ids, "Smriti: " + elder["name"], text)}
    if alert["urgent"]:
        phones = [u["phone"] for u in users if u.get("phone")]
        alert["delivery"]["sms"] = await send_sms(phones, "Smriti alert for %s: %s" % (elder["name"], text))
    await db.alerts.update_one({"_id": alert["_id"]}, {"$set": {"delivery": alert["delivery"]}})
    return alert
