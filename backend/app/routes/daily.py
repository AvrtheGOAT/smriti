"""Day-to-day views for the care circle: reminder log (calendar), vitals, profile, medical records."""

import os
import re
import time

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import Response

from app.db import get_db
from app.schemas import ElderProfileIn
from app.security import current_user, elder_for_user, new_id

router = APIRouter(tags=["daily"])

DAY = 86400
UPLOAD_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "uploads")
MAX_RECORD_BYTES = 10 * 1024 * 1024
RECORD_KINDS = ("checkup", "lab", "prescription", "other")
# Accepted files, checked by their first bytes as well as the declared type.
MAGIC = {
    "application/pdf": (b"%PDF-", ".pdf"),
    "image/jpeg": (b"\xff\xd8\xff", ".jpg"),
    "image/png": (b"\x89PNG\r\n\x1a\n", ".png"),
    "image/webp": (b"RIFF", ".webp"),
}


def _range(start, end, max_days):
    now = int(time.time())
    end = end or now + DAY
    start = start if start is not None else end - 7 * DAY
    if end <= start:
        raise HTTPException(422, "end must be after start")
    if end - start > max_days * DAY:
        raise HTTPException(422, "Ask for at most %d days at a time" % max_days)
    return start, end


# --- reminder log (calendar, week chart, day timeline) --------------------------------

@router.get("/elders/{elder_id}/reminder-log")
async def reminder_log(elder_id: str, start: int = Query(default=None), end: int = Query(default=None),
                       user=Depends(current_user)):
    await elder_for_user(elder_id, user)
    start, end = _range(start, end, 120)
    return await get_db().reminder_log.find(
        {"elder_id": elder_id, "due": {"$gte": start, "$lt": end}},
        {"_id": 0, "elder_id": 0, "received_at": 0}).sort("due", 1).to_list(None)


# --- vitals ----------------------------------------------------------------------------

@router.get("/elders/{elder_id}/vitals")
async def vitals(elder_id: str, start: int = Query(default=None), end: int = Query(default=None),
                 user=Depends(current_user)):
    await elder_for_user(elder_id, user)
    start, end = _range(start, end, 31)
    return await get_db().vitals.find(
        {"elder_id": elder_id, "time": {"$gte": start, "$lt": end}},
        {"_id": 0, "time": 1, "hr": 1, "spo2": 1}).sort("time", 1).to_list(None)


# --- profile -----------------------------------------------------------------------------

@router.patch("/elders/{elder_id}/profile")
async def update_profile(elder_id: str, body: ElderProfileIn, user=Depends(current_user)):
    await elder_for_user(elder_id, user, roles=("family", "caregiver"))
    changes = body.model_dump(exclude_unset=True)
    unset = {k: "" for k, v in changes.items() if v in ("", None) and k not in ("name", "language")}
    sets = {k: (v.strip() if isinstance(v, str) else v) for k, v in changes.items() if k not in unset and v is not None}
    update = {}
    if sets:
        update["$set"] = dict(sets, profile_updated_at=int(time.time()))
    if unset:
        update["$unset"] = unset
    if update:
        await get_db().elders.update_one({"_id": elder_id}, update)
    from app.routes.people import elder_out  # avoid a circular import at load time
    return elder_out(await get_db().elders.find_one({"_id": elder_id}))


# --- medical records ----------------------------------------------------------------------

def _record_out(d):
    return {"id": d["_id"], "title": d["title"], "kind": d["kind"], "report_date": d["report_date"],
            "notes": d.get("notes") or "", "filename": d["filename"], "content_type": d["content_type"],
            "size": d["size"], "uploaded_by": d.get("uploaded_by"), "uploaded_at": d["uploaded_at"]}


@router.get("/elders/{elder_id}/records")
async def list_records(elder_id: str, user=Depends(current_user)):
    await elder_for_user(elder_id, user)
    docs = await get_db().records.find({"elder_id": elder_id}).sort("report_date", -1).to_list(200)
    return [_record_out(d) for d in docs]


@router.post("/elders/{elder_id}/records")
async def add_record(elder_id: str, file: UploadFile = File(...), title: str = Form(..., min_length=1, max_length=80),
                     report_date: str = Form(...), kind: str = Form("other"), notes: str = Form("", max_length=300),
                     user=Depends(current_user)):
    await elder_for_user(elder_id, user, roles=("family", "caregiver"))
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", report_date):
        raise HTTPException(422, "Report date must look like 2026-11-30")
    if time.strftime("%Y-%m-%d") < report_date:
        raise HTTPException(422, "The report date can't be in the future")
    if kind not in RECORD_KINDS:
        raise HTTPException(422, "Type must be one of: " + ", ".join(RECORD_KINDS))
    data = await file.read(MAX_RECORD_BYTES + 1)
    if len(data) > MAX_RECORD_BYTES:
        raise HTTPException(413, "That file is over 10 MB. Try a smaller scan or a PDF.")
    ctype = (file.content_type or "").lower()
    magic = MAGIC.get(ctype)
    if not magic or not data.startswith(magic[0]):
        raise HTTPException(415, "Upload a PDF or a photo (JPG, PNG or WebP).")
    rid = new_id()
    os.makedirs(os.path.join(UPLOAD_DIR, elder_id), exist_ok=True)
    path = os.path.join(UPLOAD_DIR, elder_id, rid + magic[1])
    with open(path, "wb") as f:
        f.write(data)
    safe_name = re.sub(r"[^\w.\- ]+", "_", os.path.basename(file.filename or "report"))[:80] or "report"
    doc = {"_id": rid, "elder_id": elder_id, "title": title.strip(), "kind": kind, "report_date": report_date,
           "notes": notes.strip(), "filename": safe_name, "content_type": ctype, "size": len(data),
           "path": os.path.relpath(path, UPLOAD_DIR), "uploaded_by": user["name"], "uploaded_by_id": user["_id"],
           "uploaded_at": int(time.time())}
    await get_db().records.insert_one(doc)
    return _record_out(doc)


async def _record_for_user(record_id, user, roles=None):
    doc = await get_db().records.find_one({"_id": record_id})
    if not doc:
        raise HTTPException(404, "Record not found")
    await elder_for_user(doc["elder_id"], user, roles=roles)
    return doc


@router.get("/records/{record_id}/file")
async def record_file(record_id: str, user=Depends(current_user)):
    doc = await _record_for_user(record_id, user)
    path = os.path.join(UPLOAD_DIR, doc["path"])
    if not os.path.isfile(path):
        raise HTTPException(404, "The file for this record is missing on the server")
    with open(path, "rb") as f:
        data = f.read()
    return Response(data, media_type=doc["content_type"],
                    headers={"Content-Disposition": 'inline; filename="%s"' % doc["filename"],
                             "X-Content-Type-Options": "nosniff"})


@router.delete("/records/{record_id}")
async def delete_record(record_id: str, user=Depends(current_user)):
    doc = await _record_for_user(record_id, user, roles=("family", "caregiver"))
    path = os.path.join(UPLOAD_DIR, doc["path"])
    if os.path.isfile(path):
        os.remove(path)
    await get_db().records.delete_one({"_id": record_id})
    return {"deleted": record_id}
