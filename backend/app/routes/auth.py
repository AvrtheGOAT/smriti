import re
import time

from fastapi import APIRouter, Depends, HTTPException

from app.db import get_db
from app.schemas import AcceptInviteIn, LoginIn, MeIn
from app.security import create_token, current_user, hash_password, new_id, verify_password

router = APIRouter(prefix="/auth", tags=["auth"])


def public_user(user):
    return {"id": user["_id"], "email": user["email"], "name": user["name"], "role": user["role"],
            "phone": user.get("phone")}


@router.post("/login")
async def login(body: LoginIn):
    user = await get_db().users.find_one({"email": body.email.strip().lower()})
    if not user or not verify_password(body.password, user["password_hash"]):
        raise HTTPException(401, "Wrong email or password")
    return {"access_token": create_token(user), "token_type": "bearer", "user": public_user(user)}


@router.get("/me")
async def me(user=Depends(current_user)):
    return public_user(user)


@router.patch("/me")
async def update_me(body: MeIn, user=Depends(current_user)):
    """Your own name and the mobile number used for urgent SMS."""
    changes = body.model_dump(exclude_unset=True)
    sets = {}
    if changes.get("name"):
        sets["name"] = changes["name"].strip()
    if "phone" in changes:
        phone = (changes["phone"] or "").strip()
        if phone and not re.fullmatch(r"\+?[0-9 ]{7,18}", phone):
            raise HTTPException(422, "Enter a mobile number with digits only, like +91 98765 43210")
        sets["phone"] = phone or None
    if sets:
        await get_db().users.update_one({"_id": user["_id"]}, {"$set": sets})
    return public_user(await get_db().users.find_one({"_id": user["_id"]}))


@router.post("/accept-invite")
async def accept_invite(body: AcceptInviteIn):
    """Join an elder's circle with an invite token. Creates the account if needed."""
    db = get_db()
    invite = await db.invites.find_one({"token": body.token, "used": False})
    if not invite:
        raise HTTPException(404, "Invite not found or already used")
    user = await db.users.find_one({"email": invite["email"]})
    if user:
        if user["role"] != invite["role"]:
            raise HTTPException(409, "This email already has a different role")
        if not verify_password(body.password, user["password_hash"]):
            raise HTTPException(401, "Wrong password for the existing account")
    else:
        user = {"_id": new_id(), "email": invite["email"], "name": body.name, "role": invite["role"],
                "phone": body.phone, "password_hash": hash_password(body.password), "created_at": int(time.time())}
        await db.users.insert_one(user)
    await db.elders.update_one(
        {"_id": invite["elder_id"], "members.user_id": {"$ne": user["_id"]}},
        {"$push": {"members": {"user_id": user["_id"], "role": user["role"]}}},
    )
    await db.invites.update_one({"_id": invite["_id"]}, {"$set": {"used": True, "used_at": int(time.time())}})
    return {"access_token": create_token(user), "token_type": "bearer", "user": public_user(user)}
