"""Device routes.

What leaves the home: weekly results, a daily reminder log (answer and timing per reminder),
heart-rate/SpO2 readings from the band, fall/SOS alerts and heartbeats. Raw motion, night
and voice events stay on the home unit; audio is never recorded, stored or uploaded.
"""

import time

from fastapi import APIRouter, Depends, HTTPException
from pymongo import UpdateOne
from pymongo.errors import DuplicateKeyError

from app.db import get_db
from app.schemas import (AlertIn, DeviceRegisterIn, HeartbeatIn, ReminderLogUploadIn, ResultsUploadIn,
                         VitalsUploadIn)
from app.security import current_device, elder_for_user, hash_device_key, new_device_key, require_roles
from app.services.alerts import create_alert
from app.voice.schedule import device_config

router = APIRouter(prefix="/device", tags=["device"])


@router.post("/register")
async def register(body: DeviceRegisterIn, user=Depends(require_roles("family", "caregiver"))):
    """A family member or caregiver pairs a band or home unit. The key is shown once.

    Pairing again to the same elder rotates the key (the old one stops working). A device already
    paired to a different elder is refused with 409. The match on (device_id, elder_id) plus the unique
    index on device_id makes this one atomic step: a device owned by someone else turns the upsert into
    a duplicate insert, which the index rejects, so two simultaneous pairings can't both win.
    """
    await elder_for_user(body.elder_id, user)
    db = get_db()
    key = new_device_key()
    try:
        await db.devices.update_one(
            {"device_id": body.device_id, "elder_id": body.elder_id},
            {"$set": {"device_id": body.device_id, "kind": body.kind, "elder_id": body.elder_id,
                      "key_hash": hash_device_key(key), "registered_by": user["_id"],
                      "registered_at": int(time.time())}},
            upsert=True,
        )
    except DuplicateKeyError:
        raise HTTPException(409, "Device already paired to someone else")
    return {"device_id": body.device_id, "device_key": key, "note": "Store this key on the device; it is not shown again."}


async def _elder_of(device):
    elder = await get_db().elders.find_one({"_id": device["elder_id"]})
    if not elder:
        raise HTTPException(404, "Elder for this device no longer exists")
    return elder


@router.post("/heartbeat")
async def heartbeat(body: HeartbeatIn, device=Depends(current_device)):
    await get_db().devices.update_one(
        {"device_id": device["device_id"]},
        {"$set": {"last_seen": int(time.time()), "battery": body.battery, "firmware": body.firmware}},
    )
    return {"ok": True, "server_time": int(time.time())}


@router.get("/config")
async def config(device=Depends(current_device)):
    return device_config(await _elder_of(device))


@router.post("/results")
async def upload_results(body: ResultsUploadIn, device=Depends(current_device)):
    """Upload one or more weekly results computed on the home unit."""
    if device["kind"] != "home":
        raise HTTPException(403, "Only the home unit uploads weekly results")
    elder = await _elder_of(device)
    if not (elder.get("consent") or {}).get("given"):
        raise HTTPException(403, "Consent has not been recorded for this person; results are not accepted")
    db = get_db()
    new_flags = 0
    for r in sorted(body.results, key=lambda x: x.week_index):
        doc = r.model_dump()
        doc.update({"elder_id": elder["_id"], "received_at": int(time.time())})
        before = await db.weekly_results.find_one_and_update(
            {"elder_id": elder["_id"], "week_index": r.week_index}, {"$set": doc}, upsert=True)
        prev = await db.weekly_results.find_one({"elder_id": elder["_id"], "week_index": r.week_index - 1})
        newly_flagged = r.flagged and not (before or {}).get("flagged") and not (prev or {}).get("flagged")
        if newly_flagged:
            new_flags += 1
            reasons = ", ".join(x.text for x in r.reasons[:2])
            text = "Change noticed for 2+ weeks" + (": " + reasons if reasons else "")
            await create_alert(elder, "change", r.week_start, text, device["device_id"], r.week_index)
    await db.devices.update_one({"device_id": device["device_id"]}, {"$set": {"last_seen": int(time.time())}})
    return {"stored": len(body.results), "new_flags": new_flags}


async def _consented_elder(device):
    elder = await _elder_of(device)
    if not (elder.get("consent") or {}).get("given"):
        raise HTTPException(403, "Consent has not been recorded for this person; data is not accepted")
    return elder


@router.post("/reminder-log")
async def upload_reminder_log(body: ReminderLogUploadIn, device=Depends(current_device)):
    """Daily reminder log from the home unit: one line per reminder (answer and timing, never audio)."""
    if device["kind"] != "home":
        raise HTTPException(403, "Only the home unit uploads the reminder log")
    elder = await _consented_elder(device)
    now = int(time.time())
    ops = [UpdateOne({"elder_id": elder["_id"], "reminder_id": e.reminder_id, "due": e.due},
                     {"$set": dict(e.model_dump(), elder_id=elder["_id"], received_at=now)}, upsert=True)
           for e in body.entries]
    if ops:
        await get_db().reminder_log.bulk_write(ops, ordered=False)
    await get_db().devices.update_one({"device_id": device["device_id"]}, {"$set": {"last_seen": now}})
    return {"stored": len(ops)}


@router.post("/vitals")
async def upload_vitals(body: VitalsUploadIn, device=Depends(current_device)):
    """Heart rate and SpO2 readings from the band (sent through the home unit). Trends, not diagnosis."""
    elder = await _consented_elder(device)
    now = int(time.time())
    ops = [UpdateOne({"elder_id": elder["_id"], "time": v.time},
                     {"$set": dict(v.model_dump(), elder_id=elder["_id"], device_id=device["device_id"])}, upsert=True)
           for v in body.readings]
    if ops:
        await get_db().vitals.bulk_write(ops, ordered=False)
    await get_db().devices.update_one({"device_id": device["device_id"]}, {"$set": {"last_seen": now}})
    return {"stored": len(ops)}


@router.post("/alert")
async def alert(body: AlertIn, device=Depends(current_device)):
    """Fall or SOS: sent at once, never waits for the weekly rule."""
    elder = await _elder_of(device)
    text = "Possible fall detected" if body.kind == "fall" else "SOS button pressed"
    a = await create_alert(elder, body.kind, body.time, text, device["device_id"])
    return {"alert_id": a["_id"], "delivery": a["delivery"]}
