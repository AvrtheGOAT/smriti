"""Passwords, JWT logins with roles, per-device keys, and access checks."""

import hashlib
import hmac
import secrets
import time

import bcrypt
import jwt
from fastapi import Depends, Header, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.config import settings
from app.db import get_db

ROLES = ("family", "caregiver", "doctor")
bearer = HTTPBearer(auto_error=False)


# --- passwords ---------------------------------------------------------------

def hash_password(password):
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(password, hashed):
    try:
        return bcrypt.checkpw(password.encode("utf-8"), hashed.encode("utf-8"))
    except ValueError:
        return False


# --- JWT -----------------------------------------------------------------------

def create_token(user):
    now = int(time.time())
    payload = {"sub": user["_id"], "role": user["role"], "iat": now, "exp": now + settings.jwt_hours * 3600}
    return jwt.encode(payload, settings.jwt_secret, algorithm="HS256")


async def current_user(creds: HTTPAuthorizationCredentials = Depends(bearer)):
    if creds is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not logged in")
    try:
        payload = jwt.decode(creds.credentials, settings.jwt_secret, algorithms=["HS256"])
    except jwt.PyJWTError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Login expired or invalid")
    user = await get_db().users.find_one({"_id": payload["sub"]}, {"password_hash": 0})
    if not user:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "User not found")
    return user


def require_roles(*roles):
    async def check(user=Depends(current_user)):
        if user["role"] not in roles:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Your role cannot do this")
        return user

    return check


async def elder_for_user(elder_id, user, roles=None):
    """Return the elder if the user is a member (and has one of `roles`), else 404/403."""
    elder = await get_db().elders.find_one({"_id": elder_id})
    if not elder:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Elder not found")
    if not any(m["user_id"] == user["_id"] for m in elder.get("members", [])):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Elder not found")
    if roles and user["role"] not in roles:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Your role cannot do this")
    return elder


# --- device keys ---------------------------------------------------------------

def new_device_key():
    return secrets.token_urlsafe(24)


def hash_device_key(key):
    return hmac.new(settings.device_key_secret.encode(), key.encode(), hashlib.sha256).hexdigest()


async def current_device(x_device_id: str = Header(...), x_device_key: str = Header(...)):
    device = await get_db().devices.find_one({"device_id": x_device_id})
    if not device or not hmac.compare_digest(device["key_hash"], hash_device_key(x_device_key)):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Unknown device or wrong device key")
    return device


def new_id():
    return secrets.token_hex(12)
