"""Staff login address (secret path chosen by the super admin), standard initial password, and account photos."""

import os
from datetime import timezone

from fastapi import HTTPException, Request

from lib.db import db
from models.auth import StaffAccess
from models.service import utcnow

DEFAULT_PASSWORD = "ServisRumah123!"
LEGACY_PATH = "teknisi/login"
RESERVED_PATHS = {"teknisi", "hasil", "pembayaran", "bayar-simulasi", "api", "login", "admin"}


async def get_staff_access() -> StaffAccess:
    document = await db.settings.find_one({"key": "staff_access"}) or {}
    # Env defaults so a fresh (production) database already uses the secret path + staff subdomain; DB values win once saved.
    return StaffAccess(login_path=document.get("login_path", os.environ.get("STAFF_LOGIN_PATH") or None),
                       default_password=document.get("default_password") or DEFAULT_PASSWORD,
                       staff_host=document.get("staff_host", os.environ.get("STAFF_HOST") or None))


async def staff_host_live_at():
    document = await db.settings.find_one({"key": "staff_access"}) or {}
    value = document.get("staff_host_live_at")
    return value.replace(tzinfo=timezone.utc) if value is not None and value.tzinfo is None else value


async def mark_staff_host_live() -> None:
    await db.settings.update_one({"key": "staff_access", "staff_host_live_at": None}, {"$set": {"staff_host_live_at": utcnow()}})


def gate(access: StaffAccess, host: str, path: str, live: bool = False) -> tuple[bool, bool]:
    """(allowed, on_staff_host). With a staff subdomain set, the login opens only there; the rest of that brand domain
    never shows it. Other hosts (preview, localhost) keep the secret path so nobody is locked out before DNS is live."""
    host = host.strip().lower().split(":")[0]
    wanted = path.strip("/").lower()
    secret = access.login_path or LEGACY_PATH
    staff = access.staff_host
    if staff and host == staff:
        return wanted in ("", LEGACY_PATH, secret), True
    brand = staff.split(".", 1)[1] if staff and staff.count(".") >= 2 else staff
    if brand and (host == brand or host.endswith("." + brand)):
        return False, False
    if staff and live:  # subdomain proven reachable → secret path closed on every other address
        return False, False
    return wanted == secret, False


def app_origin(request: Request | None = None) -> str:
    origin = request.headers.get("origin", "") if request is not None else ""
    return (origin or os.environ.get("APP_URL", "")).rstrip("/")


async def login_url(request: Request | None = None) -> str:
    access = await get_staff_access()
    if access.staff_host:
        return f"https://{access.staff_host}/"
    return f"{app_origin(request)}/{access.login_path or LEGACY_PATH}"


def photo_url(user: dict | None) -> str | None:
    photo_id = (user or {}).get("photo_id")
    return f"/api/photos/{photo_id}" if photo_id else None


async def checked_photo_id(photo_id: str | None) -> str | None:
    if photo_id is not None and not await db.photos.find_one({"id": photo_id}, {"_id": 1}):
        raise HTTPException(status_code=404, detail="Foto tidak ditemukan, unggah ulang")
    return photo_id
