"""People routes: elders, members and invites, consent, results, flags, alerts, summary, report, reminders."""

import secrets
import time
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response

from app.db import get_db
from app.schemas import ConsentIn, ElderIn, InviteIn, RemindersIn
from app.security import current_user, elder_for_user, new_id, require_roles
from app.services.report import build_report
from app.services.status import elder_status
from app.services.summary import family_summary
from app.voice.schedule import default_reminders, validate_reminders

router = APIRouter(tags=["people"])
IST = timezone(timedelta(hours=5, minutes=30))
CONSENT_TEXT_VERSION = "2026-12-v1"


def elder_out(elder):
    return {"id": elder["_id"], "name": elder["name"], "age": elder.get("age"),
            "language": elder.get("language", "en"), "consent": elder.get("consent"),
            "city": elder.get("city"), "doctor_name": elder.get("doctor_name"),
            "doctor_phone": elder.get("doctor_phone"), "notes": elder.get("notes"),
            "created_at": elder.get("created_at")}


async def results_for(elder_id):
    return await get_db().weekly_results.find({"elder_id": elder_id}, {"_id": 0}).sort("week_index", 1).to_list(None)


async def alerts_for(elder_id, since=None):
    q = {"elder_id": elder_id}
    if since:
        q["time"] = {"$gte": since}
    docs = await get_db().alerts.find(q).sort("time", -1).to_list(200)
    for d in docs:
        d["id"] = d.pop("_id")
    return docs


# --- elders ----------------------------------------------------------------------

@router.get("/elders")
async def list_elders(user=Depends(current_user)):
    db = get_db()
    out = []
    async for elder in db.elders.find({"members.user_id": user["_id"]}).sort("name", 1):
        results = await results_for(elder["_id"])
        urgent = await db.alerts.count_documents({"elder_id": elder["_id"], "urgent": True, "status": "open"})
        item = elder_out(elder)
        item["status"] = elder_status(results, urgent)
        item["weeks"] = len(results)
        out.append(item)
    return out


@router.post("/elders")
async def create_elder(body: ElderIn, user=Depends(require_roles("family"))):
    elder = {"_id": new_id(), "name": body.name, "age": body.age, "language": body.language,
             "members": [{"user_id": user["_id"], "role": "family"}], "consent": None,
             "reminders": default_reminders(), "created_at": int(time.time())}
    await get_db().elders.insert_one(elder)
    return elder_out(elder)


@router.get("/elders/{elder_id}")
async def get_elder(elder_id: str, user=Depends(current_user)):
    elder = await elder_for_user(elder_id, user)
    results = await results_for(elder_id)
    urgent = await get_db().alerts.count_documents({"elder_id": elder_id, "urgent": True, "status": "open"})
    devices = await get_db().devices.find({"elder_id": elder_id}, {"_id": 0, "key_hash": 0}).to_list(None)
    out = elder_out(elder)
    out.update({"status": elder_status(results, urgent), "devices": devices, "my_role": user["role"]})
    return out


# --- members and invites ------------------------------------------------------------

@router.get("/elders/{elder_id}/members")
async def members(elder_id: str, user=Depends(current_user)):
    elder = await elder_for_user(elder_id, user)
    ids = [m["user_id"] for m in elder["members"]]
    users = await get_db().users.find({"_id": {"$in": ids}}, {"name": 1, "email": 1, "role": 1}).to_list(None)
    return [{"id": u["_id"], "name": u["name"], "email": u["email"], "role": u["role"]} for u in users]


@router.post("/elders/{elder_id}/invites")
async def invite(elder_id: str, body: InviteIn, user=Depends(current_user)):
    """Family members invite others. Email delivery is not wired: share the token/link yourself."""
    await elder_for_user(elder_id, user, roles=("family",))
    token = secrets.token_urlsafe(16)
    await get_db().invites.insert_one({"_id": new_id(), "token": token, "elder_id": elder_id,
                                       "email": body.email.strip().lower(), "role": body.role,
                                       "created_by": user["_id"], "created_at": int(time.time()), "used": False})
    return {"token": token, "join_path": "/join?token=" + token, "email_sent": False}


# --- consent -----------------------------------------------------------------------

