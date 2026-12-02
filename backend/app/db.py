"""MongoDB connection (Motor, async)."""

from motor.motor_asyncio import AsyncIOMotorClient

from app.config import settings

_client = None


def connect():
    global _client
    if _client is None:
        _client = AsyncIOMotorClient(settings.mongodb_uri, serverSelectionTimeoutMS=5000, tz_aware=True)
    return _client


def close():
    global _client
    if _client is not None:
        _client.close()
        _client = None


def get_db():
    return connect()[settings.mongodb_db]


async def ensure_indexes():
    db = get_db()
    await db.users.create_index("email", unique=True)
    await db.devices.create_index("device_id", unique=True)
    await db.weekly_results.create_index([("elder_id", 1), ("week_index", 1)], unique=True)
    await db.alerts.create_index([("elder_id", 1), ("time", -1)])
    await db.invites.create_index("token", unique=True)
    await db.reminder_log.create_index([("elder_id", 1), ("due", 1), ("reminder_id", 1)], unique=True)
    await db.vitals.create_index([("elder_id", 1), ("time", 1)], unique=True)
    await db.records.create_index([("elder_id", 1), ("report_date", -1)])
