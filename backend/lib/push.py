"""Web Push to staff phones (installed "ServisRumah Tim" app). VAPID keys come from .env when set, otherwise
they are generated once and kept in Mongo so every environment signs with a stable key."""

import asyncio
import base64
import json
import logging
import os

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from pywebpush import WebPushException, webpush

from lib.db import db
from models.service import utcnow

logger = logging.getLogger(__name__)
_BACKGROUND: set = set()
_keys: dict | None = None


def _b64(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


async def vapid_keys() -> dict:
    global _keys
    if _keys:
        return _keys
    if os.environ.get("VAPID_PRIVATE_KEY") and os.environ.get("VAPID_PUBLIC_KEY"):
        _keys = {"private": os.environ["VAPID_PRIVATE_KEY"], "public": os.environ["VAPID_PUBLIC_KEY"]}
        return _keys
    saved = await db.settings.find_one({"_id": "vapid"})
    if saved is None:
        key = ec.generate_private_key(ec.SECP256R1())
        saved = {
            "_id": "vapid",
            "private": _b64(key.private_numbers().private_value.to_bytes(32, "big")),
            "public": _b64(key.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)),
        }
        await db.settings.update_one({"_id": "vapid"}, {"$setOnInsert": saved}, upsert=True)
        saved = await db.settings.find_one({"_id": "vapid"})
    _keys = {"private": saved["private"], "public": saved["public"]}
    return _keys


async def send_to_user(user_id: str, title: str, body: str, url: str = "/teknisi", tag: str | None = None) -> int:
    """Send to every phone the user enabled; returns how many deliveries the push service accepted."""
    keys = await vapid_keys()
    subject = os.environ.get("VAPID_SUBJECT", "mailto:parno86@gmail.com")
    payload = json.dumps({"title": title, "body": body, "url": url, "tag": tag or "servisrumah"})
    sent = 0
    for doc in await db.push_subscriptions.find({"user_id": user_id}).to_list(20):
        try:
            await asyncio.to_thread(
                webpush,
                subscription_info={"endpoint": doc["endpoint"], "keys": doc["keys"]},
                data=payload,
                vapid_private_key=keys["private"],
                vapid_claims={"sub": subject},
                ttl=3600,
            )
            sent += 1
        except WebPushException as exc:
            status = exc.response.status_code if exc.response is not None else None
            if status in (403, 404, 410):  # phone unsubscribed / key mismatch: forget it
                await db.push_subscriptions.delete_one({"_id": doc["_id"]})
            logger.warning("push failed user=%s status=%s", user_id, status)
        except Exception as exc:  # noqa: BLE001 - a bad endpoint must never break the calling flow
            await db.push_subscriptions.delete_one({"_id": doc["_id"]})
            logger.warning("push error user=%s: %s", user_id, exc)
    await db.push_log.insert_one({"user_id": user_id, "title": title, "body": body, "sent": sent, "at": utcnow()})
    return sent


async def _to_technician(technician_id: str, title: str, body: str, tag: str) -> None:
    user = await db.users.find_one({"technician_id": technician_id, "role": "technician", "active": {"$ne": False}})
    if user:
        await send_to_user(user["id"], title, body, "/teknisi?app=tim", tag)


def push_technician(technician_id: str | None, title: str, body: str, tag: str = "servisrumah") -> None:
    """Fire-and-forget so assignment/reschedule requests never wait on the push service."""
    if not technician_id:
        return
    task = asyncio.create_task(_to_technician(technician_id, title, body, tag))
    _BACKGROUND.add(task)
    task.add_done_callback(_BACKGROUND.discard)


async def _to_roles(roles: list[str], title: str, body: str, tag: str) -> None:
    async for user in db.users.find({"role": {"$in": roles}, "active": {"$ne": False}}, {"id": 1}):
        await send_to_user(user["id"], title, body, "/teknisi?app=tim", tag)


def push_operators(title: str, body: str, tag: str = "needs-tech") -> None:
    """Operators + super admin: an order is waiting for someone to pick a technician."""
    task = asyncio.create_task(_to_roles(["operator", "superadmin"], title, body, tag))
    _BACKGROUND.add(task)
    task.add_done_callback(_BACKGROUND.discard)


def push_reviewers(title: str, body: str, tag: str = "applicant") -> None:
    """Operators, super admin and assessors: a new technician application is waiting."""
    task = asyncio.create_task(_to_roles(["operator", "superadmin", "assessor"], title, body, tag))
    _BACKGROUND.add(task)
    task.add_done_callback(_BACKGROUND.discard)


async def departure_reminders(now=None) -> int:
    """30 minutes before a slot starts: nudge each technician whose visit in that slot hasn't started yet."""
    from datetime import datetime, timedelta
    from zoneinfo import ZoneInfo

    from models.service import TIME_SLOT_LABELS

    starts = {"pagi": 8, "siang": 11, "sore": 14}
    local = (now or datetime.now(ZoneInfo("Asia/Jakarta"))).astimezone(ZoneInfo("Asia/Jakarta"))
    slot = next((s for s, hour in starts.items()
                 if timedelta(0) <= local.replace(hour=hour, minute=0, second=0, microsecond=0) - local <= timedelta(minutes=45)), None)
    if slot is None:
        return 0
    sent = 0
    query = {"preferred_date": local.date().isoformat(), "time_slot": slot, "status": "assigned",
             "technician_id": {"$ne": None}, "departure_reminded_at": None}
    for doc in await db.service_requests.find(query).to_list(500):
        claimed = await db.service_requests.update_one({"id": doc["id"], "departure_reminded_at": None}, {"$set": {"departure_reminded_at": utcnow()}})
        if claimed.modified_count == 0:
            continue
        await _to_technician(doc["technician_id"], f"Waktunya berangkat · {doc['request_code']}",
                             f"Kunjungan {TIME_SLOT_LABELS[slot]} ke {doc['customer_name']}, {doc['address'][:60]}. Ketuk \"Berangkat\" saat jalan.",
                             f"depart-{doc['id']}")
        from lib import wa_notify

        if await wa_notify.gateway_ready():
            await wa_notify.notify_technician(doc["technician_id"], "tech_depart_reminder", doc["id"])
        sent += 1
    return sent