@router.put("/elders/{elder_id}/consent")
async def set_consent(elder_id: str, body: ConsentIn, user=Depends(current_user)):
    await elder_for_user(elder_id, user, roles=("family",))
    consent = {"given": body.given, "given_by_name": body.given_by_name, "relationship": body.relationship,
               "recorded_by": user["_id"], "at": int(time.time()), "text_version": CONSENT_TEXT_VERSION}
    await get_db().elders.update_one({"_id": elder_id}, {"$set": {"consent": consent}})
    return consent


# --- results, flags, alerts ------------------------------------------------------------

@router.get("/elders/{elder_id}/results")
async def results(elder_id: str, user=Depends(current_user)):
    await elder_for_user(elder_id, user)
    return await results_for(elder_id)


@router.get("/elders/{elder_id}/flags")
async def flags(elder_id: str, user=Depends(current_user)):
    await elder_for_user(elder_id, user)
    return [r for r in await results_for(elder_id) if r.get("flagged")]


@router.get("/elders/{elder_id}/alerts")
async def alerts(elder_id: str, user=Depends(current_user)):
    await elder_for_user(elder_id, user)
    return await alerts_for(elder_id)


async def _alert_for_user(alert_id, user):
    alert = await get_db().alerts.find_one({"_id": alert_id})
    if not alert:
        raise HTTPException(404, "Alert not found")
    await elder_for_user(alert["elder_id"], user, roles=("family", "caregiver"))
    return alert


@router.post("/alerts/{alert_id}/ack")
async def acknowledge(alert_id: str, user=Depends(current_user)):
    """'I'm handling it': tells the rest of the circle someone is on it."""
    alert = await _alert_for_user(alert_id, user)
    if alert["status"] == "resolved":
        raise HTTPException(409, "Alert is already resolved")
    update = {"status": "handling", "handled_by": user["name"], "handled_by_id": user["_id"], "handled_at": int(time.time())}
    await get_db().alerts.update_one({"_id": alert_id}, {"$set": update})
    return dict(update, id=alert_id)


@router.post("/alerts/{alert_id}/resolve")
async def resolve(alert_id: str, user=Depends(current_user)):
    await _alert_for_user(alert_id, user)
    update = {"status": "resolved", "resolved_by": user["name"], "resolved_at": int(time.time())}
    await get_db().alerts.update_one({"_id": alert_id}, {"$set": update})
    return dict(update, id=alert_id)


# --- summary and report -----------------------------------------------------------------

@router.get("/elders/{elder_id}/summary")
async def summary(elder_id: str, user=Depends(current_user)):
    await elder_for_user(elder_id, user)
    recent = await alerts_for(elder_id, since=int(time.time()) - 30 * 86400)
    return await family_summary(await results_for(elder_id), recent)


@router.get("/elders/{elder_id}/report.pdf")
async def report(elder_id: str, month: str = Query(default=None, pattern=r"^\d{4}-(0[1-9]|1[0-2])$"),
                 user=Depends(current_user)):
    elder = await elder_for_user(elder_id, user)
    month = month or datetime.now(IST).strftime("%Y-%m")
    pdf = build_report(elder, await results_for(elder_id), await alerts_for(elder_id), month)
    filename = "smriti-report-%s.pdf" % month
    return Response(pdf, media_type="application/pdf",
                    headers={"Content-Disposition": 'attachment; filename="%s"' % filename})


# --- reminders -------------------------------------------------------------------------

@router.get("/elders/{elder_id}/reminders")
async def get_reminders(elder_id: str, user=Depends(current_user)):
    elder = await elder_for_user(elder_id, user)
    return {"reminders": sorted(elder.get("reminders") or default_reminders(), key=lambda r: r["time"])}


@router.put("/elders/{elder_id}/reminders")
async def put_reminders(elder_id: str, body: RemindersIn, user=Depends(current_user)):
    await elder_for_user(elder_id, user, roles=("family", "caregiver"))
    items = [r.model_dump() for r in body.reminders]
    problems = validate_reminders(items)
    if problems:
        raise HTTPException(422, "; ".join(problems))
    await get_db().elders.update_one({"_id": elder_id}, {"$set": {"reminders": items, "reminders_updated_at": int(time.time())}})
    return {"reminders": sorted(items, key=lambda r: r["time"]),
            "note": "The home unit picks up the new times at its next config check."}
